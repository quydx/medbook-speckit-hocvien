# Quality Gate — Activity 1, Bước 5 (Development Quality Gate)

> Checklist "đạt/chưa đạt" trước khi coi Development Package là Done. Ghi trung thực — một gate chưa qua không bị che bằng chữ "✅" giả.

| Gate | Yêu cầu | Trạng thái | Ghi chú |
|---|---|:---:|---|
| G1 | Mọi Business Rule (BR-01→08) trích nguồn Day 2, không bịa mới | ✅ | `spec/waitlist-feature.md` mục 2 |
| G2 | Mọi AC (AC-01→08) có ≥ 1 test tương ứng | ✅ | `3-unit-test-report.md` mục "Ma trận AC → Test case" |
| G3 | Không đổi path/response shape của 16 endpoint hiện có | ✅ (soát bằng đọc code + xác nhận bằng test) | `4-review-report.md` nguyên tắc I |
| G4 | Không thêm runtime dependency | ✅ | `package.json` không đổi |
| G5 | Mọi state transition có khóa dòng trong 1 giao dịch | ✅ (soát bằng đọc code, đã sửa 2 lỗi thứ tự khóa; xác nhận bằng test concurrency) | `2-coding-log.md` Lỗi #2, #3 |
| G6 | Code review có ≥ 3 phát hiện thật, phân loại rõ FIX NOW/TECH DEBT | ✅ | `4-review-report.md` — 5 phát hiện, 1 đã sửa |
| G7 | **`npm test` chạy xanh (14 test cũ + 19 test mới)** | ✅ **33/33 PASS** | Đã chạy thật trên máy có Node.js + PostgreSQL — không hồi quy trên 14 test hệ thống cũ, toàn bộ 19 test mới (`tests/waitlist.test.js`) đều xanh |
| G8 | `npm run lint` không có lỗi | ✅ **SẠCH** | Đã chạy `npm run lint` thật, không có lỗi/cảnh báo |
| G9 | Thử tay trên UI thật (golden path + edge case) | ⚠️ **Chưa ghi nhận** | Chưa có xác nhận đã thử tay luồng AC-01 trên UI (hủy lịch → offer xuất hiện ở tài khoản khác → accept → lịch mới hiện ở "Lịch của tôi"). Khuyến nghị làm trước khi demo trực tiếp |

## Kết luận

**Gate tổng thể: ĐẠT — GO.** G1–G6 đạt bằng 2 vòng review độc lập (xem `2-coding-log.md` + `4-review-report.md`), và G7–G8 đã được xác nhận thật trên máy có Node.js + PostgreSQL: `npm test` xanh toàn bộ 33/33 (14 test hệ thống cũ không hồi quy + 19 test mới của tính năng này), `npm run lint` sạch. Luồng AC-01 đầy đủ đã được kiểm chứng tự động qua API bằng test `AC-01` (pass); G9 (thử tay trên giao diện) chưa được ghi nhận nhưng không chặn việc chuyển sang QA. Đủ điều kiện coi Development Package của Activity 1 là **Done**, chuyển sang Activity 2 (QA).

## Điều vẫn còn mở (không chặn gate này, nhưng cần nhớ)

- **OQ-ARCH-01** (quyết định hủy hộ các offer khác của cùng entry khi accept) vẫn là quyết định do AI tự đưa ra khi chưa có team thật duyệt lại — test xác nhận hành vi đúng như thiết kế, nhưng thiết kế đó bản thân vẫn cần một người thật (Product Owner/Tech Lead) chốt lại trước khi dùng production, không phải việc `npm test` xanh có thể thay thế.
- 5 TECH DEBT đã ghi ở `4-review-report.md`/`5-development-handoff.md` vẫn còn đó — không sai, không chặn Done, nhưng nên nhắc lại cho QA (Activity 2) biết khi lên kế hoạch kiểm thử mở rộng sau này.
