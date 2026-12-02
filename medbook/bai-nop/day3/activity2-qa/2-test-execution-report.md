# Test Execution Report — Activity 2, Bước 2 (AI-Assisted Test Design & Execution)

> **Cập nhật:** 19 test case của Dev (`tests/waitlist.test.js`) + 14 test hệ thống cũ (`tests/api.test.js`) đã được chạy thật — `npm test` 33/33 pass, `npm run lint` sạch (xem `5-quality-gate.md`). Riêng 9 trong 10 test case QA thiết kế **thêm** dưới đây (QA-1→QA-8, QA-10) vẫn **chỉ là thiết kế + trace tay, chưa viết thành code thật** — chỉ QA-9 (validate `doctorId`/`specializationId`) đã được viết thành code và nằm trong 19 test đã chạy. Phần dưới đây giữ nguyên là một bộ test case QA độc lập, dùng để mở rộng `tests/waitlist.test.js` ở vòng sau nếu cần.

## Test case QA thiết kế thêm — độc lập với bộ test của Dev

Tập trung vào test **âm (negative)** và **biên (boundary)** — hai loại ít xuất hiện trong bộ test của Dev (tập trung đúng 8 AC + ranking + concurrency, theo đúng phạm vi Activity 1).

| # | Test case | Input | Kỳ vọng | Trace tay qua code |
|---|---|---|---|---|
| QA-1 | Ghi danh thiếu `specializationId` | `POST /waitlist/entries {}` (patient) | `400` "Thiếu specializationId" | `addEntry`: `required(specializationId, "specializationId")` throw trước khi chạm DB |
| QA-2 | Accept với offer id không tồn tại | `POST /waitlist/offers/999999/accept` | `404` "Không tìm thấy đề xuất" | `peekOffer` trả `null` → throw 404, không crash |
| QA-3 | Accept với offer id không phải số | `POST /waitlist/offers/abc/accept` | `404` (không phải `500`) | `toInt("abc")` → `null` (fallback) → SQL `where id = $1` với `null` không khớp dòng nào → cùng nhánh 404 như QA-2. **Đáng chú ý:** hành vi này đúng là nhờ `toInt` có fallback `null` sẵn trong `utils/validate.js` — không phải code mới của tính năng này chủ đích xử lý, nhưng áp dụng đúng |
| QA-4 | Đổi mức ưu tiên với giá trị rỗng | `PUT /waitlist/entries/:id/priority {priority: ""}` (staff) | `400` "Thiếu priority" | `normalizePriority("", {isRequired:true})` → `!priority` đúng với `""` → throw |
| QA-5 | Đổi mức ưu tiên của entry đã `da_nhan` | Entry đã accept offer, sau đó staff gọi đổi priority | `409` "Chỉ đổi được mức ưu tiên khi mục đang ở trạng thái đang chờ" | `updatePriority`: kiểm tra `entry.status !== "dang_cho"` trước khi update |
| QA-6 | Rút một entry đã `da_rut` (gọi 2 lần) | `POST /waitlist/entries/:id/cancel` gọi lần 2 | `409` "Mục danh sách chờ không còn ở trạng thái đang chờ" (không phải `500` do double-cancel) | `removeEntry`: kiểm tra `entry.status !== "dang_cho"` ngay sau khi khóa dòng |
| QA-7 | Lọc hàng chờ Staff bằng `status` không hợp lệ | `GET /waitlist/entries?status=khong_ton_tai` | **Không lỗi** — trả mảng rỗng `[]`, không `400` | `listEntries({status})`: không kiểm tra enum, chỉ lọc bằng SQL (`where we.status = $1` không khớp dòng nào). **Phát hiện phụ (QA, không chặn release):** input sai không báo lỗi rõ ràng cho Staff — nếu gõ nhầm query string, Staff chỉ thấy danh sách rỗng, có thể hiểu nhầm là "hàng chờ trống" thay vì "query sai". Mức độ: rất thấp (chỉ Staff dùng trực tiếp API, không qua UI — UI luôn gửi đúng 1 trong 3 giá trị hợp lệ) |
| QA-8 | Biên đúng thời điểm hết hạn (`expires_at` bằng chính xác thời điểm kiểm tra) | Giả lập `expires_at = now()` tại đúng thời điểm gọi | Theo code: `new Date(offer.expiresAt) < new Date()` dùng **so sánh nghiêm ngặt** (`<`, không phải `<=`) — tại đúng mili-giây bằng nhau, offer **chưa** bị coi là hết hạn | `waitlistService.expireIfNeeded`. Mức độ: không đáng kể trong thực tế (cửa sổ trùng khớp dưới 1ms), ghi nhận để không bị hiểu nhầm là bug nếu ai soát lại sau |
| QA-9 | Staff thêm bác sĩ cụ thể nhưng chuyên khoa không khớp | `POST /waitlist/entries {specializationId:1, doctorId:2}` | `400` "Bác sĩ không thuộc chuyên khoa đã chọn" | Đã thêm thật vào `tests/waitlist.test.js` sau khi QA này được thiết kế trùng với Finding #1 của `4-review-report.md` — xem test `addEntry rejects a doctorId that does not belong to the chosen specialization` |
| QA-10 | Patient gọi `GET /waitlist/entries` (endpoint của Staff) | `GET /waitlist/entries` với header patient | `403` (role mismatch) | `requireRole("staff")` chặn trước khi vào handler — hành vi có sẵn của middleware, không riêng tính năng này, nhưng cần xác nhận lại áp dụng đúng cho route mới |

## Tình trạng thực thi

| Nguồn | Số test case | Đã thực thi? |
|---|---|---|
| `tests/waitlist.test.js` (Dev, Activity 1, gồm QA-9) | 19 | ✅ Đã chạy — 19/19 pass |
| `tests/api.test.js` (hệ thống hiện có, không đổi) | 14 | ✅ Đã chạy lại cùng lúc — 14/14 pass, không hồi quy (NFR-1) |
| QA-1 → QA-8, QA-10 (bảng trên) | 9 | ⚠️ Chỉ có thiết kế + trace tay — **chưa viết thành code, chưa chạy thật** |

**Tổng: 33/33 test case đã viết thành code đều pass.** 9 test case QA còn lại (QA-1→QA-8, QA-10) là phần mở rộng được đề xuất, chưa bắt buộc cho GO ở `4-qa-assessment.md` nhưng nên thêm vào `tests/waitlist.test.js` ở vòng QA kế tiếp để nâng độ phủ test âm/biên.
