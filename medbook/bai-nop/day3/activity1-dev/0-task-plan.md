# Task Plan — Activity 1, Bước 0 (Task Planning và Decomposition)

> **Input:** `spec/waitlist-feature.md` (Specification Package, mục 4–6). **Vai trò:** AI đóng Tech Lead, chia nhỏ việc còn lại thành task có thứ tự, có thể giao/duyệt từng phần.

## Nguyên tắc chia task

Theo đúng thứ tự phụ thuộc dữ liệu → service → route → UI → test, để mỗi task sau có thể build/đọc được trên nền task trước; không task nào chỉnh file mà task trước nó chưa tạo xong.

## Danh sách task

| # | Task | File chính | Phụ thuộc | Trạng thái |
|---|---|---|---|:---:|
| T1 | Thêm 4 bảng + 1 unique index vào migration | `src/db/migrate.js` | — | ✅ |
| T2 | Thêm 4 bảng mới vào danh sách truncate khi reset | `src/db/seed.js` | T1 | ✅ |
| T3 | Thêm `countActiveBySlotForUpdate` (vá HT-GAP-10) | `src/repositories/appointmentRepository.js` | T1 | ✅ |
| T4 | Loại slot giữ riêng khỏi `listAvailable`/`listAvailableByDoctor`; thêm `updateSlotWithClient`, `findCoreById` | `src/repositories/slotRepository.js` | T1 | ✅ |
| T5 | `waitlistRepository.js` — toàn bộ SQL tham số hóa cho 4 bảng mới (entries, offers, outbox, audit) | `src/repositories/waitlistRepository.js` | T1 | ✅ |
| T6 | `waitlistService.js` — ghi danh/rút/đổi mức ưu tiên/xem trạng thái (US-01,02,03,04,09,10,11,13,14) | `src/services/waitlistService.js` | T5 | ✅ |
| T7 | `waitlistService.js` — Offer Engine: `processSlotFreedEvents` + `offerNextCandidate` (BR-01, BR-03, outbox) | `src/services/waitlistService.js` | T5, T4 | ✅ |
| T8 | `waitlistService.js` — lazy-expiry (`expireIfNeeded`, BR-05) + accept/reject (US-05, US-06, AC-07, OQ-ARCH-01) | `src/services/waitlistService.js` | T7 | ✅ |
| T9 | Extend `appointmentService.bookAppointment`/`cancelAppointment` (BR-07b, outbox event trong giao dịch hủy) | `src/services/appointmentService.js` | T5 | ✅ |
| T10 | Viết lại `slotService.updateSlot` thành transactional (vá HT-GAP-10) + chặn slot giữ riêng + outbox event (BR-07c) | `src/services/slotService.js` | T3, T5 | ✅ |
| T11 | `waitlist.routes.js` — 8 endpoint mới | `src/routes/waitlist.routes.js` | T6, T7, T8 | ✅ |
| T12 | Gọi `processSlotFreedEvents()` sau khi route hủy lịch / sửa slot commit xong (giữ `appointmentService`/`slotService` tách biệt domain waitlist — Architecture Decision Option C) | `src/routes/appointments.routes.js`, `src/routes/doctors.routes.js` | T11 | ✅ |
| T13 | Mount router mới | `server.js` | T11 | ✅ |
| T14 | UI Patient: ghi danh, xem đề xuất + đếm ngược, accept/reject/rút | `public/js/views/waitlist.js`, `index.html`, `main.js`, `state.js` | T11 | ✅ |
| T15 | UI Staff: thêm bệnh nhân, đổi mức ưu tiên, xóa, xem hàng chờ | `public/js/views/waitlist.js`, `index.html`, `main.js` | T11 | ✅ |
| T16 | Test tích hợp theo AC-01→AC-08 + ranking + đồng thời + OQ-ARCH-01 | `tests/waitlist.test.js` | T11 | ✅ (33/33 pass — xem `5-quality-gate.md`) |
| T17 | Tài liệu Development + QA Package (Activity 1 bước 4–6, Activity 2) | `bai-nop/day3/**` | T1–T16 | 🔄 đang làm |

## Phê duyệt giữa chừng dự kiến (Human checkpoint)

Trong một phiên làm việc có người thật, T1–T5 (nền dữ liệu) sẽ được duyệt trước khi sang T6–T10 (nghiệp vụ), và T11–T13 (route) duyệt trước khi sang T14–T15 (UI) — tránh sửa lại nhiều lớp nếu nền sai. Phiên này không có người thật duyệt giữa chừng; toàn bộ T1–T16 được viết liên tục theo đúng `spec/waitlist-feature.md`, tự rà soát lại bằng cách đọc lại từng file đã sửa trước khi sang task kế tiếp (ghi lại ở `2-coding-log.md`).

## Rủi ro đã lường trước khi chia task

- **T7/T9/T10 dễ phá nguyên tắc "giữ `appointmentService`/`slotService` tách biệt domain waitlist"** (Architecture Decision Option C) nếu implement cẩu thả — xử lý bằng cách T9/T10 CHỈ được phép gọi `waitlistRepository` (ghi outbox), không bao giờ gọi `waitlistService`; lệnh gọi `processSlotFreedEvents()` chuyển hẳn sang T12 (route). Xem phát hiện & tự sửa ở `2-coding-log.md` mục "Lỗi tự phát hiện #1".
- **T6/T8 dễ deadlock nếu thứ tự khóa dòng không nhất quán** giữa các hàm cùng chạm `waitlist_entries`+`waitlist_offers` — xử lý bằng quy ước cố định "khóa entry trước, offer sau" áp dụng cho mọi hàm. Xem `2-coding-log.md` mục "Lỗi tự phát hiện #2".
