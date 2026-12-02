# QA Context — Activity 2, Bước 1 (Xây dựng QA-Context)

> **Vai trò:** AI đóng QA Lead, độc lập với vai trò Dev đã viết code ở Activity 1 — mục tiêu là tìm góc nhìn khác (biên, âm, không chủ đích, phi chức năng), không lặp lại đúng những gì `tests/waitlist.test.js` đã kiểm tra.
> **Input:** `spec/waitlist-feature.md` (Specification Package), `bai-nop/day3/activity1-dev/*` (Development Package), code thật trong `src/`.

## Phạm vi kiểm thử

**Trong phạm vi:** toàn bộ Offer Engine (ghi danh → xếp hạng → offer → accept/reject/hết hạn/rút) và các điểm chạm ở `appointmentService`/`slotService` hiện có. **Ngoài phạm vi:** UI/UX thẩm mỹ, hiệu năng dưới tải lớn (ngoài 1 test đồng thời 2 request), bảo mật ngoài phạm vi AC-07 (không pentest hệ thống auth demo vốn đã biết là giả — `X-Demo-User-Id`).

## Đánh giá rủi ro (risk-based testing)

| Khu vực | Rủi ro | Mức độ | Vì sao |
|---|---|:---:|---|
| Xếp hạng ứng viên (BR-03) | Sai thứ tự `ORDER BY` → đúng chuyên khoa nhưng offer nhầm người | Cao | Logic nhiều điều kiện (`case when`, 2 tie-break), dễ sai thứ tự mà vẫn "chạy được" (không throw lỗi, chỉ chọn sai) |
| Thứ tự khóa dòng (entry/offer/slot) | Deadlock dưới tải thật, hoặc double-accept lọt qua | Cao | Đã có 1 lớp lỗi bị tự phát hiện và sửa trong lúc code (`2-coding-log.md` Lỗi #3) — cho thấy đây là khu vực dễ sai |
| Lazy-expiry (BR-05) | Offer hết hạn không được phát hiện / phát hiện 2 lần | Trung bình | Logic phân tán ở 3 nơi gọi (`myStatus`, `acceptOffer`, `rejectOffer`) — dễ quên 1 chỗ |
| OQ-ARCH-01 (hủy offer song song) | Hủy nhầm offer của entry khác, hoặc không hủy offer cần hủy | Trung bình | Quyết định do AI tự đưa ra, chưa có Human duyệt — rủi ro thiết kế, không chỉ rủi ro code |
| Giữ slot riêng (BR-07) | Lọt 1 đường vẫn đặt/sửa được slot đang giữ riêng | Cao | 3 điểm chặn độc lập (`bookAppointment`, `updateSlot`, `listAvailable*`) — nếu quên 1 điểm, dữ liệu vẫn "trông đúng" ở 2 điểm còn lại |
| Input không hợp lệ | Request thiếu field / sai kiểu / id không tồn tại gây lỗi 500 thay vì 4xx có nghĩa | Trung bình | Chưa có test âm (negative test) nào trong `tests/waitlist.test.js` — bộ test của Dev tập trung vào happy/alternative/exception theo đúng 8 AC, ít test input dị dạng |

## Chiến lược kiểm thử của Activity 2

Tại thời điểm viết kế hoạch này, AI chưa chạy được bất kỳ test nào trong môi trường không có Node/npm/PostgreSQL (giống hạn chế đã ghi ở Activity 1). **Cập nhật:** 33 test case đã có code (19 Dev + 14 hệ thống cũ) sau đó đã được chạy thật và pass — xem `5-quality-gate.md`. Activity 2 vẫn tập trung vào 2 việc không cần thực thi, vì chúng tạo ra giá trị độc lập với việc chạy test (tìm góc nhìn khác, không lặp lại đúng những gì Dev đã test):
1. **Thiết kế thêm test case QA độc lập** — khác góc nhìn với Dev, đặc biệt test âm/biên mà `tests/waitlist.test.js` chưa có — ghi tại `2-test-execution-report.md`, cũng gắn cờ "chưa chạy".
2. **Phân tích tĩnh lại toàn bộ luồng rủi ro cao** (bảng trên) bằng cách đọc code độc lập với review đã có ở Activity 1, để có 1 lớp kiểm tra chéo thứ hai — ghi tại `3-test-analysis-report.md`.

Kết luận go/no-go dựa trên 2 việc này nằm ở `4-qa-assessment.md` — và kết luận đó **có điều kiện** (go sau khi người dùng tự xác nhận G7–G9 ở `5-quality-gate.md`), không phải "go" vô điều kiện.
