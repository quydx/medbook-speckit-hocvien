// Danh sách chờ (Dynamic Appointment Rescheduling & Waiting List Management).
// Mỗi test có comment "AC-x" trỏ về bai-nop/day2 (04-acceptance-criteria.md) /
// spec/waitlist-feature.md mục 3. Seed dùng: patients 1..5 (An,Linh,Huy,Nhi,Nam),
// users 1(An/patient),2(Mai/staff),3(Linh/patient),4(Huy/patient),5(Nhi/patient),
// 6(Nam/patient),7(Khánh/staff),8(Lan/staff). slots: 1,2(booked/appt1,doctor1,
// Tim mạch),3,4,5,6,7(booked/appt2,doctor4,Tim mạch),8..12. doctor1=Hùng,
// doctor4=Tuấn — cả hai cùng chuyên khoa 1 (Tim mạch).
const test = require("node:test");
const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../server");

let server;
let baseUrl;

function headers(userId) {
  return {
    "Content-Type": "application/json",
    "X-Demo-User-Id": String(userId),
  };
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const body = await response.json();
  return { response, body };
}

async function registerWaitlist(userId, { specializationId = 1, doctorId } = {}) {
  return request("/api/waitlist/entries", {
    method: "POST",
    headers: headers(userId),
    body: JSON.stringify({ specializationId, doctorId }),
  });
}

async function myStatus(userId) {
  const { body } = await request("/api/waitlist/my-status", { headers: headers(userId) });
  return body.data;
}

async function cancelAppointment(userId, appointmentId) {
  return request(`/api/appointments/${appointmentId}/cancel`, {
    method: "POST",
    headers: headers(userId),
    body: "{}",
  });
}

/** Backdate expires_at trực tiếp trên DB để mô phỏng "đã quá 30 phút" không cần chờ thật. */
async function backdateOffer(offerId) {
  await pool.query("update waitlist_offers set expires_at = now() - interval '1 minute' where id = $1", [
    offerId,
  ]);
}

test.before(async () => {
  await migrateAndSeed({ reset: true });
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.beforeEach(async () => {
  await migrateAndSeed({ reset: true });
});

test.after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await pool.end();
});

/* ───────────────────────────  AC-01 — Happy path  ─────────────────────────── */

test("AC-01: cancel frees a slot and the sole waiting candidate gets an offer they can accept", async () => {
  // Huy (patient 3) đăng ký chờ Tim mạch, không yêu cầu bác sĩ cụ thể.
  const reg = await registerWaitlist(4, { specializationId: 1 });
  assert.equal(reg.response.status, 201);

  // An hủy lịch slot 2 (doctor 1 - Tim mạch) -> trigger Offer Engine.
  const cancel = await cancelAppointment(1, 1);
  assert.equal(cancel.response.status, 200);

  const status = await myStatus(4);
  assert.equal(status.length, 1);
  assert.equal(status[0].offerStatus, "dang_cho");
  assert.equal(status[0].slotId, 2);
  assert.ok(status[0].offerExpiresAt);

  const accept = await request(`/api/waitlist/offers/${status[0].offerId}/accept`, {
    method: "POST",
    headers: headers(4),
    body: "{}",
  });
  assert.equal(accept.response.status, 200);
  assert.equal(accept.body.data.slotId, 2);
  assert.equal(accept.body.data.status, "booked");
  assert.equal(accept.body.data.patientId, 3);

  const afterAccept = await myStatus(4);
  assert.equal(afterAccept[0].status, "da_nhan");
  assert.equal(afterAccept[0].offerStatus, null);
});

/* ───────────────────────────  AC-02 — Reject cascades to next candidate  ─────────────────────────── */

test("AC-02: rejecting an offer moves it to the next ranked candidate, original stays dang_cho", async () => {
  await registerWaitlist(5, { specializationId: 1 }); // Nhi - đăng ký trước
  await new Promise((resolve) => setTimeout(resolve, 10));
  await registerWaitlist(6, { specializationId: 1 }); // Nam - đăng ký sau

  await cancelAppointment(1, 1); // free slot 2 (Tim mạch)

  const nhiBefore = await myStatus(5);
  assert.equal(nhiBefore[0].offerStatus, "dang_cho");
  const offerId = nhiBefore[0].offerId;

  const reject = await request(`/api/waitlist/offers/${offerId}/reject`, {
    method: "POST",
    headers: headers(5),
    body: "{}",
  });
  assert.equal(reject.response.status, 200);

  const nhiAfter = await myStatus(5);
  assert.equal(nhiAfter[0].status, "dang_cho");
  assert.equal(nhiAfter[0].offerStatus, null);

  const namAfter = await myStatus(6);
  assert.equal(namAfter[0].offerStatus, "dang_cho");
  assert.equal(namAfter[0].slotId, 2);
});

/* ───────────────────────────  AC-03 — Withdraw while holding an offer  ─────────────────────────── */

test("AC-03: withdrawing while an offer is pending cancels it immediately (entry -> da_rut)", async () => {
  const reg = await registerWaitlist(5, { specializationId: 1 });
  const entryId = reg.body.data.id;

  await cancelAppointment(1, 1);
  const before = await myStatus(5);
  assert.equal(before[0].offerStatus, "dang_cho");

  const withdraw = await request(`/api/waitlist/entries/${entryId}/cancel`, {
    method: "POST",
    headers: headers(5),
    body: "{}",
  });
  assert.equal(withdraw.response.status, 200);

  const after = await myStatus(5);
  assert.equal(after[0].status, "da_rut");

  // Không còn ứng viên nào khác -> slot 2 hiện lại công khai (AC-06).
  const slots = await request("/api/doctors/1/slots", { headers: headers(4) });
  assert.ok(slots.body.data.some((slot) => slot.id === 2 && slot.status === "available"));
});

/* ───────────────────────────  AC-04 — Timeout / lazy-check  ─────────────────────────── */

test("AC-04: an expired offer cannot be accepted and lazy-check reopens it to the next candidate", async () => {
  await registerWaitlist(5, { specializationId: 1 }); // Nhi
  await new Promise((resolve) => setTimeout(resolve, 10));
  await registerWaitlist(6, { specializationId: 1 }); // Nam

  await cancelAppointment(1, 1);
  const nhiStatus = await myStatus(5);
  const offerId = nhiStatus[0].offerId;

  await backdateOffer(offerId);

  const accept = await request(`/api/waitlist/offers/${offerId}/accept`, {
    method: "POST",
    headers: headers(5),
    body: "{}",
  });
  assert.equal(accept.response.status, 409);
  assert.match(accept.body.error, /hết hạn/);

  const nhiAfter = await myStatus(5);
  assert.equal(nhiAfter[0].status, "dang_cho");
  assert.equal(nhiAfter[0].offerStatus, null);

  const namAfter = await myStatus(6);
  assert.equal(namAfter[0].offerStatus, "dang_cho");
});

test("AC-04: viewing my-status also lazy-expires a stale offer (no accept/reject call needed)", async () => {
  await registerWaitlist(5, { specializationId: 1 });
  await cancelAppointment(1, 1);
  const before = await myStatus(5);
  await backdateOffer(before[0].offerId);

  const after = await myStatus(5);
  assert.equal(after[0].offerStatus, null);
  assert.equal(after[0].status, "dang_cho");
});

/* ───────────────────────────  AC-05 / BR-07 — Slot held for an offer  ─────────────────────────── */

test("AC-05/BR-07: staff cannot edit a slot while it is held for a pending offer, booking is blocked too", async () => {
  await registerWaitlist(5, { specializationId: 1 });
  await cancelAppointment(1, 1); // slot 2 is now held for Nhi's offer

  const blockAttempt = await request("/api/slots/2", {
    method: "PUT",
    headers: headers(2),
    body: JSON.stringify({ status: "booked" }),
  });
  assert.equal(blockAttempt.response.status, 409);
  assert.match(blockAttempt.body.error, /danh sách chờ/);

  const bookAttempt = await request("/api/appointments", {
    method: "POST",
    headers: headers(4), // Huy, not the offer holder
    body: JSON.stringify({ slotId: 2 }),
  });
  assert.equal(bookAttempt.response.status, 409);
  assert.equal(bookAttempt.body.error, "Khung giờ đã được đặt");

  const available = await request("/api/doctors/1/slots", { headers: headers(4) });
  assert.ok(!available.body.data.some((slot) => slot.id === 2));
});

/* ───────────────────────────  AC-06 — No eligible candidate  ─────────────────────────── */

test("AC-06: freeing a slot with no waiting candidate leaves it publicly available", async () => {
  const cancel = await cancelAppointment(1, 1);
  assert.equal(cancel.response.status, 200);

  const available = await request("/api/doctors/1/slots", { headers: headers(4) });
  assert.ok(available.body.data.some((slot) => slot.id === 2 && slot.status === "available"));
});

/* ───────────────────────────  AC-07 — Ownership forgery  ─────────────────────────── */

test("AC-07: a different patient cannot accept or reject someone else's offer", async () => {
  await registerWaitlist(5, { specializationId: 1 }); // Nhi holds the offer
  await cancelAppointment(1, 1);
  const status = await myStatus(5);
  const offerId = status[0].offerId;

  const acceptAsOther = await request(`/api/waitlist/offers/${offerId}/accept`, {
    method: "POST",
    headers: headers(6), // Nam, not the owner
    body: "{}",
  });
  assert.equal(acceptAsOther.response.status, 403);
  assert.equal(acceptAsOther.body.error, "Không đủ quyền");

  const rejectAsOther = await request(`/api/waitlist/offers/${offerId}/reject`, {
    method: "POST",
    headers: headers(6),
    body: "{}",
  });
  assert.equal(rejectAsOther.response.status, 403);

  // Offer vẫn còn hiệu lực cho đúng chủ sở hữu.
  const stillPending = await myStatus(5);
  assert.equal(stillPending[0].offerStatus, "dang_cho");
});

/* ───────────────────────────  AC-08 — Priority hidden from patients  ─────────────────────────── */

test("AC-08: patient's own waitlist view never exposes the priority field", async () => {
  await registerWaitlist(5, { specializationId: 1 });
  const status = await myStatus(5);
  assert.ok(!("priority" in status[0]));

  const staffView = await request("/api/waitlist/entries", { headers: headers(2) });
  assert.ok("priority" in staffView.body.data[0]);
});

/* ───────────────────────────  BR-03 — Ranking: priority outranks FIFO  ─────────────────────────── */

test("BR-03: a higher medical priority is offered first even if registered later", async () => {
  await registerWaitlist(6, { specializationId: 1 }); // Nam first, "thuong"
  await new Promise((resolve) => setTimeout(resolve, 10));
  const nhiReg = await registerWaitlist(5, { specializationId: 1 }); // Nhi second

  // Staff nâng Nhi lên "khan_cap" sau khi đăng ký.
  const promote = await request(`/api/waitlist/entries/${nhiReg.body.data.id}/priority`, {
    method: "PUT",
    headers: headers(2),
    body: JSON.stringify({ priority: "khan_cap" }),
  });
  assert.equal(promote.response.status, 200);

  await cancelAppointment(1, 1);

  const nhiStatus = await myStatus(5);
  const namStatus = await myStatus(6);
  assert.equal(nhiStatus[0].offerStatus, "dang_cho");
  assert.equal(namStatus[0].offerStatus, null);
});

/* ───────────────────────────  BR-03 — Ranking: exact doctor match tie-break  ─────────────────────────── */

test("BR-03: an entry requesting the exact doctor outranks a same-priority generic request", async () => {
  await registerWaitlist(6, { specializationId: 1 }); // Nam - bất kỳ bác sĩ Tim mạch, đăng ký trước
  await new Promise((resolve) => setTimeout(resolve, 10));
  await registerWaitlist(5, { specializationId: 1, doctorId: 4 }); // Nhi - đúng BS Tuấn (doctor 4)

  // Hủy lịch của Linh (slot 7, doctor 4) -> free đúng slot của bác sĩ Tuấn.
  const cancel = await cancelAppointment(3, 2);
  assert.equal(cancel.response.status, 200);

  const nhiStatus = await myStatus(5);
  const namStatus = await myStatus(6);
  assert.equal(nhiStatus[0].offerStatus, "dang_cho");
  assert.equal(nhiStatus[0].slotId, 7);
  assert.equal(namStatus[0].offerStatus, null);
});

/* ───────────────────────────  BR-03 — Schedule-conflict exclusion  ─────────────────────────── */

test("BR-03: a candidate with a conflicting active appointment at the same date/time is skipped", async () => {
  // Staff tạo 1 slot mới cho doctor 4 (Tim mạch) trùng giờ với slot 1 (doctor 1, 08:00-08:30).
  const newSlot = await request("/api/slots", {
    method: "POST",
    headers: headers(2),
    body: JSON.stringify({ doctorId: 4, date: "2099-01-20", startTime: "08:00", endTime: "08:30" }),
  });
  assert.equal(newSlot.response.status, 201);
  const newSlotId = newSlot.body.data.id;

  // Staff tạo 1 slot của doctor 1 cùng ngày/giờ để Huy đặt trước, tạo xung đột lịch thật.
  const conflictSlot = await request("/api/slots", {
    method: "POST",
    headers: headers(2),
    body: JSON.stringify({ doctorId: 1, date: "2099-01-20", startTime: "08:00", endTime: "08:30" }),
  });
  const conflictSlotId = conflictSlot.body.data.id;

  const book = await request("/api/appointments", {
    method: "POST",
    headers: headers(4), // Huy
    body: JSON.stringify({ slotId: conflictSlotId }),
  });
  assert.equal(book.response.status, 201);

  await registerWaitlist(4, { specializationId: 1 }); // Huy xin chờ Tim mạch, bất kỳ bác sĩ

  // Giải phóng newSlot bằng chặn rồi mở lại (mô phỏng US-07 trigger loại B).
  await request(`/api/slots/${newSlotId}`, {
    method: "PUT",
    headers: headers(2),
    body: JSON.stringify({ status: "booked" }),
  });
  await request(`/api/slots/${newSlotId}`, {
    method: "PUT",
    headers: headers(2),
    body: JSON.stringify({ status: "available" }),
  });

  // Huy là ứng viên duy nhất nhưng đang trùng giờ -> không nhận offer; slot hiện công khai.
  const huyStatus = await myStatus(4);
  assert.equal(huyStatus[0].offerStatus, null);

  const available = await request(`/api/doctors/4/slots?date=2099-01-20`, { headers: headers(4) });
  assert.ok(available.body.data.some((slot) => slot.id === newSlotId && slot.status === "available"));
});

/* ───────────────────────────  OQ-ARCH-01 — Accepting one offer cancels the entry's other pending offers  ─────────────────────────── */

test("OQ-ARCH-01: accepting one offer auto-cancels the same entry's other pending offer and frees that slot", async () => {
  await registerWaitlist(6, { specializationId: 1 }); // Nam - một entry duy nhất, bất kỳ bác sĩ Tim mạch

  await cancelAppointment(1, 1); // free slot 2 (doctor 1) -> offer #1
  await cancelAppointment(2, 2); // staff hủy hộ Linh -> free slot 7 (doctor 4) -> offer #2

  // listMyStatus LEFT JOIN theo offer "dang_cho" -> cùng 1 entry xuất hiện 2 lần vì đang
  // giữ đồng thời 2 offer khác slot (chính là tình huống OQ-ARCH-01 mô tả).
  const status = await myStatus(6);
  assert.equal(status.length, 2);
  const offerForSlot2 = status.find((item) => item.slotId === 2);
  assert.ok(offerForSlot2, "phải có một offer đang treo cho slot 2");

  const accept = await request(`/api/waitlist/offers/${offerForSlot2.offerId}/accept`, {
    method: "POST",
    headers: headers(6),
    body: "{}",
  });
  assert.equal(accept.response.status, 200);
  assert.equal(accept.body.data.slotId, 2);

  // Offer còn lại (slot 7) phải bị hủy hộ và slot 7 quay lại công khai (không còn ứng viên khác).
  const available = await request("/api/doctors/4/slots", { headers: headers(4) });
  assert.ok(available.body.data.some((slot) => slot.id === 7 && slot.status === "available"));
});

/* ───────────────────────────  Concurrency — exactly one accept succeeds  ─────────────────────────── */

test("concurrency: two simultaneous accepts on the same offer produce exactly one success", async () => {
  await registerWaitlist(5, { specializationId: 1 });
  await cancelAppointment(1, 1);
  const status = await myStatus(5);
  const offerId = status[0].offerId;

  const acceptOnce = () =>
    request(`/api/waitlist/offers/${offerId}/accept`, {
      method: "POST",
      headers: headers(5),
      body: "{}",
    });

  const results = await Promise.all([acceptOnce(), acceptOnce()]);
  const statuses = results.map((item) => item.response.status).sort();
  assert.deepEqual(statuses, [200, 409]);
});

/* ───────────────────────────  US-01/US-11 — registration validation  ─────────────────────────── */

test("US-11: staff can register a patient on behalf of a phone caller, with an explicit priority", async () => {
  const reg = await request("/api/waitlist/entries", {
    method: "POST",
    headers: headers(2),
    body: JSON.stringify({ patientId: 4, specializationId: 1, priority: "uu_tien" }),
  });
  assert.equal(reg.response.status, 201);
  assert.equal(reg.body.data.priority, "uu_tien");
  assert.equal(reg.body.data.patientId, 4);
});

test("addEntry rejects a doctorId that does not belong to the chosen specialization", async () => {
  const reg = await request("/api/waitlist/entries", {
    method: "POST",
    headers: headers(4),
    body: JSON.stringify({ specializationId: 1, doctorId: 2 }), // doctor 2 = Mai, Da liễu, not Tim mạch
  });
  assert.equal(reg.response.status, 400);
});

test("addEntry rejects an invalid priority value", async () => {
  const reg = await request("/api/waitlist/entries", {
    method: "POST",
    headers: headers(2),
    body: JSON.stringify({ patientId: 4, specializationId: 1, priority: "cao_nhat" }),
  });
  assert.equal(reg.response.status, 400);
});

/* ───────────────────────────  US-14 — staff can remove any patient's entry  ─────────────────────────── */

test("US-14: staff can remove another patient's waitlist entry", async () => {
  const reg = await registerWaitlist(5, { specializationId: 1 });
  const entryId = reg.body.data.id;

  const remove = await request(`/api/waitlist/entries/${entryId}/cancel`, {
    method: "POST",
    headers: headers(2), // staff, not the entry's own patient
    body: "{}",
  });
  assert.equal(remove.response.status, 200);

  const after = await myStatus(5);
  assert.equal(after[0].status, "da_rut");
});

test("a patient cannot remove another patient's waitlist entry", async () => {
  const reg = await registerWaitlist(5, { specializationId: 1 });
  const entryId = reg.body.data.id;

  const remove = await request(`/api/waitlist/entries/${entryId}/cancel`, {
    method: "POST",
    headers: headers(6), // Nam, not the owner
    body: "{}",
  });
  assert.equal(remove.response.status, 403);
});
