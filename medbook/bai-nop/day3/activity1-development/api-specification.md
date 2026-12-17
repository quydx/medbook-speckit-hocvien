# API Specification — Thay đổi của T7b (Lazy-expiry tại các điểm chạm slot)

> **Thuộc:** Development Package · Activity 1 → bàn giao Activity 2 (QA)
> **Ngày:** 2026-12-08 · **Nguồn chuẩn:** mã nguồn `src/routes/doctors.routes.js`, `src/routes/appointments.routes.js`, `src/services/waitlistService.js` · **Đã gọi thật** qua `tests/waitlist-expiry.test.js` (43/43 pass)
> **Hợp đồng đầy đủ** của 8 endpoint hàng chờ: `spec/waitlist-feature.md` §5. File này chỉ mô tả phần **T7b thay đổi**.

## 1. Tóm tắt

**Không có endpoint mới.** Không đổi path, request, response shape hay mã lỗi của endpoint nào (Constitution I).
T7b thêm một **side-effect lazy-check** vào 4 endpoint đã có. Trước khi xử lý, endpoint đóng các đề xuất hàng chờ `dang_cho` đã quá `expires_at`. Mỗi đề xuất bị đóng thì:
- đề xuất chuyển `het_han`;
- mục chờ trở về `dang_cho`;
- ghi audit `offer_expired` với `actor = null`;
- ghi outbox, rồi Offer Engine mời ứng viên kế tiếp theo BR-03; nếu hết ứng viên thì slot trở lại công khai (AC-06).

## 2. Endpoint có thay đổi hành vi

Quy ước chung giữ nguyên: header `X-Demo-User-Id`, thành công trả `{ "data": … }`, lỗi trả `{ "error": "<tiếng Việt>" }`.

| Endpoint | Vai trò | Lazy-check | Hành vi quan sát được **trước** T7b | **Sau** T7b |
| --- | --- | --- | --- | --- |
| `GET /api/doctors/:id/slots?date=` (HT-API-07) | mọi người dùng | **Toàn cục**: mọi đề xuất quá hạn | Slot có đề xuất quá hạn bị ẩn **vô thời hạn** | Không còn ai chờ: slot **hiện lại**. Còn người chờ: slot vẫn ẩn, nhưng giờ được giữ cho **ứng viên kế tiếp** |
| `GET /api/slots/available` (HT-API-08) | mọi người dùng | Toàn cục | như trên | như trên |
| `POST /api/appointments` (HT-API-12) | patient | **Theo slot** (`body.slotId`) | Đặt slot có đề xuất quá hạn → 409 "Khung giờ đã được đặt" **vô thời hạn** | Không còn ai chờ: **201**. Còn người chờ: **409** "Khung giờ đã được đặt" (slot đã chuyển cho người kế tiếp) |
| `PUT /api/slots/:id` (HT-API-11) | staff | Theo slot (`:id`) | Sửa slot có đề xuất quá hạn → 409 "Slot đang được giữ cho một đề xuất danh sách chờ" **vô thời hạn** | Không còn ai chờ: **200**. Còn người chờ: **409** như cũ |

**Đề xuất còn hạn** (`expires_at` > giờ hiện tại): **không bị đụng tới**. BR-07 vẫn chặn như cũ (TC-06).

## 3. Mã lỗi: không đổi

| Endpoint | Tình huống | Mã · thông báo (giữ nguyên) | Test |
| --- | --- | --- | --- |
| `POST /api/appointments` | thiếu `slotId` | 400 `Thiếu slotId` | TC-09 |
| `PUT /api/slots/abc` | id không đọc ra số | 404 `Không tìm thấy khung giờ` | TC-09 |
| cả 4 endpoint | lỗi khi đóng một đề xuất (vd. deadlock) | **Không** lộ ra client. Request chính chạy tiếp với đề xuất còn `dang_cho` (hành vi như trước T7b); lỗi chỉ ghi ở log server `[waitlist] lazy-expiry offer <id> thất bại` | TC-10 |

## 4. Ví dụ

Đề xuất của Nhi cho slot 2 đã quá hạn, không còn ai chờ:

```http
GET /api/doctors/1/slots
X-Demo-User-Id: 4
```
```json
{ "data": [ { "id": 2, "doctorId": 1, "doctorName": "BS. Phạm Mạnh Hùng", "date": "…", "startTime": "…", "endTime": "…", "status": "available", … } ] }
```

Cùng tình huống, nhưng Nam đang chờ phía sau:

```http
POST /api/appointments
X-Demo-User-Id: 4
Content-Type: application/json

{ "slotId": 2 }
```
```json
HTTP/1.1 409
{ "error": "Khung giờ đã được đặt" }
```
Sau request này, `GET /api/waitlist/my-status` của Nam (user 6) thấy `offerStatus: "dang_cho"`, `slotId: 2`.

## 5. Cấu hình

| Biến môi trường | Mặc định | Ghi chú |
| --- | --- | --- |
| `WAITLIST_OFFER_TTL_MINUTES` | `30` | Đã có từ trước (BR-05). Đặt `1` để QA thử hết hạn bằng tay nhanh |

Không có biến mới, không tiến trình nền.

## 6. Hàm service mới (nội bộ, không phải API công khai)

| Hàm | Dùng ở | Ghi chú |
| --- | --- | --- |
| `waitlistService.expireOverdueOffers()` | 2 route `GET` danh sách | Quét toàn bộ đề xuất quá hạn; trả số đề xuất đã đóng |
| `waitlistService.expireOverdueOfferForSlot(slotId)` | `POST /appointments`, `PUT /slots/:id` | `slotId` không hợp lệ thì trả `0`, không truy vấn |
| `waitlistRepository.findExpiredPendingOfferIds({ patientId, slotId })` | 2 hàm trên và `myStatus` | Thay thế `findExpiredPendingOfferIdsByPatient` (CR-02) |
