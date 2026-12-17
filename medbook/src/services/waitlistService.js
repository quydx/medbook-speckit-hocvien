const { getClient } = require("../db/pool");
const waitlistRepository = require("../repositories/waitlistRepository");
const slotRepository = require("../repositories/slotRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

// BR-05 — thời hạn phản hồi cố định (Log Q3), theo giờ server/UTC (Log Q30).
const OFFER_TTL_MINUTES = Number(process.env.WAITLIST_OFFER_TTL_MINUTES) || 30;
const PRIORITIES = ["khan_cap", "uu_tien", "thuong"];

function normalizePriority(priority, { isRequired = false } = {}) {
  if (!priority) {
    if (isRequired) throw httpError(400, "Thiếu priority");
    return "thuong"; // BR-02 — mặc định "Thường" khi chưa gán (Log Q32).
  }
  if (!PRIORITIES.includes(priority)) {
    throw httpError(400, "Mức ưu tiên không hợp lệ");
  }
  return priority;
}

/* ───────────────────────────  US-01 / US-11 — ghi danh  ─────────────────────────── */

async function addEntry({ patientId, specializationId, doctorId, priority, actorUserId }) {
  const normalizedPatientId = toInt(required(patientId, "patientId"));
  const normalizedSpecializationId = toInt(required(specializationId, "specializationId"));
  const normalizedDoctorId = doctorId ? toInt(doctorId) : null;
  const normalizedPriority = normalizePriority(priority);

  // Không có DB constraint nối doctor_id của waitlist_entries với specialization_id
  // (doctors.specialization_id là một cột riêng) — kiểm tra ở đây để tránh một mục
  // "không bao giờ khớp slot nào" nằm im lặng trong hàng chờ không báo lỗi cho ai.
  if (normalizedDoctorId) {
    const matches = await waitlistRepository.doctorBelongsToSpecialization(
      normalizedDoctorId,
      normalizedSpecializationId,
    );
    if (!matches) throw httpError(400, "Bác sĩ không thuộc chuyên khoa đã chọn");
  }

  const client = await getClient();
  let entryId;
  try {
    await client.query("begin");
    const entry = await waitlistRepository.createEntry(client, {
      patientId: normalizedPatientId,
      specializationId: normalizedSpecializationId,
      doctorId: normalizedDoctorId,
      priority: normalizedPriority,
    });
    entryId = entry.id;
    await waitlistRepository.insertAudit(client, {
      entryId,
      action: "entry_added",
      actorUserId,
      detail: {
        specializationId: normalizedSpecializationId,
        doctorId: normalizedDoctorId,
        priority: normalizedPriority,
      },
    });
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return waitlistRepository.findEntryDetailedById(entryId);
}

/* ───────────────────────────  US-09 — đổi mức ưu tiên  ─────────────────────────── */

async function updatePriority(entryId, priority, actorUserId) {
  const id = toInt(entryId);
  const normalizedPriority = normalizePriority(priority, { isRequired: true });

  const client = await getClient();
  try {
    await client.query("begin");
    const entry = await waitlistRepository.findEntryForUpdate(client, id);
    if (!entry) throw httpError(404, "Không tìm thấy mục danh sách chờ");
    if (entry.status !== "dang_cho") {
      throw httpError(409, "Chỉ đổi được mức ưu tiên khi mục đang ở trạng thái đang chờ");
    }
    await waitlistRepository.updatePriority(client, id, normalizedPriority);
    await waitlistRepository.insertAudit(client, {
      entryId: id,
      action: "priority_changed",
      actorUserId,
      detail: { from: entry.priority, to: normalizedPriority },
    });
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return waitlistRepository.findEntryDetailedById(id);
}

/* ───────────────────────────  US-02 / US-14 — rút / xóa mục  ─────────────────────────── */

/**
 * AC-03 — Patient rút khi đang có offer treo: offer bị hủy ngay (xử lý như từ chối tức thời).
 * US-14 — Staff xóa mục của bất kỳ ai, cùng cơ chế. entry → "da_rut" (trạng thái cuối).
 */
async function removeEntry(entryId, user) {
  const id = toInt(entryId);

  const client = await getClient();
  let slotId = null;
  try {
    await client.query("begin");
    const entry = await waitlistRepository.findEntryForUpdate(client, id);
    if (!entry) throw httpError(404, "Không tìm thấy mục danh sách chờ");
    if (user.role === "patient" && entry.patientId !== user.patientId) {
      throw httpError(403, "Không đủ quyền");
    }
    if (entry.status !== "dang_cho") {
      throw httpError(409, "Mục danh sách chờ không còn ở trạng thái đang chờ");
    }

    const activeOffer = await waitlistRepository.findActiveOfferByEntry(client, id);
    if (activeOffer) {
      await waitlistRepository.updateOfferStatus(client, activeOffer.id, "huy");
      slotId = activeOffer.slotId;
    }

    await waitlistRepository.updateEntryStatus(client, id, "da_rut");
    await waitlistRepository.insertAudit(client, {
      entryId: id,
      action: user.role === "patient" ? "entry_withdrawn" : "entry_removed_by_staff",
      actorUserId: user.id,
      detail: activeOffer ? { cancelledOfferId: activeOffer.id } : null,
    });
    if (slotId) await waitlistRepository.insertSlotEvent(client, slotId);

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  if (slotId) await processSlotFreedEvents();
  return { ok: true };
}

/* ───────────────────────────  US-03 / US-04 — xem trạng thái của mình  ─────────────────────────── */

/**
 * AC-04 (lazy-check) — mở app/đọc trạng thái là một trong các request có thể "chạm" tới
 * một offer đã hết hạn; hết hạn được xử lý tại đây trước khi đọc, không cần tiến trình nền.
 */
async function myStatus(patientId) {
  const expiredOfferIds = await waitlistRepository.findExpiredPendingOfferIds({ patientId });
  for (const offerId of expiredOfferIds) {
    // eslint-disable-next-line no-await-in-loop -- mỗi offer hết hạn cần giao dịch riêng
    await expireIfNeeded(offerId);
  }
  return waitlistRepository.listMyStatus(patientId);
}

/* ───────────────────────────  US-10 / US-13 — staff xem danh sách & audit  ─────────────────────────── */

async function listEntries({ status } = {}) {
  return waitlistRepository.listEntries({ status });
}

async function listAuditLog() {
  return waitlistRepository.listAuditLog();
}

/* ───────────────────────────  BR-05 — lazy expiry  ─────────────────────────── */

/**
 * Đóng một offer "dang_cho" đã quá `expires_at` (coi như hết hạn, không phải chấp nhận —
 * Log Q35). Tách thành giao dịch riêng, ngắn, để accept/reject/myStatus đều gọi lại được.
 */
async function expireIfNeeded(offerId) {
  const client = await getClient();
  let expiredEntryId = null;
  let expiredSlotId = null;
  try {
    await client.query("begin");
    // Thứ tự khóa cố định: entry trước, offer sau (xem ghi chú ở waitlistRepository.peekOffer).
    const peek = await waitlistRepository.peekOffer(client, offerId);
    if (peek) await waitlistRepository.findEntryForUpdate(client, peek.waitlistEntryId);
    const offer = await waitlistRepository.findOfferForUpdate(client, offerId);
    if (offer && offer.status === "dang_cho" && new Date(offer.expiresAt) < new Date()) {
      await waitlistRepository.updateOfferStatus(client, offerId, "het_han");
      await waitlistRepository.updateEntryStatus(client, offer.waitlistEntryId, "dang_cho");
      await waitlistRepository.insertAudit(client, {
        entryId: offer.waitlistEntryId,
        action: "offer_expired",
        actorUserId: null,
        detail: { offerId },
      });
      await waitlistRepository.insertSlotEvent(client, offer.slotId);
      expiredEntryId = offer.waitlistEntryId;
      expiredSlotId = offer.slotId;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  if (expiredSlotId) await processSlotFreedEvents();
  return Boolean(expiredEntryId);
}

/* ───────────────────────────  T7b — lazy-check tại các điểm chạm slot  ─────────────────────────── */

/**
 * AC-04 / BR-05 / BR-07 — một offer quá hạn mà chủ của nó không bao giờ mở app sẽ giữ slot
 * mãi (slot bị ẩn, không đặt được, staff không sửa được). Các request chạm tới slot gọi hàm
 * này TRƯỚC khi xử lý để đóng offer quá hạn và chuyển cho ứng viên kế tiếp (hoặc trả slot về
 * công khai nếu hết ứng viên — AC-06). Mỗi offer dùng lại expireIfNeeded: giao dịch riêng,
 * khóa entry → offer, kiểm tra lại trạng thái nên gọi trùng/đồng thời vẫn an toàn.
 * Không dùng tiến trình nền (BR-05, Nguyên tắc II).
 */
async function expireOfferIds(offerIds) {
  let expiredCount = 0;
  for (const offerId of offerIds) {
    try {
      // eslint-disable-next-line no-await-in-loop -- mỗi offer hết hạn cần giao dịch riêng
      if (await expireIfNeeded(offerId)) expiredCount += 1;
    } catch (error) {
      // CR-01 — lazy-check là bước phụ của request chạm slot: lỗi khi đóng một offer
      // (vd. deadlock) không được làm hỏng request chính. expireIfNeeded đã rollback,
      // offer vẫn "dang_cho" và sẽ được thử lại ở lần chạm sau.
      console.error(`[waitlist] lazy-expiry offer ${offerId} thất bại:`, error.message);
    }
  }
  return expiredCount;
}

/** Điểm chạm danh sách slot công khai (BR-07a) — quét mọi offer quá hạn. */
async function expireOverdueOffers() {
  return expireOfferIds(await waitlistRepository.findExpiredPendingOfferIds());
}

/**
 * Điểm chạm của MỘT slot cụ thể: đặt lịch (BR-07b) và staff sửa slot (BR-07c).
 * slotId không hợp lệ → không làm gì, để service chính trả đúng lỗi cũ (Nguyên tắc I).
 */
async function expireOverdueOfferForSlot(slotId) {
  const normalizedSlotId = toInt(slotId);
  if (!normalizedSlotId) return 0;
  return expireOfferIds(
    await waitlistRepository.findExpiredPendingOfferIds({ slotId: normalizedSlotId }),
  );
}

/* ───────────────────────────  US-05 — chấp nhận đề xuất  ─────────────────────────── */

async function acceptOffer(offerId, user) {
  const id = toInt(offerId);
  await expireIfNeeded(id);

  const client = await getClient();
  let appointmentId;
  let cancelledSiblingSlotIds = [];
  try {
    await client.query("begin");
    // Thứ tự khóa cố định: entry trước, offer sau — tránh deadlock với removeEntry
    // (xem ghi chú ở waitlistRepository.peekOffer).
    const peek = await waitlistRepository.peekOffer(client, id);
    if (!peek) throw httpError(404, "Không tìm thấy đề xuất");

    // AC-07 — chỉ chủ sở hữu đề xuất (đúng patient của entry) mới accept được.
    const entry = await waitlistRepository.findEntryForUpdate(client, peek.waitlistEntryId);
    if (!entry || entry.patientId !== user.patientId) {
      throw httpError(403, "Không đủ quyền");
    }

    const offer = await waitlistRepository.findOfferForUpdate(client, id);
    if (offer.status === "het_han") throw httpError(409, "Đề xuất đã hết hạn");
    if (offer.status !== "dang_cho") throw httpError(409, "Đề xuất không còn hiệu lực");

    // AC-05 — slot bị Staff chặn trong lúc đang giữ riêng (ngoại lệ hiếm): từ chối giống HT-BR-05.
    const slot = await slotRepository.findForUpdate(client, offer.slotId);
    if (!slot || slot.status !== "available") {
      throw httpError(409, "Khung giờ đã được đặt");
    }

    // HT-BR-05→08 — tái dùng y nguyên logic tạo appointment "booked" + đổi slot "booked".
    await slotRepository.updateStatus(client, offer.slotId, "booked");
    const appointment = await appointmentRepository.create(client, {
      patientId: user.patientId,
      slotId: offer.slotId,
      type: "in_person",
    });
    appointmentId = appointment.id;

    await waitlistRepository.updateOfferStatus(client, id, "da_nhan");
    await waitlistRepository.updateEntryStatus(client, entry.id, "da_nhan");
    await waitlistRepository.insertAudit(client, {
      entryId: entry.id,
      action: "offer_accepted",
      actorUserId: user.id,
      detail: { offerId: id, appointmentId },
    });

    // OQ-ARCH-01 (quyết định Day 3) — hủy hộ mọi offer khác đang treo của entry này.
    cancelledSiblingSlotIds = await waitlistRepository.cancelOtherPendingOffers(client, entry.id, id);
    for (const siblingSlotId of cancelledSiblingSlotIds) {
      // eslint-disable-next-line no-await-in-loop -- tuần tự trong cùng giao dịch
      await waitlistRepository.insertSlotEvent(client, siblingSlotId);
    }

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  if (cancelledSiblingSlotIds.length) await processSlotFreedEvents();
  return appointmentRepository.findDetailedById(appointmentId);
}

/* ───────────────────────────  US-06 — từ chối đề xuất  ─────────────────────────── */

async function rejectOffer(offerId, user) {
  const id = toInt(offerId);
  await expireIfNeeded(id);

  const client = await getClient();
  try {
    await client.query("begin");
    const peek = await waitlistRepository.peekOffer(client, id);
    if (!peek) throw httpError(404, "Không tìm thấy đề xuất");

    const entry = await waitlistRepository.findEntryForUpdate(client, peek.waitlistEntryId);
    if (!entry || entry.patientId !== user.patientId) {
      throw httpError(403, "Không đủ quyền");
    }

    const offer = await waitlistRepository.findOfferForUpdate(client, id);
    if (offer.status === "het_han") throw httpError(409, "Đề xuất đã hết hạn");
    if (offer.status !== "dang_cho") throw httpError(409, "Đề xuất không còn hiệu lực");

    // AC-02 — entry trở lại "dang_cho" (không bị loại khỏi danh sách chờ).
    await waitlistRepository.updateOfferStatus(client, id, "tu_choi");
    await waitlistRepository.updateEntryStatus(client, entry.id, "dang_cho");
    await waitlistRepository.insertAudit(client, {
      entryId: entry.id,
      action: "offer_rejected",
      actorUserId: user.id,
      detail: { offerId: id },
    });
    await waitlistRepository.insertSlotEvent(client, offer.slotId);

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  await processSlotFreedEvents();
  return { ok: true };
}

/* ───────────────────────────  Offer Engine — outbox consumer  ─────────────────────────── */

/**
 * Architecture Decision Option C — xử lý mọi event "slot vừa giải phóng" chưa được xử lý,
 * MỘT event mỗi giao dịch (khóa dòng slot → kiểm tra → ghi), gọi ngay sau commit của
 * appointmentService.cancelAppointment / slotService.updateSlot (mở lại slot), không
 * dùng tiến trình nền (Nguyên tắc II — không thêm dependency runtime).
 */
async function processSlotFreedEvents() {
  for (;;) {
    const client = await getClient();
    let eventFound = false;
    try {
      await client.query("begin");
      const event = await waitlistRepository.claimNextEvent(client);
      eventFound = Boolean(event);

      if (event) {
        // C-2 — khóa dòng slot trước khi quyết định, để hai event của cùng slot
        // (vd. hủy lịch rồi staff thao tác tiếp) không bao giờ xử lý chồng nhau.
        const lockedSlot = await slotRepository.findForUpdate(client, event.slotId);
        if (lockedSlot && lockedSlot.status === "available") {
          const activeOffer = await waitlistRepository.findActiveOfferBySlot(client, event.slotId);
          if (!activeOffer) {
            const slot = await slotRepository.findCoreById(client, event.slotId);
            await offerNextCandidate(client, slot);
          }
        }
        await waitlistRepository.markEventProcessed(client, event.id);
      }

      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw error;
    } finally {
      client.release();
    }
    if (!eventFound) break;
  }
}

/** BR-03 — chọn ứng viên đứng đầu và tạo offer; AC-06 nếu hết ứng viên thì không làm gì. */
async function offerNextCandidate(client, slot) {
  const candidate = await waitlistRepository.findTopCandidate(client, {
    specializationId: slot.specializationId,
    doctorId: slot.doctorId,
    date: slot.date,
    startTime: slot.startTime,
    slotId: slot.id,
  });
  if (!candidate) return; // AC-06 — hết ứng viên, slot giữ "available" và hiện lại công khai.

  const expiresAt = new Date(Date.now() + OFFER_TTL_MINUTES * 60 * 1000);
  const offer = await waitlistRepository.createOffer(client, {
    entryId: candidate.id,
    slotId: slot.id,
    expiresAt,
  });
  await waitlistRepository.insertAudit(client, {
    entryId: candidate.id,
    action: "offer_created",
    actorUserId: null,
    detail: { slotId: slot.id, offerId: offer.id, expiresAt },
  });
}

module.exports = {
  OFFER_TTL_MINUTES,
  addEntry,
  updatePriority,
  removeEntry,
  myStatus,
  listEntries,
  listAuditLog,
  acceptOffer,
  rejectOffer,
  processSlotFreedEvents,
  expireOverdueOffers,
  expireOverdueOfferForSlot,
};
