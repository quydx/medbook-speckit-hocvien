// QA stress K1: tăng số request đồng thời (vượt pool 10) để nới rộng khe đua.
// Chạy: node tests/qa/k1-race-stress.js [concurrency=12] [rounds=150]
// In ra số vòng mà lượt đặt trực tiếp lấy mất slot của ứng viên kế tiếp (DEF-01) và số vòng phá bất biến.
const CONC = Number(process.argv[2] || 12), ROUNDS = Number(process.argv[3] || 150);
const { app, migrateAndSeed, pool } = require("../../server");
(async () => {
  const server = app.listen(0); await new Promise(r => server.once("listening", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const h = (u) => ({ "Content-Type": "application/json", "X-Demo-User-Id": String(u) });
  const call = async (m, p, u, b) => { const r = await fetch(base + p, { method: m, headers: h(u), body: b && JSON.stringify(b) }); return { s: r.status, b: await r.json() }; };
  let stolen = 0, broken = 0, s500 = 0;
  for (let i = 0; i < ROUNDS; i++) {
    await migrateAndSeed({ reset: true });
    await call("POST", "/api/waitlist/entries", 5, { specializationId: 1 }); await new Promise(r => setTimeout(r, 5));
    await call("POST", "/api/waitlist/entries", 6, { specializationId: 1 });
    await call("POST", "/api/appointments/1/cancel", 1, {});
    await pool.query("update waitlist_offers set expires_at = now() - interval '1 minute' where status='dang_cho'");
    const reqs = [];
    for (let k = 0; k < CONC; k++) reqs.push(k % 3 === 0 ? call("GET", "/api/slots/available", 3) : call("POST", "/api/appointments", [1, 3, 4][k % 3], { slotId: 2 }));
    const res = await Promise.all(reqs);
    s500 += res.filter(r => r.s >= 500).length;
    const wins = res.filter(r => r.s === 201).length;
    const pend = (await pool.query("select count(*)::int n from waitlist_offers where slot_id=2 and status='dang_cho'")).rows[0].n;
    const appts = (await pool.query("select count(*)::int n from appointments where slot_id=2 and status in ('booked','confirmed')")).rows[0].n;
    if (wins >= 1) stolen++;
    if (wins > 1 || pend + appts > 1) broken++;
  }
  console.log(JSON.stringify({ concurrency: CONC, rounds: ROUNDS, bookingTookSlotFromNam: stolen, invariantBroken: broken, http5xx: s500 }));
  server.close(); await pool.end();
})();
