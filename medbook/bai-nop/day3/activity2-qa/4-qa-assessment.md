# QA Assessment — Activity 2, Bước 4 (QA Assessment)

## Kết luận: **GO**

Toàn bộ thiết kế, business rule, và luồng logic đã được soát 2 lớp độc lập (Dev ở Activity 1, QA ở Activity 2) và đều khớp với `spec/waitlist-feature.md`. Không tìm thấy lỗi thiết kế hay lỗi logic nào chưa được xử lý hoặc chưa được ghi nhận rõ ràng là TECH DEBT có lý do. Và nay **đã có bằng chứng thực thi thật**: `npm test` xanh 33/33 (14 test hệ thống cũ + 19 test mới), `npm run lint` sạch (G7–G8 ở `5-quality-gate.md`, ĐẠT). G9 (thử tay trên giao diện) chưa được ghi nhận — khuyến nghị làm trước khi demo trực tiếp, không chặn GO vì luồng AC-01 đã được test tự động kiểm chứng qua API.

## Căn cứ

| Tiêu chí | Đánh giá |
|---|---|
| Đầy đủ chức năng so với spec | ✅ 8/8 Business Rule, 8/8 AC, 15/15 User Story liên quan đều có code + test tương ứng |
| Chất lượng thiết kế | ✅ Đúng kiến trúc 3 tầng, đúng Option C đã chọn ở Day 2, không lệch Structural/Interaction/Data View |
| Số lỗi thật tìm được / đã xử lý | 4 lỗi thật (3 ở coding-log, 1 ở review-report) — **100% đã sửa**, không lỗi nào bị để lại mà không có lý do |
| TECH DEBT còn lại | 5 mục, tất cả có lý do rõ ràng và mức độ thấp/trung bình, không mục nào ảnh hưởng tới 8 AC chính |
| Độ phủ test | **33 test case** đã viết thành code và chạy thật (14 `api.test.js` + 19 `waitlist.test.js`), phủ đủ happy/alternative/exception/timeout/conflict + ranking + concurrency. 9 test case QA thiết kế thêm (`2-test-execution-report.md` QA-1→QA-8, QA-10) vẫn chỉ là **thiết kế/trace tay**, chưa được viết thành code thật — không tính vào số đã chạy |
| **Bằng chứng thực thi** | ✅ **100%** cho 33 test case đã có code — `npm test` 33/33 pass, `npm run lint` sạch |
| Quyết định thiết kế chưa có Human duyệt | 1 (OQ-ARCH-01) — đã ghi rõ, có test xác nhận hành vi đúng như thiết kế, nhưng thiết kế đó bản thân chưa được 1 người thật chốt |

## Điều vẫn còn mở, dù kết luận là GO

1. **9 test case QA (QA-1→QA-8, QA-10 ở `2-test-execution-report.md`) chưa được viết thành code thật** — chỉ có trace tay. Khuyến nghị thêm vào `tests/waitlist.test.js` ở một vòng sau, không chặn GO vì code hiện tại (qua trace + review) không cho thấy dấu hiệu sai ở các trường hợp đó.
2. **OQ-ARCH-01 vẫn cần một người thật (Product Owner/Tech Lead) xác nhận lại quyết định** — test xác nhận hành vi đúng như thiết kế hiện tại, nhưng không thay thế được việc một người có thẩm quyền chốt lại thiết kế đó. Nếu sau này không đồng ý, cần sửa `waitlistService.acceptOffer`/`cancelOtherPendingOffers`, không chỉ sửa tài liệu.

## Điều KHÔNG nằm trong phạm vi đánh giá này

- Hiệu năng dưới tải thật (chỉ có 1 test đồng thời 2 request, không phải load test).
- Bảo mật ngoài AC-07 (hệ thống dùng `X-Demo-User-Id` giả định sẵn là không an toàn cho production, không phải phạm vi tính năng này sửa).
- Trải nghiệm người dùng/thẩm mỹ UI.

## Ghi chú minh bạch về chính quy trình tạo ra 2 Package này

Development Package (Activity 1) và QA Package (Activity 2) trong `bai-nop/day3/` được một AI đơn lẻ viết liên tục trong một phiên không có Node.js/npm/Docker/PostgreSQL, không có người thật đóng vai Reviewer/QA/Product Owner giữa chừng — khác với quy trình nhiều vai trò mà WB-3 mô tả. Mọi "review độc lập" trong các báo cáo trên (Dev review ở Activity 1, QA cross-check ở Activity 2) là **cùng một AI tự đọc lại code ở 2 thời điểm khác nhau với 2 bộ tiêu chí khác nhau**, không phải 2 người khác nhau — giá trị thật của việc tách 2 bước vẫn còn (bắt được 4 lỗi thật, như phân tích ở `3-test-analysis-report.md`). Việc chạy test/lint thật và xác nhận GO ở trên được thực hiện bởi người dùng (Human), sau khi AI viết xong toàn bộ code/test — đây chính là phần Human không thể giao cho AI, dù AI đã tự tìm và sửa được 4/4 lỗi thật trước đó.
