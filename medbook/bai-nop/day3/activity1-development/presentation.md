# Deliverables — Trình bày 5 phút · Activity 1 (AI-Assisted Development)

> Dàn ý cho 5 câu hỏi bắt buộc của WB-3. Mỗi phần khoảng 1 phút. Số liệu lấy từ các file trong `activity1-development/`.

## 1. Task thực hiện: phân rã thành gì, chọn task nào? *(task-plan.md)*

- Spec Package được phân rã thành **11 coding task** (T1–T11): data model → repository → ghi danh → Offer Engine → accept/reject → giữ slot → **hết hạn** → my-status → staff view → UI → test.
- AI **đối chiếu từng task với code thật**: 10 task đã có, **T7 (hết hạn) mới làm một phần**.
- **Bằng chứng chạy thật:** đề xuất quá hạn 1 giờ vẫn giữ slot. Slot ẩn, đặt lịch 409, staff sửa 409, người kế tiếp không được mời.
- **Chọn T7b – Lazy-expiry tại các điểm chạm slot** (US-08 · AC-04, AC-06 · BR-05, BR-07). Lý do: đây là khoảng trống duy nhất còn lại, đụng thẳng vào mục tiêu "không bỏ trống slot", kích thước vừa một buổi.

## 2. Implementation Summary: component và file chính *(coding-log.md)*

- **Mới (service):** `expireOverdueOffers()` (toàn cục) và `expireOverdueOfferForSlot(slotId)`. Cả hai tái dùng nguyên `expireIfNeeded` + Offer Engine.
- **Mới (repository):** `findExpiredPendingOfferIds({ patientId, slotId })`, gộp từ hàm cũ.
- **Sửa 4 route:** `GET /doctors/:id/slots`, `GET /slots/available`, `POST /appointments`, `PUT /slots/:id` gọi lazy-check trước khi xử lý.
- **Không đổi:** schema, UI, response, mã lỗi, dependency; không cron. Diff `src/` +76 / −5.

## 3. Verification: Unit Tests và Code Review phát hiện gì? *(unit-test-report.md, review-report.md)*

- **10 test mới**, gồm 1 test đồng thời, 1 test độ tin cậy và 1 test hợp đồng lỗi. **43/43 pass**, lint sạch.
- Trên code cũ, **7/8 test đỏ**. Như vậy test bắt được lỗi thật, không phải test "mô tả lại code".
- **Review: 0 Critical · 2 Major · 5 Minor.**
  - **CR-01:** lỗi khi đóng đề xuất làm `GET` danh sách trả **500**. Đã sửa; TC-10 đỏ trước khi sửa, xanh sau khi sửa.
  - **CR-03:** khe đua giữa "đóng đề xuất" và "mời người kế tiếp". Có sẵn trong kiến trúc; 0/40 lần thử tải. Ghi **TECH DEBT**, chuyển QA test kỹ.

## 4. Human–AI Collaboration

| AI làm tốt | Human phải điều chỉnh hoặc quyết định |
| --- | --- |
| Đối chiếu spec với code, tìm ra khoảng trống AC-04 | Trả lời 3 câu hỏi nghiệp vụ Q-1, Q-2, Q-3 (đóng vai PO) |
| Tái dùng đúng `expireIfNeeded`, không viết luồng khóa mới | **Từ chối** gợi ý cron (vi phạm BR-05, NFR-2) |
| Viết test bám AC, có test đồng thời | **Từ chối** sửa `NOT_HELD…` thành `expires_at > now()` (chỉ che slot, không mời người kế tiếp, vi phạm AC-04) |
| Review tìm ra CR-03, một lỗi test không bắt được | **Từ chối** đặt lời gọi trong service, và **Reject CR-07**: cả hai vi phạm constitution III |
| | Chấp nhận rủi ro CR-03 có điều kiện |

## 5. Quality Gate Decision *(development-handoff.md)*

- **PASS – Ready for QA.** Human đồng ý với AI.
- **6/6 tiêu chí đạt**, mỗi tiêu chí có bằng chứng **chạy thật**: test đỏ trước khi sửa, xanh sau khi sửa; thử tải.
- **Điều kiện:** QA phải chạy test đồng thời cho K1. Nếu bất biến "không vừa có lịch vừa có đề xuất trên một slot" bị phá thì trả về Development.
