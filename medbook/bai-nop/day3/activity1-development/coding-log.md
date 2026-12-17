# Coding Log — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 1 · **Bước 2 — AI-Assisted Coding**
> **Ngày:** 2026-12-08 · **Vai AI:** Senior Full-Stack Software Engineer
> **Input:** development-context.md (đã duyệt) · mã nguồn hiện tại · Coding Standards (constitution I–VIII, ADR-006, `.eslintrc.json`)

## 0. Prompt đã dùng

> Bạn là một Senior Full-Stack Software Engineer đang hiện thực hóa một coding task của chức năng Dynamic Appointment Rescheduling & Waiting List Management trên hệ thống MedBook. Dựa trên Development Context, Existing Source Code và Coding Standards, hãy hiện thực coding task đã lựa chọn (T7b). Trước khi sinh mã nguồn, hãy tóm tắt ngắn gọn: thành phần sẽ thay đổi hoặc tái sử dụng · Business Rules sẽ hiện thực · giả định hoặc thông tin cần Human xác nhận. Sau đó: sinh mã nguồn, tóm tắt thay đổi, liệt kê những nội dung chưa hiện thực. Không mở rộng phạm vi ngoài Development Context.

## 1. Tóm tắt trước khi code (AI trình bày, Human duyệt)

| Mục | Nội dung |
| --- | --- |
| **Tái sử dụng** | `waitlistService.expireIfNeeded` (giao dịch, khóa entry → offer, audit, outbox) · `processSlotFreedEvents` (chọn người kế tiếp, BR-03) · `validate.toInt` · mẫu truy vấn của `findExpiredPendingOfferIdsByPatient` · mẫu "route gọi thêm `waitlistService` ngoài giao dịch" ở spec §5 |
| **Thay đổi** | 1 hàm repository mới · 2 hàm service mới (cùng 1 helper nội bộ) · 4 route thêm 1 dòng gọi lazy-check |
| **Không đổi** | Schema, response shape, mã lỗi, `appointmentService`, `slotService`, câu kiểm tra BR-07, `NOT_HELD_FOR_WAITLIST_OFFER`, UI |
| **BR sẽ hiện thực** | BR-05 (lazy-check thêm 3 điểm chạm) · BR-07 a/b/c (chỉ chặn đề xuất còn hạn) · AC-04, AC-06 |
| **Cần Human xác nhận** | (1) Lazy-check trên `GET` công khai sẽ **ghi** DB — đồng ý? (2) Phương án đặt lời gọi ở **route** thay vì trong `appointmentService` / `slotService`, vì constitution III cấm service gọi service |
| **Human trả lời** | (1) Đồng ý, cùng tiền lệ `GET /waitlist/my-status`. (2) Đồng ý đặt ở route |

## 2. Coding task đã thực hiện

**T7b — Lazy-expiry tại các điểm chạm slot** (US-08 · AC-04, AC-06 · BR-05, BR-07). Chọn ở task-plan §5.

## 3. Các file và thành phần đã thay đổi

| File | Loại | Thay đổi | Vị trí |
| --- | :---: | --- | --- |
| `src/repositories/waitlistRepository.js` | Extend | **Mới** `findExpiredPendingOfferIds({ slotId })`: SQL tham số hóa, `status = 'dang_cho' and expires_at < now()`, lọc tùy chọn theo `slot_id` | `:126-141`, export `:319` |
| `src/services/waitlistService.js` | Extend | **Mới** helper `expireOfferIds(ids)` gọi tuần tự `expireIfNeeded` · **mới** `expireOverdueOffers()` (toàn cục) · **mới** `expireOverdueOfferForSlot(slotId)` (một slot; `slotId` không hợp lệ thì không làm gì) | `:221-256`, export |
| `src/routes/doctors.routes.js` | Extend | `GET /doctors/:id/slots`, `GET /slots/available` gọi `expireOverdueOffers()` trước khi liệt kê · `PUT /slots/:id` gọi `expireOverdueOfferForSlot(req.params.id)` trước `updateSlot` | `:36`, `:47`, `:73` |
| `src/routes/appointments.routes.js` | Extend | `POST /appointments` gọi `expireOverdueOfferForSlot(req.body.slotId)` trước `bookAppointment` | `:13` |

Tổng: 4 file, **+62 dòng, 0 dòng xóa** (`git diff --stat`). Không file mới, không dependency mới. *(Số dòng ở bảng trên là của bản trước review. Sau Bước 4, CR-01 và CR-02 nâng diff lên +76 / −5; xem review-report §4.)*

## 4. Business Rules đã hiện thực

| BR / AC | Hiện thực ở đâu | Hành vi |
| --- | --- | --- |
| **BR-05** (lazy-check, 30 phút, không cron) | `expireOverdueOffers`, `expireOverdueOfferForSlot` → `expireIfNeeded` | Thêm 3 điểm chạm (danh sách công khai, đặt lịch, staff sửa slot). Không timer |
| **BR-07a** | 2 route danh sách | Đề xuất quá hạn được đóng trước khi lọc `NOT_HELD_FOR_WAITLIST_OFFER`, nên slot không còn bị ẩn oan |
| **BR-07b** | `POST /appointments` | Đề xuất quá hạn được đóng trước `bookAppointment`. Còn ứng viên kế tiếp thì slot giữ cho người đó và trả 409 (Q-2); hết ứng viên thì trả 201 |
| **BR-07c** | `PUT /slots/:id` | Đề xuất quá hạn được đóng trước `updateSlot`. Hết ứng viên thì staff sửa được |
| **AC-04** | qua `expireIfNeeded` + `processSlotFreedEvents` | Đề xuất `het_han`, mục chờ về `dang_cho`, audit `offer_expired`, mời ứng viên kế tiếp |
| **AC-06** | như trên | Hết ứng viên thì slot hiện công khai và đặt được |

## 5. Quyết định kỹ thuật trong lúc code

| # | AI đề xuất / gặp | Vấn đề | Human quyết định |
| :---: | --- | --- | --- |
| 1 | Gọi lazy-check bên trong `appointmentService.bookAppointment` | Service gọi service, vi phạm constitution III; dễ tạo vòng `require` (`waitlistService` → `appointmentRepository`) | **Từ chối**; đặt ở route theo mẫu spec §5 |
| 2 | Đóng đề xuất quá hạn **ngay trong giao dịch** đặt lịch (khóa slot rồi đóng offer) | Đổi thứ tự khóa thành slot → entry → offer, ngược với `expireIfNeeded` (entry → offer). Nguy cơ deadlock, vi phạm constitution V | **Từ chối**; dùng giao dịch riêng của `expireIfNeeded`, chạy **trước** giao dịch chính |
| 3 | Một hàm cho cả hai trường hợp: `expireOverdueOffers({ slotId })` | Khi `POST /appointments` thiếu `slotId`, hàm sẽ quét **toàn bộ** thay vì không làm gì | **Tách thành 2 hàm** rõ nghĩa |
| 4 | `slotId` không hợp lệ (`"abc"`) | Không được đổi lỗi cũ của endpoint (constitution I) | `expireOverdueOfferForSlot` trả `0`, để `bookAppointment` / `updateSlot` tự báo lỗi như trước |

## 6. Giả định

| # | Giả định | Trạng thái |
| :---: | --- | --- |
| A1 | Q-1: request của người khác chạm tới slot được tính là "request liên quan tới đề xuất" (AC-04) | ✅ Nhóm xác nhận (development-context §9) |
| A2 | Q-2: đặt trực tiếp một slot có đề xuất quá hạn mà còn ứng viên thì trả 409, slot giữ cho ứng viên kế tiếp | ✅ Nhóm xác nhận |
| A3 | Không giới hạn số đề xuất đóng trong một request đọc (Q-4) | ⚠️ Chưa có căn cứ; ghi là rủi ro R3 |

## 7. Kiểm tra nhanh sau khi code

Chạy trên Node v26.14.0 + PostgreSQL 16 (Docker, cổng 55432) ngày 2026-12-08.

| Kiểm tra | Trước khi sửa | Sau khi sửa |
| --- | --- | --- |
| Script tái hiện (task-plan §3), đề xuất quá hạn 1 giờ, không còn ứng viên | slot ẩn · đặt lịch **409** · staff PUT **409** · offer `dang_cho` | slot **hiện** · đặt lịch **201** · offer **`het_han`** |
| `npm test` (33 test cũ) | 33/33 pass | **33/33 pass** |
| `npm run lint` | sạch | **sạch** |

## 8. Nội dung còn lại cần thực hiện

- **Unit test cho T7b** → Bước 3 (unit-test-report.md).
- **Code review** → Bước 4.
- **Ngoài phạm vi, ghi TECH DEBT:** lazy-check ở màn staff `GET /slots`, `GET /waitlist/entries` (Q-3) · OQ-05 · OQ-01 · lệch đồng hồ Node và PostgreSQL (R5).

## 9. Human Review

| Câu hỏi (WB-3) | Kết luận |
| --- | --- |
| Coding task đã hiện thực đầy đủ chưa? | ✅ Đủ 3 điểm chạm (4 route) |
| AI có tái sử dụng đúng thành phần hiện có không? | ✅ Không viết lại luồng khóa; dùng nguyên `expireIfNeeded` |
| BR và AC đã hiện thực đúng chưa? | ✅ Script tái hiện cho kết quả đúng AC-04/06; cần test chính thức ở Bước 3 |
| AI có giả định hoặc thay đổi ngoài Development Context không? | 2 đề xuất ngoài khuôn (mục 5 #1, #2) đã bị **từ chối** trước khi vào code |
| Sẵn sàng chuyển sang Unit Testing chưa? | ✅ **Có** |
