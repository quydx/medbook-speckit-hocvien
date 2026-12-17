# Coding Log — T6 · Bệnh nhân chấp nhận đề xuất

> **Bước WB-3:** Activity 1 · Bước 2 — AI-Assisted Coding
> **Ngày:** 2026-12-02 · **AI:** Claude Code (Opus) · **Input:** [development-context.md](development-context.md), mã nguồn hiện có, coding standards (`context/boi-canh-chung/10-nguyen-tac-va-rang-buoc.md`)
> **Lưu ý trung thực:** code **chưa được chạy** (máy sinh code không có Node/PostgreSQL). Mọi kết luận "đúng" dưới đây là từ đọc code, chưa có bằng chứng chạy.

## 1. Tóm tắt trước khi sinh code (AI trình bày cho Developer)

| Hạng mục | Nội dung |
| --- | --- |
| Thành phần **tái sử dụng** | `slotRepository.findForUpdate / updateStatus`, `appointmentRepository.create / findDetailedById`, `demoAuth`, `requireRole`, `validate.required / toInt`, `errors.httpError`, mẫu giao dịch của `bookAppointment` |
| Thành phần **mới** | `offerService.acceptOffer`, route `POST /api/offers/:id/accept`, `offerRepository.findById / findForUpdate / markAccepted / invalidateOtherPendingByEntry`, `waitlistRepository.markScheduled`, `waitlistRules.responseBlocker / isValidAppointmentType`, `errors.mapDatabaseError`, nút *Chấp nhận* ở `patient.js` |
| Business Rules sẽ hiện thực | BR-09, BR-10, BR-14(a), BR-15, BR-17 theo Q-17(b), SR-04 |
| Giả định cần Human xác nhận | A1–A7 trong development-context.md §9 (Option C, Q-17b, Q-09, Q-27, Q-28, AC-07.12, câu chữ lỗi) |

## 2. Coding task đã thực hiện

**T6 — Bệnh nhân chấp nhận đề xuất (US-07).** Vì T6 cần dữ liệu và đề xuất có thật để chạy, AI đã sinh code **cho cả T1–T9 trong cùng một lượt** (xem [task-plan.md](task-plan.md) §2). Log này mô tả chi tiết T6; các task nền được liệt kê ở mục 3.2.

## 3. File và thành phần đã thay đổi

### 3.1 Thuộc T6

| File | Thay đổi | Vị trí |
| --- | --- | --- |
| `src/services/offerService.js` | **Mới.** `acceptOffer`: kiểm `type` → 404 → giao dịch khóa slot → khóa đề xuất → chủ sở hữu → hạn và trạng thái → slot còn trống → mục chờ `scheduled` → slot `booked` → tạo lịch → đề xuất `accepted` → vô hiệu đề xuất khác của mục chờ và ghi sự kiện | `offerService.js:46-98` |
| `src/routes/waitlist.routes.js` | **Mới.** `POST /api/offers/:id/accept` — `demoAuth`, `requireRole("patient")`, chỉ lấy `req.body.type`, trả **201** | `waitlist.routes.js:70-81` |
| `src/repositories/offerRepository.js` | **Mới.** `findById`, `findForUpdate` (`for update of o`, kèm `isExpired` theo giờ CSDL), `markAccepted` (có điều kiện `status = 'pending'`), `invalidateOtherPendingByEntry` | `offerRepository.js:59-142` |
| `src/repositories/waitlistRepository.js` | **Mới.** `markScheduled` (có điều kiện `status = 'waiting'`) | `waitlistRepository.js:121-127` |
| `src/rules/waitlistRules.js` | **Mới.** `responseBlocker` (BR-10), `isValidAppointmentType` (Q-09) | `waitlistRules.js:16, 59` |
| `src/errors.js` | **Mở rộng.** `mapDatabaseError`: `23505 → 409`, `40P01 → 409`, lỗi khác → 500 *"Lỗi máy chủ"* (không lộ SQL) | `errors.js:11-31` |
| `public/js/views/patient.js` | **Mới.** `acceptOffer(id)` gửi `{ type }` theo ô chọn trên thẻ; toast, tải lại | `patient.js:205-213` |

### 3.2 Task nền sinh cùng lượt (không thuộc T6)

T1 `migrate.js` (3 bảng, 2 chỉ mục duy nhất), `seed.js` (reset bảng mới) · T2 `slotEventRepository.js`, mở rộng `slotRepository`, `appointmentRepository` · T3 phần còn lại của `waitlistRules.js` · T4 `offerEngine.js`, `offerWorker.js`, `config.js`, `server.js` · T5 `appointmentService.cancelAppointment`, `slotService.updateSlot` · T7 `declineOffer`, `GET /api/my-offers`, thẻ đề xuất · T8 `waitlistService.js`, 4 endpoint staff, form và danh sách chờ · T9 `tests/waitlist.test.js`, `tests/waitlistRules.test.js`.

Tổng: **16 file sửa, 13 file mới.**

## 4. Business Rules đã hiện thực trong T6

| BR | Hiện thực | Kiểm ở |
| --- | --- | --- |
| BR-09 | Lịch `booked` + slot `booked` + đề xuất `accepted` + mục chờ `scheduled`, **cùng một giao dịch** | `acceptOffer` |
| BR-10 (a) thuộc người gửi | `assertOwner` → 403 | `offerService.js:16` |
| BR-10 (b) đang chờ / (c) chưa hết hạn | `responseBlocker` → 409, hạn so bằng `expires_at <= now()` của CSDL, **không phụ thuộc worker** | `waitlistRules.js:59` |
| BR-10 (d) slot còn trống | `slot.status !== "available"` → 409 *"Khung giờ đã được đặt"* | `acceptOffer` |
| BR-14(a) | Kiểm sở hữu ở service, không dựa vào header | `assertOwner` |
| BR-15 | Không sửa endpoint cũ | — |
| BR-17 / Q-17(b) | Không giữ chỗ; slot mất ⇒ từ chối | `acceptOffer` |
| HT-BR-07 | Lỗi trùng chỉ mục `one_active_appointment_per_slot` ⇒ 409 | `mapDatabaseError` |
| SR-04 / Q-28 | Vô hiệu đề xuất khác của cùng mục chờ, ghi `offer_closed` để mời người khác | `invalidateOtherPendingByEntry` |

## 5. Quyết định và chỉnh sửa trong lúc sinh code

Cột **"Loại"** ghi rõ điểm đó là *sửa code đã sinh* hay *quyết định trước khi viết*. Không có điểm nào được dựng thêm cho đẹp log.

| # | Tình huống | Vấn đề | Kết quả | Loại |
| --- | --- | --- | --- | --- |
| 1 | Hạn đề xuất ban đầu viết `make_interval(mins => $3)` | Chỉ nhận số nguyên phút, cấu hình thập phân sẽ lỗi | Đổi thành `now() + ($3::float8 * interval '1 minute')` | **Sửa code đã sinh** |
| 2 | Có thể dùng `bookAppointment` để tạo lịch khi chấp nhận | Service gọi service (nguyên tắc III); hàm cũ đổi âm thầm `type` lạ (HT-GAP-09) | Dùng lại **repository** và mẫu giao dịch, tự kiểm `type` | Quyết định trước khi viết |
| 3 | Luật lọc ứng viên có thể viết thẳng trong SQL | Repository không được chứa luật (nguyên tắc III) | Repository trả **cờ dữ kiện**, luật nằm ở `src/rules/waitlistRules.js` | Quyết định trước khi viết |
| 4 | Thông báo khi slot đã mất | AC bản đầu dùng câu mới *"Khung giờ không còn trống"*, trùng nghĩa với HT-BR-05 | Code dùng lại *"Khung giờ đã được đặt"*; AC đã sửa theo | Sửa tài liệu (AC) |
| 5 | Thêm file test thứ hai | `npm test` chạy các file song song, cả hai cùng reset một CSDL | `node --test --test-concurrency=1` | Quyết định trước khi viết |
| 6 | Chuẩn bị chạy lint | Repo Buổi 3 **thiếu `.eslintrc.json`** ⇒ `npm run lint` sẽ lỗi | Chép cấu hình ESLint và `.gitignore` từ repo gốc | Môi trường |

Phần **Developer review** (kiểm logic, yêu cầu, thiết kế) do nhóm làm ở mục 8 và ở bước Code Review.

## 6. Các giả định

A1 Option C · A2 Q-17(b) · A3 `type` bắt buộc, lịch `booked` · A4 lần chấp nhận thứ hai ⇒ 409 · A5 vô hiệu đề xuất khác của mục chờ · A7 câu chữ lỗi mới. Chi tiết: development-context.md §9.

## 7. Nội dung còn lại cần thực hiện

| # | Việc | Lý do |
| --- | --- | --- |
| 1 | **Chạy `npm test && npm run lint`** trên máy có Node ≥ 20.10 và PostgreSQL | Chưa có bằng chứng chạy — Quality Gate chấp nhận ngoại lệ, **QA chạy đầu tiên** khi nhận bàn giao |
| 2 | ~~AC-07.12: kiểm lịch trùng giờ khi chấp nhận~~ | ✅ Đã làm ở CR-01 (mục 9) |
| 3 | ~~Chốt A1–A7~~ | ✅ Nhóm đã chốt (development-context §9) |
| 4 | Thử tay trên giao diện | Chưa mở trình duyệt |
| 5 | TECH DEBT: CR-02 (thứ tự khóa), CR-08 (`limit` ghép chuỗi) | Để sau, đã ghi ở review-report và handoff |

## 8. Developer decisions

| Nội dung | Quyết định |
| --- | --- |
| Chấp nhận code T6? | ☑ **Có**, sau khi áp 4 fix từ Code Review (mục 9) |
| Thay đổi yêu cầu AI làm lại | (1) Kiểm lịch trùng giờ khi chấp nhận — CR-01 · (2) Kiểm kết quả `markAccepted` — CR-04 · (3) Đổi tên test AC-07.9 và thêm test tranh chấp thật với worker — CR-06 · (4) Tải lại đề xuất ngay sau 409 — CR-07 · (5) Bổ sung kiểm AC-07.2 trong test AC-07.1 |
| Không yêu cầu sửa | CR-02, CR-08 (TECH DEBT) · CR-03, CR-05 (từ chối — xem review-report) |
| Người xác nhận · ngày | Nhóm [tên Developer] · 2026-12-02 |

## 9. Fixes from review

Chỉ sửa các issue nhóm đã **Accept** trong review-report.md.

| Issue | Thay đổi | Vị trí | Test chứng minh |
| --- | --- | --- | --- |
| CR-01 · Major | Kiểm lịch hoạt động trùng giờ ngay trong giao dịch chấp nhận ⇒ 409 *"Bạn đã có lịch hẹn trùng giờ"*; luồng đặt trực tiếp cũ không đổi | `offerService.js:60-65` · `appointmentRepository.hasOverlappingActive` (`appointmentRepository.js:74`) | *AC-07.12 / CR-01* (`waitlist.test.js:465`) |
| CR-04 · Minor | `markAccepted` không đổi được dòng nào ⇒ 409 và rollback | `offerService.js:76-78` | Bảo vệ gián tiếp bởi *AC-07.10* (bấm hai lần) |
| CR-06 · Minor | Đổi tên test AC-07.9 cho đúng bản chất; thêm test chạy worker **song song** với chấp nhận | `waitlist.test.js:410-412`, `:478` | *CR-06* |
| CR-07 · Minor | Phản hồi đề xuất thất bại ⇒ tải lại danh sách đề xuất ngay | `public/js/views/patient.js:206-228` | Thử tay (dự án không có test UI) |
| — | Test AC-07.1 kiểm thêm AC-07.2: staff xác nhận được lịch sinh từ đề xuất | `waitlist.test.js` (test *AC-07.1*) | Chính nó |

**Kết quả chạy lại test sau khi sửa:** chưa chạy (unit-test-report §6).
