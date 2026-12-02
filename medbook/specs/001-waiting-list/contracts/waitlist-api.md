# API Contract: Waiting List

**Feature**: [spec.md](../spec.md) · **Data model**: [data-model.md](../data-model.md)

Convention giữ nguyên hệ thống hiện có (`context/boi-canh-chung/05-api.md`): tiền tố `/api`, xác thực
demo bằng header `X-Demo-User-Id` + `requireRole`, thành công `{ data: … }`, lỗi `{ error: "…" }` (tiếng
Việt, không lộ SQL). 8 endpoint **mới**; 3 endpoint **cũ** chỉ thêm điều kiện/side-effect (§9).

## 1. `POST /api/waitlist/entries` — Ghi danh (US-01, US-11)

**Role:** `patient` | `staff`

| Field | Kiểu | Bắt buộc | Ghi chú |
|---|---|:---:|---|
| `patientId` | integer | chỉ khi staff | patient: luôn lấy từ session, field này bị bỏ qua |
| `specializationId` | integer | ✓ | |
| `doctorId` | integer | — | bỏ trống = bác sĩ nào cũng được; phải thuộc `specializationId` |
| `priority` | `khan_cap` \| `uu_tien` \| `thuong` | — | chỉ staff đặt được; mặc định `thuong` (BR-02) |

**201** `{ data: { id, patientId, patientName, patientPhone, specializationId, specialization, doctorId, doctorName, priority, status: "dang_cho", createdAt } }`
**400** thiếu field · `priority` không hợp lệ · "Bác sĩ không thuộc chuyên khoa đã chọn"

## 2. `GET /api/waitlist/entries?status=` — Xem toàn bộ hàng chờ (US-10)

**Role:** `staff` · `status` tùy chọn ∈ `dang_cho`/`da_nhan`/`da_rut`
**200** `{ data: [Entry] }` (shape như §1), sắp `createdAt` tăng dần

## 3. `PUT /api/waitlist/entries/:id/priority` — Đổi mức ưu tiên (US-09)

**Role:** `staff` · Body `{ priority }` (bắt buộc)
**200** Entry đã cập nhật · **404** · **409** "Chỉ đổi được mức ưu tiên khi mục đang ở trạng thái đang chờ"

## 4. `POST /api/waitlist/entries/:id/cancel` — Rút / xóa khỏi hàng chờ (US-02, US-14, AC-03)

**Role:** `patient` (mục của chính mình) | `staff` (mục bất kỳ). Đề xuất `dang_cho` của mục bị hủy ngay
và chuyển người kế tiếp.
**200** `{ data: { ok: true } }` · **403** patient xóa mục người khác · **404** · **409** mục không còn `dang_cho`

## 5. `GET /api/waitlist/my-status` — Danh sách chờ của tôi (US-03/04, AC-08)

**Role:** `patient`. Chạy lazy-check hết hạn trước khi trả.
**200** `{ data: [{ id, status, createdAt, specialization, doctorName, offerId, offerStatus, offerExpiresAt, slotId, slotDate, slotStartTime, slotEndTime, slotDoctorName, slotRoom }] }`

- **Không có trường `priority`** dưới bất kỳ hình thức nào — loại ngay ở câu SQL (BR-08).
- `offer*`/`slot*` = `null` khi không có đề xuất treo.
- Mục giữ ≥ 2 đề xuất `dang_cho` cùng lúc → nhiều phần tử cùng `id` (OQ-05, tech debt đã ghi nhận).

## 6. `GET /api/waitlist/audit-log` — Nhật ký (US-13)

**Role:** `staff`
**200** `{ data: [{ id, entryId, action, actorUserId, actorName, detail, createdAt }] }`, `createdAt` giảm dần

## 7. `POST /api/waitlist/offers/:id/accept` — Chấp nhận đề xuất (US-05, AC-01)

**Role:** `patient` (đúng chủ). Chạy lazy-check hết hạn trước.
**200** lịch hẹn vừa tạo — cùng shape với `POST /api/appointments` (`status: "booked"`)

| Mã | Khi nào |
|---|---|
| 403 "Không đủ quyền" | đề xuất không thuộc người gọi (AC-07) |
| 404 | không tìm thấy đề xuất |
| 409 "Đề xuất đã hết hạn" | quá hạn 30 phút (AC-04, Log Q35) |
| 409 "Đề xuất không còn hiệu lực" | đã chấp nhận/từ chối/hủy trước đó, kể cả thua race đồng thời |
| 409 "Khung giờ đã được đặt" | slot không còn `available` (AC-05) |

## 8. `POST /api/waitlist/offers/:id/reject` — Từ chối đề xuất (US-06, AC-02)

**Role:** `patient` (đúng chủ). **200** `{ data: { ok: true } }` · lỗi như §7 trừ "Khung giờ đã được đặt".

## 9. Endpoint cũ được mở rộng (không đổi path, không đổi response shape)

| Endpoint | Thay đổi |
|---|---|
| `POST /api/appointments` | thêm **409** "Khung giờ đã được đặt" khi slot đang giữ cho đề xuất (BR-07b) — cùng thông báo với lý do "đã booked" |
| `PUT /api/slots/:id` | thêm **409** "Slot đang được giữ cho một đề xuất danh sách chờ" (BR-07c, US-15); chạy trong giao dịch (vá `HT-GAP-10`); mở lại slot → ghi outbox, route gọi `processSlotFreedEvents()` sau commit |
| `POST /api/appointments/:id/cancel` | response không đổi; service ghi outbox trong cùng giao dịch, route gọi `processSlotFreedEvents()` sau commit (BR-01) |
| `GET` danh sách slot trống (`listAvailable*`) | ẩn slot đang giữ cho đề xuất (BR-07a) |
