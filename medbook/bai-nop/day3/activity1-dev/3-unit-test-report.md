# Unit/Integration Test Report — Activity 1, Bước 3 (AI-Assisted Unit Testing)

> **✅ ĐÃ CHẠY THẬT — 33/33 PASS.** Viết tại `tests/waitlist.test.js` trong một môi trường không có Node.js/npm/PostgreSQL (xem `1-development-context.md` mục 6), nên mỗi assertion được trace tay qua logic service/repository trước; sau đó đã chạy thật trên máy có Node.js + PostgreSQL và xác nhận toàn bộ 33 test case (14 ở `tests/api.test.js` + 19 ở `tests/waitlist.test.js`) đều xanh, `npm run lint` sạch. Chi tiết gate ở `5-quality-gate.md`.

## Cách chạy khi có môi trường

```bash
cd medbook
npm ci
# đặt DATABASE_URL trỏ tới DB PostgreSQL dùng cho bài tập, ví dụ:
# export DATABASE_URL=postgres://user:pass@localhost:5432/medbook
npm run db:migrate
node --test tests/waitlist.test.js      # chạy riêng file này trước
npm test                                 # rồi chạy toàn bộ (gồm tests/api.test.js hiện có)
```

**Lưu ý đã biết (không phải lỗi của tính năng này):** `node --test` chạy mỗi file test trong một tiến trình con riêng theo mặc định; nếu `tests/api.test.js` và `tests/waitlist.test.js` chạy **đồng thời** và cả hai `beforeEach` đều `migrateAndSeed({reset:true})` trên cùng một DB, có rủi ro tranh chấp/deadlock giữa 2 tiến trình reset cùng lúc — nếu gặp lỗi lạ khi chạy `npm test` toàn bộ nhưng từng file chạy riêng lẻ lại qua, thử `node --test --test-concurrency=1 tests/*.test.js` để xác nhận nguyên nhân là chạy song song, không phải lỗi logic. Đây là vấn đề hạ tầng test có từ trước tính năng này, không tự sửa trong phạm vi Day 3.

## Ma trận AC → Test case

| AC | Test case trong `waitlist.test.js` | Mô tả |
|---|---|---|
| AC-01 (Happy Path) | `AC-01: cancel frees a slot and the sole waiting candidate gets an offer they can accept` | Hủy lịch → offer tự động → accept → appointment `booked` |
| AC-02 (Alternative — từ chối) | `AC-02: rejecting an offer moves it to the next ranked candidate, original stays dang_cho` | Reject → entry gốc về `dang_cho`, ứng viên kế tiếp nhận offer |
| AC-03 (Exception — rút khi đang treo) | `AC-03: withdrawing while an offer is pending cancels it immediately (entry -> da_rut)` | Rút khi có offer treo → offer hủy ngay, slot công khai lại (hết ứng viên) |
| AC-04 (Timeout) | `AC-04: an expired offer cannot be accepted...` + `AC-04: viewing my-status also lazy-expires...` | Backdate `expires_at` trực tiếp trên DB (mô phỏng quá hạn không cần chờ 30 phút thật) → accept bị 409, lazy-check qua cả accept và my-status |
| AC-05 / BR-07 (Conflict — slot giữ riêng) | `AC-05/BR-07: staff cannot edit a slot while it is held...` | Staff PUT slot bị 409; Patient khác POST booking trực tiếp bị 409; slot ẩn khỏi danh sách công khai |
| AC-06 (Hết ứng viên) | `AC-06: freeing a slot with no waiting candidate leaves it publicly available` | Không ai trong hàng chờ → slot hiện công khai ngay |
| AC-07 (Giả mạo quyền sở hữu) | `AC-07: a different patient cannot accept or reject someone else's offer` | User khác accept/reject hộ → 403, offer của chủ thật không bị ảnh hưởng |
| AC-08 (Lộ mức ưu tiên) | `AC-08: patient's own waitlist view never exposes the priority field` | `my-status` không có field `priority`; `staff` view có |

## Test bổ sung ngoài 8 AC (ranking, concurrency, phân quyền)

| Test case | Lý do cần, dù không phải 1 AC riêng |
|---|---|
| `BR-03: a higher medical priority is offered first even if registered later` | BR-03 là quy tắc xếp hạng nền cho mọi AC khác — sai ở đây thì AC-01→04 "đúng cờ nhưng sai người" |
| `BR-03: an entry requesting the exact doctor outranks a same-priority generic request` | Tie-break thứ 2 của BR-03 — dễ viết sai thứ tự `ORDER BY` mà không lộ ra ở happy-path đơn giản |
| `BR-03: a candidate with a conflicting active appointment at the same date/time is skipped` | Điều kiện loại trừ dễ bị quên nhất trong BR-03 (join `not exists` phụ, không phải điều kiện chính) |
| `OQ-ARCH-01: accepting one offer auto-cancels the same entry's other pending offer...` | Xác nhận quyết định tự đưa ra (không có Human duyệt) hoạt động đúng như mô tả ở `spec/waitlist-feature.md` mục 8 |
| `concurrency: two simultaneous accepts on the same offer produce exactly one success` | Xác nhận khóa dòng (`for update`) trong `acceptOffer` thật sự chặn double-accept dưới tải đồng thời, không chỉ đúng khi gọi tuần tự |
| `US-11`, `addEntry rejects an invalid priority value`, `US-14`, `a patient cannot remove another patient's waitlist entry` | Validation input (BR-02) và phân quyền US-14 (Staff xóa hộ) chưa rơi hẳn vào 1 AC cụ thể nhưng là hành vi được đặc tả rõ ở `spec/waitlist-feature.md` mục 5 |
| `addEntry rejects a doctorId that does not belong to the chosen specialization` | Test cho lỗi tìm thấy ở vòng review riêng — `4-review-report.md` Finding #1 |

**Tổng:** 19 test case trong `tests/waitlist.test.js`, cộng 14 test có sẵn ở `tests/api.test.js` (không sửa) = **33 test case, cả 33 đều pass**.

## Trace tay thay cho chạy thật (tóm tắt — chi tiết từng bước nằm trong comment của `waitlist.test.js`)

Mỗi test case đã được trace tay qua đúng seed data (`src/db/seed.js`) và code hiện tại của `waitlistRepository.js`/`waitlistService.js` để dự đoán kết quả từng `assert`, bao gồm:
- Thứ tự `ORDER BY` trong `findTopCandidate` cho 2 test ranking (ưu tiên, khớp bác sĩ).
- Điều kiện `LEFT JOIN ... and wo.status = 'dang_cho'` trong `listMyStatus` sẽ trả **2 dòng cho cùng 1 entry** khi entry đó giữ đồng thời 2 offer (test `OQ-ARCH-01`) — đã sửa assertion cho đúng hành vi thật của câu SQL (`status.length === 2`), không giả định sai thành 1 dòng.
- Hành vi `for update` trong `acceptOffer` dưới 2 request đồng thời (`Promise.all`) sẽ serialize đúng 1 thành công/1 thất bại, không có trường hợp cả hai cùng thành công hay cùng thất bại.

**Đã xác nhận bằng chạy thật:** việc chạy `npm test` thật xác nhận đúng những rủi ro mà trace tay không tự bắt được (lỗi cú pháp SQL, import sai đường dẫn, lỗi runtime) — không có lỗi nào trong số đó xảy ra, 33/33 pass. Xem `5-quality-gate.md` G7–G9.
