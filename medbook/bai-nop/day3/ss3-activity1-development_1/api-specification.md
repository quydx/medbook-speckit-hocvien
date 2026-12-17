# API Specification — Danh sách chờ (Waiting List)

> **Thuộc:** Development Package · Activity 1 → bàn giao Activity 2 (QA)
> **Ngày:** 2026-12-02 · **Nguồn chuẩn:** **mã nguồn** (`src/routes/waitlist.routes.js`, `src/services/*`, `src/repositories/*`); đã đối chiếu với DC-04 §4 (mục 4)
> **Trạng thái:** viết từ code, **chưa gọi thử thật** (chưa có môi trường chạy)

## 1. Quy ước chung (giữ nguyên của MedBook)

| Mục | Giá trị |
| --- | --- |
| Header bắt buộc | `X-Demo-User-Id: <mã người dùng>` · `Content-Type: application/json` |
| Thành công | `{ "data": … }` — tạo mới **201**, còn lại **200** |
| Lỗi | `{ "error": "<tiếng Việt>" }` — endpoint mới **không** trả nguyên văn lỗi PostgreSQL |
| Tài khoản demo | staff `2` (mai.staff) · bệnh nhân `1` An, `3` Linh, `4` Huy, `5` Nhi, `6` Nam · mật khẩu `demo123` |

**Lỗi chung của mọi endpoint mới:** 401 thiếu / sai header · 403 *"Không đủ quyền"* nếu sai vai trò.

## 2. Endpoint mới (7)

### API-01 · `POST /api/waitlist` — staff — thêm vào danh sách chờ (US-01)

Request:
```json
{ "patientId": 1, "specializationId": 1, "doctorId": null, "priority": "urgent" }
```
`doctorId` không bắt buộc. `priority` thuộc `urgent | high | normal`.

Response **201**:
```json
{ "data": { "id": 1, "patientId": 1, "patientName": "Nguyễn Minh An", "patientPhone": "0901 000 001",
  "specializationId": 1, "specialization": "Tim mạch", "doctorId": null, "doctorName": null,
  "priority": "urgent", "status": "waiting", "createdAt": "2026-12-02T03:00:00.000Z", "pendingOfferId": null } }
```

| Mã | Khi nào | Thông báo |
| :---: | --- | --- |
| 400 | Thiếu trường | `Thiếu patientId` · `Thiếu specializationId` · `Thiếu priority` |
| 400 | Mức ưu tiên sai | `Mức ưu tiên không hợp lệ` |
| 400 | Mã không đọc ra số | `Dữ liệu không hợp lệ` |
| 400 | Bác sĩ khác chuyên khoa | `Bác sĩ không thuộc chuyên khoa đã chọn` |
| 404 | Không có bệnh nhân / chuyên khoa / bác sĩ | `Không tìm thấy bệnh nhân` · `… chuyên khoa` · `… bác sĩ` |
| 409 | Đã có mục *đang chờ* cùng chuyên khoa (BR-16) | `Bệnh nhân đã có trong danh sách chờ của chuyên khoa này` |

### API-02 · `GET /api/waitlist?specializationId=&status=` — staff — xem danh sách chờ (US-02)

`status` mặc định `waiting`; nhận `waiting | scheduled | removed`. Kết quả **sắp theo đúng thứ tự sẽ mời** (BR-04), mỗi phần tử có thêm `position` (đánh số trong từng chuyên khoa). Lỗi: 400 `Trạng thái không hợp lệ`.

### API-03 · `POST /api/waitlist/:id/remove` — staff — gỡ mục chờ (US-03)

Body rỗng. **200** trả mục chờ với `status: "removed"`. Nếu mục đang giữ đề xuất chờ phản hồi ⇒ đề xuất chuyển `invalidated` và slot được mời cho người kế tiếp (Q-26, tạm).
Lỗi: 404 `Không tìm thấy mục chờ` · 409 `Mục chờ không còn ở trạng thái đang chờ`.

### API-04 · `GET /api/slot-offers?date=YYYY-MM-DD` — staff — theo dõi đề xuất (US-05)

**200** — tối đa 100 đề xuất, mới nhất trước, lọc theo **ngày khám**. Mỗi phần tử = *Offer* (mục 3) **cộng** `patientId, patientName, priority, entryId`. Lỗi: 400 `Dữ liệu không hợp lệ` (ngày sai định dạng).

### API-05 · `GET /api/my-offers` — patient — đề xuất của tôi (US-06)

**200** — tối đa 20 đề xuất của bệnh nhân đang đăng nhập, mới nhất trước. **Không** chứa mức ưu tiên hay thông tin người khác (BR-14b).

### API-06 · `POST /api/offers/:id/accept` — patient — chấp nhận (US-07, **task T6**)

Request: `{ "type": "in_person" }` hoặc `"online"` — **bắt buộc** (Q-09, tạm).
Response **201**: lịch hẹn, cùng hình dạng với `POST /api/appointments`:
```json
{ "data": { "id": 3, "patientId": 1, "patientName": "Nguyễn Minh An", "patientPhone": "0901 000 001",
  "slotId": 13, "status": "booked", "type": "in_person", "createdAt": "2026-12-02 10:05",
  "doctorId": 1, "doctorName": "BS. Phạm Mạnh Hùng", "specialization": "Tim mạch", "room": "A-201",
  "date": "2026-12-05", "startTime": "09:00", "endTime": "09:30" } }
```
Tác dụng phụ (cùng một giao dịch): slot → `booked` · đề xuất → `accepted` · mục chờ → `scheduled` · các đề xuất *đang chờ* khác của cùng mục chờ → `invalidated`.

| Mã | Khi nào | Thông báo |
| :---: | --- | --- |
| 400 | Thiếu `type` | `Thiếu type` |
| 400 | `type` sai | `Hình thức khám không hợp lệ` |
| 403 | Đề xuất của người khác · gọi bằng staff | `Không đủ quyền` |
| 404 | Không có đề xuất | `Không tìm thấy đề xuất` |
| 409 | Quá hạn (kể cả khi worker chưa đánh dấu) | `Đề xuất đã hết hạn` |
| 409 | Đã chấp nhận / từ chối / vô hiệu · mục chờ không còn chờ | `Đề xuất không còn hiệu lực` |
| 409 | Slot đã bị đặt trực tiếp hoặc bị chặn | `Khung giờ đã được đặt` |
| 409 | Bệnh nhân đã có lịch hoạt động trùng giờ (Q-15) | `Bạn đã có lịch hẹn trùng giờ` |
| 409 | Xung đột đồng thời (deadlock) | `Hệ thống đang bận, vui lòng thử lại` |

### API-07 · `POST /api/offers/:id/decline` — patient — từ chối (US-08)

Body rỗng. **200** trả *Offer* với `status: "declined"`. Bệnh nhân **vẫn ở** danh sách chờ; slot được mời cho người kế tiếp ở lượt worker sau.
Lỗi: 403 · 404 · 409 `Đề xuất đã hết hạn` · 409 `Đề xuất không còn hiệu lực` (như API-06).

## 3. Đối tượng *Offer* (phía bệnh nhân)

| Trường | Kiểu | Ghi chú |
| --- | --- | --- |
| `id`, `slotId` | số | |
| `status` | chuỗi | `pending · accepted · declined · expired · invalidated` |
| `date`, `startTime`, `endTime` | chuỗi | `YYYY-MM-DD`, `HH:MM` |
| `doctorName`, `room`, `specialization` | chuỗi | |
| `createdAt`, `expiresAt` | ISO 8601 (UTC) | |
| `secondsLeft` | số | Số giây còn lại, **máy chủ tính**; `0` nếu không còn `pending` |
| `appointmentId` | số \| null | Có khi `accepted` |

## 4. Endpoint cũ có thay đổi **hành vi** (hợp đồng không đổi)

| Endpoint | Request / Response / mã lỗi | Hành vi mới |
| --- | --- | --- |
| `POST /api/appointments/:id/cancel` (HT-API-16) | **Không đổi** | Ghi thêm sự kiện `slot_freed` ⇒ trong vòng một chu kỳ worker (~5 giây) slot được mời cho danh sách chờ |
| `PUT /api/slots/:id` (HT-API-11) | **Không đổi** | (1) Kiểm tra và ghi nằm trong **một giao dịch có khóa dòng** (vá HT-GAP-10). (2) Chuyển `booked → available` ⇒ ghi `slot_freed` ⇒ kích hoạt mời |
| `POST /api/slots` (HT-API-10) | Không đổi | Slot mới **không** kích hoạt mời |
| `POST /api/appointments` (HT-API-12) | Không đổi | Vẫn đặt được slot đang có đề xuất chờ (Q-17b); đề xuất đó sẽ bị vô hiệu ở lượt worker sau |

## 5. Tiến trình nền và cấu hình

| Biến môi trường | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `OFFER_TTL_MINUTES` | `15` | Thời hạn phản hồi (BR-06) |
| `OFFER_MIN_LEAD_MINUTES` | `30` | Không mời nếu slot bắt đầu trong N phút (BR-12) |
| `APP_TIMEZONE` | `Asia/Ho_Chi_Minh` | Múi giờ để hiểu giờ slot (HT-GAP-23) — **cần xác nhận** |
| `OFFER_WORKER_ENABLED` | `true` | Đặt `false` để tắt worker |
| `OFFER_WORKER_INTERVAL_MS` | `5000` | Chu kỳ worker |
| `OFFER_WORKER_BATCH_SIZE` | `20` | Số sự kiện tối đa mỗi lượt |

## 6. Đối chiếu với thiết kế DC-04 §4

| Mục | DC-04 | Code | Khớp |
| --- | --- | --- | :---: |
| 7 endpoint, đường dẫn, vai trò | API-01 → API-07 | Như bảng mục 2 | ✅ |
| API-05 không trả ưu tiên, có `secondsLeft` | Có | Có | ✅ |
| API-06 trả 201 lịch hẹn | Có | Có | ✅ |
| `type` bắt buộc khi chấp nhận | "tạm" | Bắt buộc | ✅ (Q-09 đã chốt) |
| API-03 gỡ mục chờ | `POST /api/waitlist/:id/remove` | Như thiết kế; thêm hành vi vô hiệu đề xuất (Q-26) | ⚠️ hành vi mới, cần xác nhận |
| Sự kiện | `slot_freed`, `offer_closed` | Như thiết kế; `reason` ∈ `appointment_cancelled, slot_reopened, offer_declined, offer_expired, offer_invalidated, entry_removed` | ✅ |
