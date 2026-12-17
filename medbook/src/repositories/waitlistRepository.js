const { query } = require("../db/pool");

/* ───────────────────────────  waitlist_entries  ─────────────────────────── */

function entrySelect(where = "") {
  return `
    select
      we.id,
      we.patient_id as "patientId",
      p.name as "patientName",
      p.phone as "patientPhone",
      we.specialization_id as "specializationId",
      sp.name as specialization,
      we.doctor_id as "doctorId",
      d.name as "doctorName",
      we.priority,
      we.status,
      to_char(we.created_at, 'YYYY-MM-DD HH24:MI') as "createdAt"
    from waitlist_entries we
    join patients p on p.id = we.patient_id
    join specializations sp on sp.id = we.specialization_id
    left join doctors d on d.id = we.doctor_id
    ${where}
    order by we.created_at
  `;
}

/** US-01 — nếu có chỉ định bác sĩ cụ thể, bác sĩ đó phải thuộc đúng chuyên khoa đã chọn. */
async function doctorBelongsToSpecialization(doctorId, specializationId) {
  const rows = await query("select 1 from doctors where id = $1 and specialization_id = $2", [
    doctorId,
    specializationId,
  ]);
  return rows.length > 0;
}

async function createEntry(client, { patientId, specializationId, doctorId, priority }) {
  const result = await client.query(
    `insert into waitlist_entries (patient_id, specialization_id, doctor_id, priority)
     values ($1, $2, $3, $4)
     returning id`,
    [patientId, specializationId, doctorId, priority],
  );
  return result.rows[0];
}

async function findEntryForUpdate(client, id) {
  const result = await client.query(
    `select id, patient_id as "patientId", specialization_id as "specializationId",
            doctor_id as "doctorId", priority, status
     from waitlist_entries where id = $1 for update`,
    [id],
  );
  return result.rows[0] || null;
}

async function findEntryDetailedById(id) {
  const rows = await query(entrySelect("where we.id = $1"), [id]);
  return rows[0] || null;
}

async function updateEntryStatus(client, id, status) {
  await client.query("update waitlist_entries set status = $2 where id = $1", [id, status]);
}

async function updatePriority(client, id, priority) {
  await client.query("update waitlist_entries set priority = $2 where id = $1", [id, priority]);
}

/** US-10 — staff xem toàn bộ danh sách chờ; status tùy chọn lọc. */
async function listEntries({ status } = {}) {
  const params = [];
  let where = "";
  if (status) {
    params.push(status);
    where = `where we.status = $${params.length}`;
  }
  return query(entrySelect(where), params);
}

/**
 * US-03/US-04 — Patient xem mục của chính mình, kèm offer "dang_cho" (nếu có).
 * AC-08: KHÔNG chọn we.priority ở đây — che ở tầng SQL, không chỉ ở tầng mapping.
 */
async function listMyStatus(patientId) {
  return query(
    `
    select
      we.id,
      we.status,
      to_char(we.created_at, 'YYYY-MM-DD HH24:MI') as "createdAt",
      sp.name as specialization,
      d.name as "doctorName",
      wo.id as "offerId",
      wo.status as "offerStatus",
      wo.expires_at as "offerExpiresAt",
      s.id as "slotId",
      to_char(s.date, 'YYYY-MM-DD') as "slotDate",
      to_char(s.start_time, 'HH24:MI') as "slotStartTime",
      to_char(s.end_time, 'HH24:MI') as "slotEndTime",
      sd.name as "slotDoctorName",
      sd.room as "slotRoom"
    from waitlist_entries we
    join specializations sp on sp.id = we.specialization_id
    left join doctors d on d.id = we.doctor_id
    left join waitlist_offers wo on wo.waitlist_entry_id = we.id and wo.status = 'dang_cho'
    left join slots s on s.id = wo.slot_id
    left join doctors sd on sd.id = s.doctor_id
    where we.patient_id = $1
    order by we.created_at desc
    `,
    [patientId],
  );
}

/**
 * BR-05 — id các offer "dang_cho" đã quá expires_at. Lọc tùy chọn:
 * - patientId: offer của một bệnh nhân (myStatus, AC-04);
 * - slotId: offer của một slot (T7b — index one_active_offer_per_slot ⇒ tối đa 1 dòng);
 * - không lọc: toàn bộ (T7b — danh sách slot công khai).
 * Gộp từ findExpiredPendingOfferIdsByPatient cũ (CR-02).
 */
async function findExpiredPendingOfferIds({ patientId, slotId } = {}) {
  const params = [];
  let where = "where wo.status = 'dang_cho' and wo.expires_at < now()";
  if (patientId) {
    params.push(patientId);
    where += ` and we.patient_id = $${params.length}`;
  }
  if (slotId) {
    params.push(slotId);
    where += ` and wo.slot_id = $${params.length}`;
  }
  const rows = await query(
    `select wo.id from waitlist_offers wo
     join waitlist_entries we on we.id = wo.waitlist_entry_id
     ${where}
     order by wo.id`,
    params,
  );
  return rows.map((row) => row.id);
}

/* ───────────────────────────  waitlist_offers  ─────────────────────────── */

/**
 * BR-03 — ứng viên đứng đầu cho một slot: đúng chuyên khoa, (không yêu cầu bác sĩ cụ thể
 * HOẶC đúng bác sĩ của slot), không trùng giờ với lịch đang hoạt động khác, và chưa từng
 * nhận offer nào cho đúng slot này. Sắp theo priority giảm dần → khớp bác sĩ → đăng ký
 * trước → id tăng dần (tie-break xác định). Khóa dòng ứng viên được chọn (for update).
 */
async function findTopCandidate(client, { specializationId, doctorId, date, startTime, slotId }) {
  const result = await client.query(
    `
    select we.id, we.patient_id as "patientId"
    from waitlist_entries we
    where we.status = 'dang_cho'
      and we.specialization_id = $1
      and (we.doctor_id is null or we.doctor_id = $2)
      and not exists (
        select 1 from appointments a
        join slots s2 on s2.id = a.slot_id
        where a.patient_id = we.patient_id
          and a.status in ('booked', 'confirmed')
          and s2.date = $3 and s2.start_time = $4
      )
      and not exists (
        select 1 from waitlist_offers wo
        where wo.waitlist_entry_id = we.id and wo.slot_id = $5
      )
    order by
      case we.priority when 'khan_cap' then 0 when 'uu_tien' then 1 else 2 end,
      case when we.doctor_id = $2 then 0 else 1 end,
      we.created_at asc,
      we.id asc
    limit 1
    for update
    `,
    [specializationId, doctorId, date, startTime, slotId],
  );
  return result.rows[0] || null;
}

async function createOffer(client, { entryId, slotId, expiresAt }) {
  const result = await client.query(
    `insert into waitlist_offers (waitlist_entry_id, slot_id, status, expires_at)
     values ($1, $2, 'dang_cho', $3)
     returning id`,
    [entryId, slotId, expiresAt],
  );
  return result.rows[0];
}

/**
 * Đọc KHÔNG khóa — chỉ để biết waitlist_entry_id trước khi quyết định thứ tự khóa.
 * Thứ tự khóa cố định trong toàn bộ waitlistService: entry trước, offer sau (giống
 * removeEntry) để accept/reject/expire không bao giờ khóa ngược lại gây deadlock.
 */
async function peekOffer(client, id) {
  const result = await client.query(
    `select id, waitlist_entry_id as "waitlistEntryId", slot_id as "slotId",
            status, expires_at as "expiresAt"
     from waitlist_offers where id = $1`,
    [id],
  );
  return result.rows[0] || null;
}

async function findOfferForUpdate(client, id) {
  const result = await client.query(
    `select id, waitlist_entry_id as "waitlistEntryId", slot_id as "slotId",
            status, expires_at as "expiresAt"
     from waitlist_offers where id = $1 for update`,
    [id],
  );
  return result.rows[0] || null;
}

async function updateOfferStatus(client, id, status) {
  await client.query("update waitlist_offers set status = $2 where id = $1", [id, status]);
}

/** BR-04/BR-07 — một offer "dang_cho" cho slot này nghĩa là slot đang bị giữ riêng. */
async function findActiveOfferBySlot(client, slotId) {
  const result = await client.query(
    `select id, waitlist_entry_id as "waitlistEntryId", slot_id as "slotId", expires_at as "expiresAt"
     from waitlist_offers where slot_id = $1 and status = 'dang_cho'`,
    [slotId],
  );
  return result.rows[0] || null;
}

async function findActiveOfferByEntry(client, entryId) {
  const result = await client.query(
    `select id, slot_id as "slotId" from waitlist_offers
     where waitlist_entry_id = $1 and status = 'dang_cho'
     for update`,
    [entryId],
  );
  return result.rows[0] || null;
}

/**
 * OQ-ARCH-01 (quyết định tại Day 3): khi một offer của entry được accept, mọi offer khác
 * còn "dang_cho" của CHÍNH entry đó bị hệ thống hủy hộ ("huy") vì entry đã kết thúc vai trò
 * chờ. Trả về danh sách slotId bị ảnh hưởng để caller phát sinh outbox event cho mỗi slot.
 */
async function cancelOtherPendingOffers(client, entryId, keepOfferId) {
  const result = await client.query(
    `update waitlist_offers
     set status = 'huy'
     where waitlist_entry_id = $1 and status = 'dang_cho' and id <> $2
     returning slot_id as "slotId"`,
    [entryId, keepOfferId],
  );
  return result.rows.map((row) => row.slotId);
}

/* ───────────────────────────  waitlist_slot_events (outbox)  ─────────────────────────── */

async function insertSlotEvent(client, slotId) {
  await client.query("insert into waitlist_slot_events (slot_id) values ($1)", [slotId]);
}

/** C-2 — khóa + bỏ qua event đang được một tiến trình khác xử lý (skip locked). */
async function claimNextEvent(client) {
  const result = await client.query(
    `select id, slot_id as "slotId" from waitlist_slot_events
     where processed_at is null
     order by id
     for update skip locked
     limit 1`,
  );
  return result.rows[0] || null;
}

/** C-3 — điều kiện processed_at is null giữ việc đánh dấu idempotent. */
async function markEventProcessed(client, eventId) {
  await client.query(
    "update waitlist_slot_events set processed_at = now() where id = $1 and processed_at is null",
    [eventId],
  );
}

/* ───────────────────────────  waitlist_audit_log  ─────────────────────────── */

async function insertAudit(client, { entryId, action, actorUserId, detail }) {
  await client.query(
    `insert into waitlist_audit_log (waitlist_entry_id, action, actor_user_id, detail)
     values ($1, $2, $3, $4)`,
    [entryId || null, action, actorUserId || null, detail || null],
  );
}

/** US-13 — chỉ staff gọi tới (kiểm quyền ở route/service, không ở đây). */
async function listAuditLog() {
  return query(`
    select
      wal.id,
      wal.waitlist_entry_id as "entryId",
      wal.action,
      wal.actor_user_id as "actorUserId",
      u.name as "actorName",
      wal.detail,
      to_char(wal.created_at, 'YYYY-MM-DD HH24:MI:SS') as "createdAt"
    from waitlist_audit_log wal
    left join users u on u.id = wal.actor_user_id
    order by wal.created_at desc
  `);
}

module.exports = {
  doctorBelongsToSpecialization,
  createEntry,
  findEntryForUpdate,
  findEntryDetailedById,
  updateEntryStatus,
  updatePriority,
  listEntries,
  listMyStatus,
  findExpiredPendingOfferIds,
  findTopCandidate,
  createOffer,
  peekOffer,
  findOfferForUpdate,
  updateOfferStatus,
  findActiveOfferBySlot,
  findActiveOfferByEntry,
  cancelOtherPendingOffers,
  insertSlotEvent,
  claimNextEvent,
  markEventProcessed,
  insertAudit,
  listAuditLog,
};
