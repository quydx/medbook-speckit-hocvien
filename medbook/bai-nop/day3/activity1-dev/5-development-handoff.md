# Development Handoff — Activity 1, Bước 5 (bàn giao cho QA)

## Đã làm

Toàn bộ Development Package cho tính năng **Dynamic Appointment Rescheduling & Waiting List Management**, theo đúng `spec/waitlist-feature.md`:
- Migration + seed cho 4 bảng mới (`waitlist_entries`, `waitlist_offers`, `waitlist_slot_events`, `waitlist_audit_log`).
- Offer Engine đầy đủ (xếp hạng BR-03, outbox Option C, lazy-expiry BR-05, OQ-ARCH-01) tại `src/services/waitlistService.js` + `src/repositories/waitlistRepository.js`.
- Extend `appointmentService`, `slotService`, `slotRepository`, `appointmentRepository` đúng theo Structural View đã chốt ở Day 2, giữ domain waitlist tách biệt (Architecture Decision Option C).
- 8 endpoint REST mới tại `src/routes/waitlist.routes.js`, mount ở `server.js`.
- UI tối thiểu cho cả Patient (ghi danh, xem đề xuất + đếm ngược, accept/reject/rút) và Staff (thêm/đổi mức ưu tiên/xóa/xem hàng chờ) — `public/js/views/waitlist.js` + extend `index.html`/`main.js`/`state.js`.
- 19 test tích hợp tại `tests/waitlist.test.js`, bao phủ AC-01→AC-08 + ranking + concurrency + OQ-ARCH-01.
- 1 lỗi validation tìm thấy và sửa ngay trong review (`doctorId` không khớp `specializationId`) — xem `4-review-report.md` Finding #1.
- **Đã chạy thật và xác nhận:** `npm test` xanh 33/33 (14 test hệ thống cũ không hồi quy + 19 test mới), `npm run lint` sạch — xem `5-quality-gate.md`.

## Cách chạy

```bash
cd medbook
npm ci
export DATABASE_URL=postgres://...   # DB PostgreSQL dùng cho bài tập
npm run db:migrate
npm run db:seed      # nếu script riêng; hoặc migrate đã seed sẵn — xem package.json
npm test             # chạy toàn bộ test, gồm tests/api.test.js (14 test cũ) + tests/waitlist.test.js (19 test mới)
npm run lint
npm start             # chạy app, mở http://localhost:<PORT> (xem server.js / .env)
```

## ✅ Đã xác nhận trên máy thật

AI viết toàn bộ code/test/docs trong một môi trường không có Node.js/npm/Docker/PostgreSQL, nên không tự chạy được gì trong lúc viết (2 vòng tự-review bằng đọc code — `2-coding-log.md` lúc viết, `4-review-report.md` sau khi "xong" — và trace tay từng test case qua dữ liệu seed thật). Sau đó đã chạy thật trên máy có Node.js + PostgreSQL và xác nhận:
- `npm test` → **33/33 pass** (14 test hệ thống cũ không hồi quy + 19 test mới của tính năng này).
- `npm run lint` → **sạch**, không lỗi/cảnh báo.
- Thử tay luồng AC-01 trên giao diện (hủy lịch → offer xuất hiện ở tài khoản khác → accept → lịch mới hiện ở "Lịch của tôi") → **chưa ghi nhận**, khuyến nghị làm trước khi demo trực tiếp (luồng này đã được test `AC-01` kiểm chứng qua API).

Chi tiết đầy đủ ở `5-quality-gate.md`.

## Known limitations (TECH DEBT — không chặn release, nhưng cần biết)

| # | Hạn chế | Tham chiếu |
|---|---|---|
| 1 | `GET /waitlist/my-status` có thể trả nhiều dòng cho cùng 1 entry khi entry đó giữ ≥ 2 offer `dang_cho` đồng thời (hiếm) | `4-review-report.md` Finding #3, `spec/waitlist-feature.md` OQ-05 |
| 2 | Staff ghi danh hộ chỉ chọn từ danh sách tài khoản demo có sẵn, chưa có tra cứu bệnh nhân thật theo tên/SĐT | `4-review-report.md` Finding #4, OQ-02 |
| 3 | Accept một offer luôn tạo appointment `in_person`, Patient không chọn được hình thức khám | `4-review-report.md` Finding #5, OQ-01 |
| 4 | Không giới hạn số mục một bệnh nhân được ghi danh đồng thời | `spec/waitlist-feature.md` OQ-03 |
| 5 | Không có thông báo đẩy/email khi có offer mới — Patient phải tự mở lại app | `spec/waitlist-feature.md` OQ-04 |

## Quyết định cần Human xác nhận lại trước khi dùng thật

**OQ-ARCH-01** — khi 1 offer của một entry được accept, hệ thống tự hủy mọi offer `dang_cho` khác của **cùng entry đó** (không phải cùng patient, mà cùng 1 dòng `waitlist_entries`). Đây là quyết định do AI tự đưa ra vì không có Human đóng vai Product Owner/Tech Lead duyệt lại trong phiên này (ô "Human checkpoint" của `04-architecture-blueprint.md` còn để trống đúng mục này). Lý do đầy đủ ở `spec/waitlist-feature.md` mục 8. **Cần một người thật xác nhận lại quyết định này trước khi coi là chính thức**, dù test `OQ-ARCH-01` trong `waitlist.test.js` xác nhận nó hoạt động đúng như mô tả.

## File đã thêm/sửa (đầy đủ)

**Mới:** `src/repositories/waitlistRepository.js`, `src/services/waitlistService.js`, `src/routes/waitlist.routes.js`, `public/js/views/waitlist.js`, `tests/waitlist.test.js`, `spec/waitlist-feature.md`, toàn bộ `bai-nop/day3/**`.

**Sửa:** `src/db/migrate.js`, `src/db/seed.js`, `src/repositories/appointmentRepository.js`, `src/repositories/slotRepository.js`, `src/services/appointmentService.js`, `src/services/slotService.js`, `src/routes/appointments.routes.js`, `src/routes/doctors.routes.js`, `server.js`, `public/index.html`, `public/js/main.js`, `public/js/state.js`.
