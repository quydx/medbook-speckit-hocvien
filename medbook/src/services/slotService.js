const { getClient } = require("../db/pool");
const slotRepository = require("../repositories/slotRepository");
const appointmentRepository = require("../repositories/appointmentRepository");
const waitlistRepository = require("../repositories/waitlistRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

function normalizeStatus(status) {
  if (!status) return undefined;
  if (!["available", "booked"].includes(status)) {
    throw httpError(400, "Trạng thái slot không hợp lệ");
  }
  return status;
}

async function listManageableSlots({ date }) {
  return slotRepository.listAllUpcoming({ date });
}

async function createSlot({ doctorId, date, startTime, endTime }) {
  return slotRepository.createSlot({
    doctorId: toInt(required(doctorId, "doctorId")),
    date: required(date, "date"),
    startTime: required(startTime, "startTime"),
    endTime: required(endTime, "endTime"),
    status: "available",
  });
}

/**
 * HT-GAP-10 fix (Architecture Decision §6) — khóa dòng slot → kiểm tra → ghi, tất cả
 * trong MỘT giao dịch (trước đây kiểm tra rồi ghi là hai câu lệnh rời, có khe hở).
 * BR-07/US-15 — chặn sửa slot đang giữ riêng cho một waitlist offer "dang_cho".
 */
async function updateSlot({ id, startTime, endTime, status }) {
  const slotId = toInt(id);
  const normalizedStatus = normalizeStatus(status);

  const client = await getClient();
  try {
    await client.query("begin");
    const slot = await slotRepository.findForUpdate(client, slotId);
    if (!slot) throw httpError(404, "Không tìm thấy khung giờ");

    const activeOffer = await waitlistRepository.findActiveOfferBySlot(client, slotId);
    if (activeOffer) {
      throw httpError(409, "Slot đang được giữ cho một đề xuất danh sách chờ");
    }

    // Mở lại slot đang có lịch hẹn sẽ khiến slots.status lệch với appointments,
    // và người đặt tiếp theo va vào unique index rồi nhận lỗi 500 khó hiểu.
    if (normalizedStatus === "available") {
      const active = await appointmentRepository.countActiveBySlotForUpdate(client, slotId);
      if (active > 0) {
        throw httpError(409, "Không thể mở lại khung giờ đang có lịch hẹn");
      }
    }

    await slotRepository.updateSlotWithClient(client, {
      id: slotId,
      startTime,
      endTime,
      status: normalizedStatus,
    });

    // BR-01 — trigger của Offer Engine: CHỈ slot vừa được giải phóng (chuyển từ một
    // trạng thái khác sang "available") kích hoạt outbox, không phải slot mới tạo (US-07,
    // Log Q9) và không phải một PUT không đổi gì (status bỏ trống giữ nguyên).
    if (normalizedStatus === "available" && slot.status !== "available") {
      await waitlistRepository.insertSlotEvent(client, slotId);
    }

    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return slotRepository.findDetailedById(slotId);
}

module.exports = { listManageableSlots, createSlot, updateSlot };
