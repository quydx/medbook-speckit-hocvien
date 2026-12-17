// QA — Activity 2 (WB-3) · T7b Lazy-expiry tại các điểm chạm slot.
// API Testing (QA-API-*) + Integration Testing (QA-INT-*) trên PostgreSQL thật.
// Thiết kế: bai-nop/day3/activity2-qa/test-execution-report.md §2.
// Chạy: node --test --test-concurrency=1 tests/qa/t7b-api-integration.test.js
// Seed: user 1 An (patient 1, appt 1 ở slot 2 — BS Hùng/doctor 1, Tim mạch), 2 Mai (staff),
// 3 Linh (patient 2, appt 2 ở slot 7 — doctor 4, Tim mạch), 4 Huy (p3), 5 Nhi (p4), 6 Nam (p5).
const test = require("node:test");
const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../../server");

let server;
let baseUrl;

const STAFF = 2;
const SLOT_KEYS = [
  "date", "doctorId", "doctorName", "endTime", "id", "room", "specialization",
  "specializationId", "startTime", "status", "title",
];

function headers(userId) {
  const base = { "Content-Type": "application/json" };
  return userId ? { ...base, "X-Demo-User-Id": String(userId) } : base;
}

async function call(method, path, userId, body) {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: headers(userId),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function joinWaitlist(userId, { specializationId = 1, doctorId } = {}) {
  const result = await call("POST", "/api/waitlist/entries", userId, { specializationId, doctorId });
  assert.equal(result.status, 201, JSON.stringify(result.body));
  await new Promise((resolve) => setTimeout(resolve, 10)); // created_at tách biệt (BR-03)
  return result.body.data;
}

async function freeSlot2() {
  const result = await call("POST", "/api/appointments/1/cancel", 1, {});
  assert.equal(result.status, 200);
}

async function backdatePendingOffers() {
  await pool.query(
    "update waitlist_offers set expires_at = now() - interval '1 minute' where status = 'dang_cho'",
  );
}

async function offersOfSlot(slotId) {
  const { rows } = await pool.query(
    `select wo.id, wo.status, we.patient_id as "patientId"
     from waitlist_offers wo join waitlist_entries we on we.id = wo.waitlist_entry_id
     where wo.slot_id = $1 order by wo.id`,
    [slotId],
  );
  return rows;
}

async function countAudit(action) {
  const { rows } = await pool.query(
    "select count(*)::int as n from waitlist_audit_log where action = $1",
    [action],
  );
  return rows[0].n;
}

async function activeAppointments(slotId) {
  const { rows } = await pool.query(
    "select count(*)::int as n from appointments where slot_id = $1 and status in ('booked','confirmed')",
    [slotId],
  );
  return rows[0].n;
}

/** Staff tạo N slot mới (doctor 1, Tim mạch) ngày 2099-02-01, trả về danh sách id. */
async function createSlots(count, date = "2099-02-01") {
  const ids = [];
  for (let i = 0; i < count; i += 1) {
    const minutes = 6 * 60 + i * 10;
    const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    // eslint-disable-next-line no-await-in-loop
    const result = await call("POST", "/api/slots", STAFF, {
      doctorId: 1, date, startTime: hhmm(minutes), endTime: hhmm(minutes + 10),
    });
    assert.equal(result.status, 201);
    ids.push(result.body.data.id);
  }
  return ids;
}

/** Chuẩn bị dữ liệu: entry giữ một offer ĐÃ QUÁ HẠN trên mỗi slot (ghi thẳng DB — chỉ là setup). */
async function seedOverdueOffers(entryId, slotIds) {
  for (const slotId of slotIds) {
    // eslint-disable-next-line no-await-in-loop
    await pool.query(
      `insert into waitlist_offers (waitlist_entry_id, slot_id, status, expires_at)
       values ($1, $2, 'dang_cho', now() - interval '1 minute')`,
      [entryId, slotId],
    );
  }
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
  if (server) await new Promise((resolve) => server.close(resolve));
  await pool.end();
});

/* ═════════════════════════════ API TESTING ═════════════════════════════ */

test("QA-API-01 Constitution I/AC-07: 4 touch points still return 401 without X-Demo-User-Id and cause no expiry side-effect", async () => {
  await joinWaitlist(5);
  await freeSlot2();
  await backdatePendingOffers();

  const results = await Promise.all([
    call("GET", "/api/doctors/1/slots"),
    call("GET", "/api/slots/available"),
    call("POST", "/api/appointments", undefined, { slotId: 2 }),
    call("PUT", "/api/slots/2", undefined, { status: "booked" }),
  ]);
  results.forEach((result) => assert.equal(result.status, 401));
  assert.equal((await offersOfSlot(2))[0].status, "dang_cho", "no side-effect for unauthenticated calls");
});

test("QA-API-02 AC-07: wrong-role calls get 403 and do not expire the overdue offer", async () => {
  await joinWaitlist(5);
  await freeSlot2();
  await backdatePendingOffers();

  const asPatient = await call("PUT", "/api/slots/2", 4, { status: "booked" });
  assert.equal(asPatient.status, 403);
  assert.equal(asPatient.body.error, "Không đủ quyền");
  const asStaff = await call("POST", "/api/appointments", STAFF, { slotId: 2 });
  assert.equal(asStaff.status, 403);
  assert.equal((await offersOfSlot(2))[0].status, "dang_cho");
});

test("QA-API-03 Constitution I: response shape of both public slot lists is unchanged", async () => {
  await joinWaitlist(5);
  await freeSlot2();
  await backdatePendingOffers();

  for (const path of ["/api/doctors/1/slots", "/api/slots/available"]) {
    // eslint-disable-next-line no-await-in-loop
    const result = await call("GET", path, 4);
    assert.equal(result.status, 200);
    assert.deepEqual(Object.keys(result.body), ["data"]);
    assert.ok(result.body.data.length > 0);
    result.body.data.forEach((slot) => assert.deepEqual(Object.keys(slot).sort(), SLOT_KEYS));
  }
});

test("QA-API-04 AC-06/BR-07a: date filter of GET /doctors/:id/slots works after expiry", async () => {
  await joinWaitlist(5);
  await freeSlot2();
  await backdatePendingOffers();
  const { rows } = await pool.query("select to_char(date, 'YYYY-MM-DD') as d from slots where id = 2");

  const sameDay = await call("GET", `/api/doctors/1/slots?date=${rows[0].d}`, 4);
  assert.ok(sameDay.body.data.some((slot) => slot.id === 2));
  const otherDay = await call("GET", "/api/doctors/1/slots?date=2099-12-31", 4);
  assert.deepEqual(otherDay.body.data, []);
});

test("QA-API-05 AC-06/BR-07b: booking a released slot accepts slotId as string and keeps type=online", async () => {
  await joinWaitlist(5);
  await freeSlot2();
  await backdatePendingOffers();

  const result = await call("POST", "/api/appointments", 4, { slotId: "2", type: "online" });
  assert.equal(result.status, 201);
  assert.equal(result.body.data.slotId, 2);
  assert.equal(result.body.data.type, "online");
  assert.equal(result.body.data.status, "booked");
});

test("QA-API-06 Constitution I: unknown slot ids keep the old 404, invalid status keeps the old 400", async () => {
  const book = await call("POST", "/api/appointments", 4, { slotId: 9999 });
  assert.equal(book.status, 404);
  assert.equal(book.body.error, "Không tìm thấy khung giờ");
  const edit = await call("PUT", "/api/slots/9999", STAFF, { status: "booked" });
  assert.equal(edit.status, 404);
  assert.equal(edit.body.error, "Không tìm thấy khung giờ");
  const badStatus = await call("PUT", "/api/slots/3", STAFF, { status: "xyz" });
  assert.equal(badStatus.status, 400);
  assert.equal(badStatus.body.error, "Trạng thái slot không hợp lệ");
});

test("QA-API-07 AC-04/Q35: after a third party touched the slot, the holder's late accept and reject both get 409 'Đề xuất đã hết hạn'", async () => {
  await joinWaitlist(5);
  await freeSlot2();
  const offerId = (await offersOfSlot(2))[0].id;
  await backdatePendingOffers();

  await call("GET", "/api/slots/available", 4); // Huy chạm vào trước
  const accept = await call("POST", `/api/waitlist/offers/${offerId}/accept`, 5, {});
  assert.equal(accept.status, 409);
  assert.equal(accept.body.error, "Đề xuất đã hết hạn");
  const reject = await call("POST", `/api/waitlist/offers/${offerId}/reject`, 5, {});
  assert.equal(reject.status, 409);
  assert.equal(reject.body.error, "Đề xuất đã hết hạn");
});

/* ═════════════════════════════ INTEGRATION TESTING ═════════════════════════════ */

test("QA-INT-01 AC-04→AC-06 (F2): multi-hop chain Nhi expires → Nam offered → Nam expires → slot public → bookable", async () => {
  await joinWaitlist(5); // Nhi
  await joinWaitlist(6); // Nam
  await freeSlot2();

  await backdatePendingOffers();
  let list = await call("GET", "/api/doctors/1/slots", 4);
  assert.ok(!list.body.data.some((slot) => slot.id === 2), "hop 1: held for Nam");
  assert.deepEqual((await offersOfSlot(2)).map((o) => [o.status, o.patientId]), [["het_han", 4], ["dang_cho", 5]]);

  await backdatePendingOffers();
  list = await call("GET", "/api/doctors/1/slots", 4);
  assert.ok(list.body.data.some((slot) => slot.id === 2), "hop 2: no candidate left, slot public");
  assert.deepEqual((await offersOfSlot(2)).map((o) => o.status), ["het_han", "het_han"]);

  const book = await call("POST", "/api/appointments", 4, { slotId: 2 });
  assert.equal(book.status, 201);
  assert.equal(await countAudit("offer_expired"), 2);
});

test("QA-INT-02 BR-03 after expiry: a next candidate with a conflicting appointment at the same time is skipped", async () => {
  const target = await call("POST", "/api/slots", STAFF, { doctorId: 4, date: "2099-01-20", startTime: "08:00", endTime: "08:30" });
  const conflict = await call("POST", "/api/slots", STAFF, { doctorId: 1, date: "2099-01-20", startTime: "08:00", endTime: "08:30" });
  assert.equal((await call("POST", "/api/appointments", 4, { slotId: conflict.body.data.id })).status, 201); // Huy bận 08:00

  await joinWaitlist(5); // Nhi — đứng đầu
  await joinWaitlist(4); // Huy — kế tiếp nhưng trùng giờ
  const targetId = target.body.data.id;
  await call("PUT", `/api/slots/${targetId}`, STAFF, { status: "booked" });
  await call("PUT", `/api/slots/${targetId}`, STAFF, { status: "available" }); // giải phóng → offer cho Nhi
  assert.equal((await offersOfSlot(targetId))[0].patientId, 4);

  await backdatePendingOffers();
  const list = await call("GET", "/api/doctors/4/slots?date=2099-01-20", 3);
  assert.ok(list.body.data.some((slot) => slot.id === targetId), "Huy skipped → no candidate → public");
  assert.deepEqual((await offersOfSlot(targetId)).map((o) => o.status), ["het_han"]);
});

test("QA-INT-03 BR-03 after expiry: an entry restricted to another doctor is not offered the released slot", async () => {
  await joinWaitlist(5); // Nhi — Tim mạch, bác sĩ nào cũng được
  await joinWaitlist(6, { specializationId: 1, doctorId: 4 }); // Nam — chỉ BS Tuấn (doctor 4)
  await freeSlot2(); // slot 2 là của doctor 1
  await backdatePendingOffers();

  const list = await call("GET", "/api/slots/available", 3);
  assert.ok(list.body.data.some((slot) => slot.id === 2));
  assert.equal((await offersOfSlot(2)).length, 1, "Nam must not receive an offer for doctor 1");
});

test("QA-INT-04 BR-08/AC-08: audit trail and privacy after a third-party expiry", async () => {
  const nhi = await joinWaitlist(5);
  const nam = await joinWaitlist(6);
  await freeSlot2();
  await backdatePendingOffers();
  await call("POST", "/api/appointments", 4, { slotId: 2 }); // Huy chạm vào (bị 409)

  const audit = await call("GET", "/api/waitlist/audit-log", STAFF);
  assert.equal(audit.status, 200);
  const expired = audit.body.data.filter((row) => row.action === "offer_expired");
  assert.equal(expired.length, 1);
  assert.equal(expired[0].entryId, nhi.id);
  assert.equal(expired[0].actorUserId, null);
  assert.ok(audit.body.data.some((row) => row.action === "offer_created" && row.entryId === nam.id));
  assert.equal((await call("GET", "/api/waitlist/audit-log", 5)).status, 403, "patient cannot read audit");

  const nhiStatus = await call("GET", "/api/waitlist/my-status", 5);
  assert.equal(nhiStatus.body.data[0].status, "dang_cho");
  assert.equal(nhiStatus.body.data[0].offerId, null);
  assert.ok(!JSON.stringify(nhiStatus.body).includes("priority"), "AC-08");
});

test("QA-INT-05 OQ-QA-02 (observation): the next candidate booking the slot directly gets 409, then can accept the offer", async () => {
  await joinWaitlist(5); // Nhi
  await joinWaitlist(6); // Nam
  await freeSlot2();
  await backdatePendingOffers();

  const direct = await call("POST", "/api/appointments", 6, { slotId: 2 }); // chính Nam đặt thẳng
  assert.equal(direct.status, 409);
  assert.equal(direct.body.error, "Khung giờ đã được đặt");

  const namOffer = (await call("GET", "/api/waitlist/my-status", 6)).body.data[0];
  assert.equal(namOffer.offerStatus, "dang_cho");
  const accept = await call("POST", `/api/waitlist/offers/${namOffer.offerId}/accept`, 6, {});
  assert.equal(accept.status, 200);
  assert.equal(accept.body.data.slotId, 2);
});

test("QA-INT-06 Constitution V: overdue offers on several slots expired by parallel requests — no deadlock, each exactly once", async () => {
  const nhi = await joinWaitlist(5);
  await joinWaitlist(6); // Nam — sẽ nhận offer mới cho từng slot
  const slotIds = await createSlots(8);
  await seedOverdueOffers(nhi.id, slotIds);

  const results = await Promise.all([
    ...Array.from({ length: 4 }, () => call("GET", "/api/slots/available", 3)),
    ...slotIds.slice(0, 4).map((id) => call("PUT", `/api/slots/${id}`, STAFF, { status: "booked" })),
  ]);
  results.slice(0, 4).forEach((result) => assert.equal(result.status, 200));
  results.slice(4).forEach((result) => assert.ok([200, 409].includes(result.status), `got ${result.status}`));

  assert.equal(await countAudit("offer_expired"), 8, "each overdue offer expired exactly once");
  for (const slotId of slotIds) {
    // eslint-disable-next-line no-await-in-loop
    const offers = await offersOfSlot(slotId);
    assert.ok(offers.filter((o) => o.status === "dang_cho").length <= 1, `BR-04 on slot ${slotId}`);
    assert.equal(offers.filter((o) => o.status === "het_han").length, 1);
  }
});

test("QA-INT-07 K1/CR-03 stress: concurrent direct bookings vs lazy-expiry never double-allocate a slot", async (t) => {
  const ROUNDS = 60;
  let bookingWonWhileNamWaiting = 0;
  for (let round = 0; round < ROUNDS; round += 1) {
    // eslint-disable-next-line no-await-in-loop
    if (round > 0) await migrateAndSeed({ reset: true });
    /* eslint-disable no-await-in-loop */
    await joinWaitlist(5);
    await joinWaitlist(6);
    await freeSlot2();
    await backdatePendingOffers();
    const results = await Promise.all([
      call("GET", "/api/slots/available", 3),
      call("POST", "/api/appointments", 1, { slotId: 2 }),
      call("POST", "/api/appointments", 3, { slotId: 2 }),
      call("POST", "/api/appointments", 4, { slotId: 2 }),
      call("GET", "/api/doctors/1/slots", 1),
    ]);
    const wins = results.slice(1, 4).filter((r) => r.status === 201).length;
    const pending = (await offersOfSlot(2)).filter((o) => o.status === "dang_cho").length;
    const appts = await activeAppointments(2);
    /* eslint-enable no-await-in-loop */
    assert.ok(wins <= 1, `round ${round}: ${wins} bookings succeeded`);
    assert.ok(pending + appts <= 1, `round ${round}: pending=${pending} appointments=${appts}`);
    if (wins === 1) bookingWonWhileNamWaiting += 1;
  }
  t.diagnostic(`K1: direct booking took the slot from the waiting candidate in ${bookingWonWhileNamWaiting}/${ROUNDS} rounds`);
});

test("QA-INT-08 K2/CR-04 performance: first public listing with many overdue offers (measured, no SLA — OQ-QA-01)", async (t) => {
  for (const count of [25, 100]) {
    /* eslint-disable no-await-in-loop */
    await migrateAndSeed({ reset: true });
    const nhi = await joinWaitlist(5);
    await joinWaitlist(6); // Nam nhận offer mới cho mỗi slot → đường đi nặng nhất
    const slotIds = await createSlots(count, count === 25 ? "2099-03-01" : "2099-03-02");

    let start = performance.now();
    await call("GET", "/api/slots/available", 3);
    const baseline = performance.now() - start;

    await seedOverdueOffers(nhi.id, slotIds);
    start = performance.now();
    const first = await call("GET", "/api/slots/available", 3);
    const firstMs = performance.now() - start;
    start = performance.now();
    await call("GET", "/api/slots/available", 3);
    const secondMs = performance.now() - start;
    /* eslint-enable no-await-in-loop */

    assert.equal(first.status, 200);
    assert.equal(await countAudit("offer_expired"), count);
    t.diagnostic(
      `K2 n=${count}: baseline=${baseline.toFixed(0)}ms first=${firstMs.toFixed(0)}ms ` +
        `(${(firstMs / count).toFixed(1)}ms/offer) second=${secondMs.toFixed(0)}ms`,
    );
  }
});

test("QA-INT-09 Q-3/K3 (scope boundary): staff views do not trigger lazy-expiry and do not show the hold", async () => {
  await joinWaitlist(5);
  await joinWaitlist(6);
  await freeSlot2();
  await backdatePendingOffers();

  const staffSlots = await call("GET", "/api/slots", STAFF);
  const slot2 = staffSlots.body.data.find((slot) => slot.id === 2);
  assert.equal(slot2.status, "available", "staff sees 'available' — no hold indicator");
  const entries = await call("GET", "/api/waitlist/entries", STAFF);
  assert.equal(entries.status, 200);
  assert.equal((await offersOfSlot(2))[0].status, "dang_cho", "staff views are not touch points");
});
