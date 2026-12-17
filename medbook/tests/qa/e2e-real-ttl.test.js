// QA — Activity 2 (WB-3) · E2E hộp đen (mức API) cho T7b, hết hạn THẬT (không chỉnh DB).
// Chuẩn bị:  node src/db/seed.js --reset
//            WAITLIST_OFFER_TTL_MINUTES=1 PORT=4310 node server.js
// Chạy:      E2E_BASE_URL=http://localhost:4310 node --test tests/qa/e2e-real-ttl.test.js
// Kịch bản A (AC-04 → AC-06): Nhi chờ Tim mạch, An hủy slot 2, Nhi không phản hồi → slot công khai.
// Kịch bản B (AC-04): Nam rồi Linh chờ Da liễu, Huy hủy slot 4, Nam không phản hồi → slot giữ cho Linh.
const test = require("node:test");
const assert = require("node:assert/strict");

const BASE = process.env.E2E_BASE_URL || "http://localhost:4310";
const TTL_MS = 60 * 1000;
const users = {};

async function call(method, path, userId, body) {
  const headers = { "Content-Type": "application/json" };
  if (userId) headers["X-Demo-User-Id"] = String(userId);
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: await response.json() };
}

async function login(key, email) {
  const result = await call("POST", "/api/demo-login", undefined, { email, password: "demo123" });
  assert.equal(result.status, 200, `login ${email}`);
  users[key] = result.body.data.user.id;
}

const offerExpired = (audit) => audit.body.data.filter((row) => row.action === "offer_expired");

test("E2E-01 real 1-minute TTL: overdue offers are released at the next touch (A: public again, B: next candidate)", async (t) => {
  // ── Bước 1: đăng nhập demo như UI ──
  await login("an", "an@medbook.local");
  await login("mai", "mai.staff@medbook.local");
  await login("linh", "linh@medbook.local");
  await login("huy", "huy@medbook.local");
  await login("nhi", "nhi@medbook.local");
  await login("nam", "nam@medbook.local");

  // ── Bước 2: ghi danh hàng chờ ──
  assert.equal((await call("POST", "/api/waitlist/entries", users.nhi, { specializationId: 1 })).status, 201);
  assert.equal((await call("POST", "/api/waitlist/entries", users.nam, { specializationId: 2 })).status, 201);
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal((await call("POST", "/api/waitlist/entries", users.linh, { specializationId: 2 })).status, 201);

  // ── Bước 3: giải phóng slot → Offer Engine mời người đứng đầu ──
  const huyBooking = await call("POST", "/api/appointments", users.huy, { slotId: 4 });
  assert.equal(huyBooking.status, 201);
  assert.equal((await call("POST", `/api/appointments/${huyBooking.body.data.id}/cancel`, users.huy, {})).status, 200);
  assert.equal((await call("POST", "/api/appointments/1/cancel", users.an, {})).status, 200);
  const offeredAt = Date.now();

  // ── Bước 4: trong hạn — BR-07 vẫn giữ slot ──
  const nhiOffer = (await call("GET", "/api/waitlist/my-status", users.nhi)).body.data[0];
  assert.equal(nhiOffer.offerStatus, "dang_cho");
  const secondsLeft = (new Date(nhiOffer.offerExpiresAt).getTime() - Date.now()) / 1000;
  assert.ok(secondsLeft > 45 && secondsLeft <= 61, `TTL config honoured (${secondsLeft.toFixed(1)}s left)`);
  const namOfferId = (await call("GET", "/api/waitlist/my-status", users.nam)).body.data[0].offerId;
  assert.ok(namOfferId);

  let list = await call("GET", "/api/doctors/1/slots", users.huy);
  assert.ok(!list.body.data.some((slot) => slot.id === 2), "within TTL: slot 2 hidden");
  assert.equal((await call("POST", "/api/appointments", users.huy, { slotId: 2 })).status, 409);
  assert.equal((await call("PUT", "/api/slots/2", users.mai, { status: "booked" })).status, 409);

  // ── Bước 5: để thời gian trôi THẬT, không ai trong hai người được mời mở app ──
  const waitMs = Math.max(0, offeredAt + TTL_MS + 5000 - Date.now());
  t.diagnostic(`waiting ${(waitMs / 1000).toFixed(0)}s for real expiry`);
  await new Promise((resolve) => setTimeout(resolve, waitMs));

  // ── Bước 6 (B): Huy đặt thẳng slot 4 → chạm đúng slot đó → Nam hết hạn, Linh được mời ──
  const bookB = await call("POST", "/api/appointments", users.huy, { slotId: 4 });
  assert.equal(bookB.status, 409);
  assert.equal(bookB.body.error, "Khung giờ đã được đặt");
  const linhStatus = (await call("GET", "/api/waitlist/my-status", users.linh)).body.data[0];
  assert.equal(linhStatus.offerStatus, "dang_cho");
  assert.equal(linhStatus.slotId, 4);
  let audit = await call("GET", "/api/waitlist/audit-log", users.mai); // không phải điểm chạm
  assert.equal(offerExpired(audit).length, 1, "slot-specific touch expires only the offer of slot 4");

  // ── Bước 7 (A): Huy xem danh sách → Nhi hết hạn → không còn ai → slot 2 công khai, đặt được ──
  list = await call("GET", "/api/doctors/1/slots", users.huy);
  assert.ok(list.body.data.some((slot) => slot.id === 2), "after real expiry: slot 2 public again");
  const bookA = await call("POST", "/api/appointments", users.huy, { slotId: 2 });
  assert.equal(bookA.status, 201);
  audit = await call("GET", "/api/waitlist/audit-log", users.mai);
  assert.equal(offerExpired(audit).length, 2);
  offerExpired(audit).forEach((row) => assert.equal(row.actorUserId, null));

  // ── Bước 8: người được mời quay lại muộn ──
  const nhiAfter = await call("GET", "/api/waitlist/my-status", users.nhi);
  assert.equal(nhiAfter.body.data[0].status, "dang_cho");
  assert.equal(nhiAfter.body.data[0].offerId, null);
  assert.ok(!JSON.stringify(nhiAfter.body).includes("priority"));
  const lateNhi = await call("POST", `/api/waitlist/offers/${nhiOffer.offerId}/accept`, users.nhi, {});
  assert.equal(lateNhi.status, 409);
  assert.equal(lateNhi.body.error, "Đề xuất đã hết hạn");
  const lateNam = await call("POST", `/api/waitlist/offers/${namOfferId}/accept`, users.nam, {});
  assert.equal(lateNam.status, 409);
  assert.equal(lateNam.body.error, "Đề xuất đã hết hạn");

  // ── Bước 9: Linh chấp nhận trong hạn → lịch thật; staff thấy cả hai lịch ──
  const accept = await call("POST", `/api/waitlist/offers/${linhStatus.offerId}/accept`, users.linh, {});
  assert.equal(accept.status, 200);
  assert.equal(accept.body.data.slotId, 4);
  const today = list.body.data.find((slot) => slot.id === 2).date;
  const staffView = await call("GET", `/api/appointments?date=${today}`, users.mai);
  const active = staffView.body.data.filter((a) => a.status === "booked").map((a) => a.slotId).sort();
  assert.deepEqual(active, [2, 4]);
});
