// T7b — Lazy-expiry tại các điểm chạm slot (US-08 · AC-04, AC-06 · BR-05, BR-07).
// Xem bai-nop/day3/activity1-development/unit-test-report.md.
// Seed: user 1 = An (patient 1, có appointment 1 ở slot 2 — bác sĩ 1, Tim mạch),
// user 2 = Mai (staff), user 4 = Huy, user 5 = Nhi, user 6 = Nam (đều là patient).
// "Quá hạn 30 phút" được giả lập bằng cách lùi expires_at trên DB (NFR-6), không chờ thật.
const test = require("node:test");
const assert = require("node:assert/strict");
const { app, migrateAndSeed, pool } = require("../server");
const waitlistService = require("../src/services/waitlistService");

let server;
let baseUrl;

function headers(userId) {
  return { "Content-Type": "application/json", "X-Demo-User-Id": String(userId) };
}

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, options);
  return { response, body: await response.json() };
}

async function registerWaitlist(userId, specializationId = 1) {
  const result = await request("/api/waitlist/entries", {
    method: "POST",
    headers: headers(userId),
    body: JSON.stringify({ specializationId }),
  });
  assert.equal(result.response.status, 201);
  // created_at khác nhau để thứ tự BR-03 (ghi danh sớm hơn) xác định.
  await new Promise((resolve) => setTimeout(resolve, 10));
  return result.body.data;
}

/** An hủy appointment 1 → slot 2 được giải phóng → Offer Engine mời người đứng đầu. */
async function freeSlot2() {
  const result = await request("/api/appointments/1/cancel", {
    method: "POST",
    headers: headers(1),
    body: "{}",
  });
  assert.equal(result.response.status, 200);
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

async function backdateAllPendingOffers() {
  await pool.query(
    "update waitlist_offers set expires_at = now() - interval '1 minute' where status = 'dang_cho'",
  );
}

async function publicSlotsOfDoctor1(userId = 4) {
  const { body } = await request("/api/doctors/1/slots", { headers: headers(userId) });
  return body.data.map((slot) => slot.id);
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

/* ── TC-01 · AC-04 + AC-06 + BR-07a — danh sách công khai ── */

test("TC-01 AC-04/AC-06/BR-07a: listing public slots closes an overdue offer and shows the slot again when no one else waits", async () => {
  const nhiEntry = await registerWaitlist(5);
  await freeSlot2();
  assert.ok(!(await publicSlotsOfDoctor1()).includes(2), "precondition: slot 2 is held");

  await backdateAllPendingOffers(); // Nhi never opens the app again

  assert.ok((await publicSlotsOfDoctor1()).includes(2), "slot 2 must be public again (AC-06)");

  const [offer] = await offersOfSlot(2);
  assert.equal(offer.status, "het_han");
  const { rows: entries } = await pool.query("select status from waitlist_entries where id = $1", [
    nhiEntry.id,
  ]);
  assert.equal(entries[0].status, "dang_cho", "AC-04: Nhi stays in the waiting list");
  const { rows: audit } = await pool.query(
    "select actor_user_id from waitlist_audit_log where action = 'offer_expired'",
  );
  assert.equal(audit.length, 1, "BR-08: expiry is audited once");
  assert.equal(audit[0].actor_user_id, null, "BR-08: expired by the system, not a user");
});

/* ── TC-02 · AC-04 + BR-03 — chuyển cho ứng viên kế tiếp ── */

test("TC-02 AC-04/BR-03: GET /slots/available hands the slot of an overdue offer to the next candidate", async () => {
  await registerWaitlist(5); // Nhi — first
  await registerWaitlist(6); // Nam — second
  await freeSlot2();
  await backdateAllPendingOffers();

  const { response, body } = await request("/api/slots/available", { headers: headers(4) });
  assert.equal(response.status, 200);
  assert.ok(!body.data.some((slot) => slot.id === 2), "slot 2 is now held for Nam (BR-07a)");

  const offers = await offersOfSlot(2);
  assert.deepEqual(
    offers.map(({ status, patientId }) => ({ status, patientId })),
    [
      { status: "het_han", patientId: 4 }, // Nhi = patient 4
      { status: "dang_cho", patientId: 5 }, // Nam = patient 5
    ],
  );
});

/* ── TC-03 · AC-06 + BR-07b — đặt lịch khi hết ứng viên ── */

test("TC-03 AC-06/BR-07b: booking a slot whose offer is overdue succeeds when no other candidate waits", async () => {
  await registerWaitlist(5);
  await freeSlot2();
  await backdateAllPendingOffers();

  const { response, body } = await request("/api/appointments", {
    method: "POST",
    headers: headers(4), // Huy, who is not on the waiting list
    body: JSON.stringify({ slotId: 2 }),
  });
  assert.equal(response.status, 201);
  assert.equal(body.data.slotId, 2);
  assert.equal(body.data.status, "booked");
});

/* ── TC-04 · AC-04 + BR-07b — đặt lịch khi còn ứng viên kế tiếp (Q-2) ── */

test("TC-04 AC-04/BR-07b: booking a slot whose offer is overdue is still refused when a next candidate exists", async () => {
  await registerWaitlist(5); // Nhi
  await registerWaitlist(6); // Nam
  await freeSlot2();
  await backdateAllPendingOffers();

  const { response, body } = await request("/api/appointments", {
    method: "POST",
    headers: headers(4), // Huy
    body: JSON.stringify({ slotId: 2 }),
  });
  assert.equal(response.status, 409);
  assert.equal(body.error, "Khung giờ đã được đặt");

  const offers = await offersOfSlot(2);
  assert.equal(offers.at(-1).status, "dang_cho");
  assert.equal(offers.at(-1).patientId, 5, "slot 2 is now held for Nam");
});

/* ── TC-05 · US-15 + BR-07c — staff sửa slot ── */

test("TC-05 US-15/BR-07c: staff can edit a slot once its only offer is overdue", async () => {
  await registerWaitlist(5);
  await freeSlot2();
  await backdateAllPendingOffers();

  const { response, body } = await request("/api/slots/2", {
    method: "PUT",
    headers: headers(2),
    body: JSON.stringify({ status: "booked" }),
  });
  assert.equal(response.status, 200);
  assert.equal(body.data.status, "booked");
});

/* ── TC-06 · BR-05 + BR-07 — đề xuất còn hạn không bị đụng tới ── */

test("TC-06 BR-05/BR-07: an offer that is still within 30 minutes keeps holding its slot at every touch point", async () => {
  await registerWaitlist(5);
  await freeSlot2();

  assert.ok(!(await publicSlotsOfDoctor1()).includes(2));
  const book = await request("/api/appointments", {
    method: "POST",
    headers: headers(4),
    body: JSON.stringify({ slotId: 2 }),
  });
  assert.equal(book.response.status, 409);
  const edit = await request("/api/slots/2", {
    method: "PUT",
    headers: headers(2),
    body: JSON.stringify({ status: "booked" }),
  });
  assert.equal(edit.response.status, 409);
  assert.match(edit.body.error, /danh sách chờ/);

  const [offer] = await offersOfSlot(2);
  assert.equal(offer.status, "dang_cho");
});

/* ── TC-07 · Đồng thời (constitution VIII, rủi ro R2) ── */

// CR-05 — chỉ khẳng định BẤT BIẾN, không khẳng định ai thắng cuộc đua (đặt trực tiếp có thể
// chen vào giữa lúc đóng offer và lúc mời người kế tiếp — rủi ro CR-03, đã ghi nhận).
test("TC-07 concurrency: many simultaneous touches expire an overdue offer exactly once and never double-allocate the slot", async () => {
  await registerWaitlist(5); // Nhi
  await registerWaitlist(6); // Nam
  await freeSlot2();
  await backdateAllPendingOffers();

  const touches = await Promise.all([
    request("/api/slots/available", { headers: headers(4) }),
    request("/api/doctors/1/slots", { headers: headers(4) }),
    request("/api/slots/available", { headers: headers(1) }),
    request("/api/appointments", {
      method: "POST",
      headers: headers(4),
      body: JSON.stringify({ slotId: 2 }),
    }),
    request("/api/slots/2", {
      method: "PUT",
      headers: headers(2),
      body: JSON.stringify({ status: "booked" }),
    }),
  ]);
  touches.slice(0, 3).forEach(({ response }) => assert.equal(response.status, 200));

  const offers = await offersOfSlot(2);
  assert.equal(offers.filter((offer) => offer.status === "het_han").length, 1, "expired once");
  const pending = offers.filter((offer) => offer.status === "dang_cho");
  assert.ok(pending.length <= 1, "index C-1: at most one pending offer per slot");
  pending.forEach((offer) => assert.equal(offer.patientId, 5, "only Nam can be the next holder"));

  const { rows: audit } = await pool.query(
    "select count(*)::int as n from waitlist_audit_log where action = 'offer_expired'",
  );
  assert.equal(audit[0].n, 1, "BR-08: exactly one offer_expired audit");
  const { rows: appointments } = await pool.query(
    "select count(*)::int as n from appointments where slot_id = 2 and status in ('booked','confirmed')",
  );
  assert.ok(
    pending.length + appointments[0].n <= 1,
    "slot 2 is either held for Nam or booked by one person — never both",
  );
});

/* ── TC-08 · Unit thuần (không DB) — bảo vệ hợp đồng lỗi cũ ── */

test("TC-08 unit: expireOverdueOfferForSlot ignores a missing or invalid slotId (no DB access, no throw)", async () => {
  assert.equal(await waitlistService.expireOverdueOfferForSlot(undefined), 0);
  assert.equal(await waitlistService.expireOverdueOfferForSlot("abc"), 0);
  assert.equal(await waitlistService.expireOverdueOfferForSlot(""), 0);
});

/* ── TC-09 · Constitution I — hợp đồng lỗi cũ của endpoint bị sửa (CR-06) ── */

test("TC-09 contract: modified endpoints keep their old error responses for missing or invalid slot ids", async () => {
  const missing = await request("/api/appointments", {
    method: "POST",
    headers: headers(4),
    body: "{}",
  });
  assert.equal(missing.response.status, 400);
  assert.equal(missing.body.error, "Thiếu slotId");

  const invalid = await request("/api/slots/abc", {
    method: "PUT",
    headers: headers(2),
    body: JSON.stringify({ status: "booked" }),
  });
  assert.equal(invalid.response.status, 404);
  assert.equal(invalid.body.error, "Không tìm thấy khung giờ");
});

/* ── TC-10 · CR-01 — lỗi khi đóng offer không làm hỏng request chính ── */

test("TC-10 reliability: a failure while expiring an offer does not break the public slot listing", async (t) => {
  await registerWaitlist(5);
  await freeSlot2();
  await backdateAllPendingOffers();

  const waitlistRepository = require("../src/repositories/waitlistRepository");
  t.mock.method(waitlistRepository, "peekOffer", async () => {
    throw new Error("simulated deadlock");
  });
  t.mock.method(console, "error", () => {});

  const { response, body } = await request("/api/slots/available", { headers: headers(4) });
  assert.equal(response.status, 200);
  assert.ok(Array.isArray(body.data));
  assert.ok(!body.data.some((slot) => slot.id === 2), "offer could not be closed, slot stays held");
  assert.equal(console.error.mock.callCount(), 1, "the failure is logged, not swallowed silently");

  const [offer] = await offersOfSlot(2);
  assert.equal(offer.status, "dang_cho", "rolled back; retried on the next touch");
});
