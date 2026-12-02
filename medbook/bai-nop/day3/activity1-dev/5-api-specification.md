# API Specification — Activity 1, Bước 5 (một phần của Development Package)

> Đặc tả field-by-field cho 8 endpoint mới + 3 endpoint hiện có bị ảnh hưởng. Convention giữ nguyên hệ thống hiện có (`context/boi-canh-chung/05-api.md`): tiền tố `/api`, header `X-Demo-User-Id`, response `{ data }` / `{ error }`.

## 1. `POST /api/waitlist/entries`

**Role:** `patient` hoặc `staff`. **Mô tả:** Ghi danh vào hàng chờ (US-01, US-11).

Request body:
| Field | Kiểu | Bắt buộc | Ghi chú |
|---|---|:---:|---|
| `patientId` | integer | Chỉ khi role=staff | Bị bỏ qua nếu role=patient (luôn lấy từ session) |
| `specializationId` | integer | ✓ | |
| `doctorId` | integer | — | Không truyền = không yêu cầu bác sĩ cụ thể. Phải thuộc đúng `specializationId` (400 nếu không khớp) |
| `priority` | `"khan_cap"\|"uu_tien"\|"thuong"` | — | Chỉ role=staff mới set được; patient luôn mặc định `thuong` (BR-02) |

Response `201`: `{ data: { id, patientId, patientName, patientPhone, specializationId, specialization, doctorId, doctorName, priority, status: "dang_cho", createdAt } }`

Lỗi: `400` thiếu `specializationId`/`patientId` (staff), `priority` không hợp lệ, `doctorId` không thuộc chuyên khoa.

## 2. `GET /api/waitlist/entries?status=`

**Role:** `staff`. Trả toàn bộ mục hàng chờ, `status` tùy chọn lọc (`dang_cho`/`da_nhan`/`da_rut`). Mỗi phần tử có cùng shape như response của mục 1, sắp theo `createdAt` tăng dần.

## 3. `PUT /api/waitlist/entries/:id/priority`

**Role:** `staff`. Body: `{ priority: "khan_cap"|"uu_tien"|"thuong" }` (bắt buộc). Chỉ áp dụng khi entry còn `status = "dang_cho"`.

Response `200`: entry đã cập nhật (shape giống mục 1). Lỗi: `404` không tìm thấy, `409` "Chỉ đổi được mức ưu tiên khi mục đang ở trạng thái đang chờ".

## 4. `POST /api/waitlist/entries/:id/cancel`

**Role:** `patient` (chính mình) hoặc `staff` (bất kỳ). Rút/xóa khỏi hàng chờ (US-02, US-14); nếu đang có offer `dang_cho`, hủy ngay (AC-03).

Response `200`: `{ data: { ok: true } }`. Lỗi: `403` không đủ quyền (patient cố xóa entry của người khác), `404`, `409` entry không còn `dang_cho`.

## 5. `GET /api/waitlist/my-status`

**Role:** `patient`. Trả toàn bộ mục hàng chờ của chính người gọi, kèm offer `dang_cho` hiện tại (nếu có).

Response `200`: `{ data: [{ id, status, createdAt, specialization, doctorName, offerId, offerStatus, offerExpiresAt, slotId, slotDate, slotStartTime, slotEndTime, slotDoctorName, slotRoom }] }` — **không có trường `priority`** (AC-08/BR-08). Các trường `offer*`/`slot*` là `null` khi không có offer đang treo. **Nếu entry đang giữ ≥ 2 offer `dang_cho` đồng thời (hiếm, xem OQ-05), mảng trả về chứa nhiều phần tử cùng `id` entry, mỗi phần tử ứng với 1 offer** — xem `4-review-report.md` Finding #3.

## 6. `GET /api/waitlist/audit-log`

**Role:** `staff`. Response `200`: `{ data: [{ id, entryId, action, actorUserId, actorName, detail, createdAt }] }`, sắp `createdAt` giảm dần. `action` ∈ `entry_added, priority_changed, entry_withdrawn, entry_removed_by_staff, offer_created, offer_accepted, offer_rejected, offer_expired`.

## 7. `POST /api/waitlist/offers/:id/accept`

**Role:** `patient` (đúng chủ của offer). Response `200`: appointment vừa tạo — **shape giống `POST /api/appointments` hiện có** (`{ data: { id, patientId, slotId, status: "booked", ... } }`), tái dùng nguyên `appointmentRepository.findDetailedById`.

Lỗi:
| Status | Trường hợp |
|---|---|
| `403` | Offer không thuộc về người gọi (AC-07) |
| `404` | Không tìm thấy offer |
| `409` "Đề xuất đã hết hạn" | Offer đã quá 30 phút (lazy-check phát hiện ngay trong request này) |
| `409` "Đề xuất không còn hiệu lực" | Offer đã được accept/reject/hủy trước đó (kể cả do race — xem test concurrency) |
| `409` "Khung giờ đã được đặt" | Slot không còn `available` (AC-05, trường hợp hiếm Staff chặn giờ trước khi quy tắc BR-07 có hiệu lực) |

## 8. `POST /api/waitlist/offers/:id/reject`

**Role:** `patient` (đúng chủ). Response `200`: `{ data: { ok: true } }`. Lỗi: giống mục 7 trừ "Khung giờ đã được đặt" (không áp dụng).

## 9. Thay đổi ở 3 endpoint hiện có (không đổi path/response shape)

| Endpoint | Thay đổi |
|---|---|
| `POST /api/appointments` | Thêm `409` "Khung giờ đã được đặt" khi slot đang giữ riêng cho một offer `dang_cho` (BR-07b) — cùng message với lý do "đã `booked`", Patient không phân biệt được 2 nguyên nhân |
| `PUT /api/slots/:id` | Thêm `409` "Slot đang được giữ cho một đề xuất danh sách chờ" khi slot đang giữ riêng (BR-07c, US-15) |
| `POST /api/appointments/:id/cancel` | Không đổi response; sau khi service trả thành công, route gọi thêm `waitlistService.processSlotFreedEvents()` trước khi trả response (độ trễ thêm tối đa vài chục ms cho 1 lần xếp hạng + tạo offer, không có side-effect quan sát được từ phía client ngoài khả năng slot đó biến mất khỏi danh sách công khai ngay) |
