# Code Review Report — T6 · Bệnh nhân chấp nhận đề xuất

> **Bước WB-3:** Activity 1 · Bước 4 — AI-Assisted Code Review
> **Ngày:** 2026-12-02 · **Reviewer:** AI (vai Senior Full-Stack Engineer) · **Phạm vi:** code của T6 và test liên quan
> **Input:** [development-context.md](development-context.md) · `src/services/offerService.js` · `src/routes/waitlist.routes.js` · `src/repositories/{offer,waitlist}Repository.js` · `src/rules/waitlistRules.js` · `public/js/views/patient.js` · `tests/waitlist.test.js`, `tests/waitlistRules.test.js` · BR và AC của US-07 · `10-nguyen-tac-va-rang-buoc.md`
> **Nguyên tắc:** AI chỉ đề xuất. Human đã quyết định từng issue (mục 2); chỉ các issue *Accept* được sửa (mục 4).
> ⚠️ Review dựa trên **đọc code**; test chưa chạy, nên không có bằng chứng thực thi cho các nhận định "đúng".

## 1. Đánh giá nhanh theo tiêu chí

| Tiêu chí | Kết luận | Căn cứ |
| --- | :---: | --- |
| Functional correctness | ✅ đúng các AC đã hiện thực · ⚠️ thiếu AC-07.12 | Luồng `offerService.js:46-98` khớp chiến lược đã duyệt |
| Business Rule compliance | ✅ BR-09, 10, 14a, 17 · ⚠️ BR-03a không kiểm lại lúc chấp nhận | CR-01 |
| Nhất quán giữa thành phần | ✅ Thứ tự khóa slot → đề xuất → mục chờ trong `acceptOffer` · ⚠️ khác thứ tự trong `removeEntry` | CR-02 |
| Maintainability, readability | ✅ Luật tách ra `waitlistRules`, route mỏng, theo đúng mẫu giao dịch cũ | — |
| Reliability, error handling | ✅ rollback, map lỗi pg · ⚠️ không kiểm kết quả `markAccepted` | CR-04 |
| Security | ✅ kiểm sở hữu ở service, SQL tham số hóa, không ghép `req.body` · ⚠️ lộ sự tồn tại của mã đề xuất | CR-03 |
| Unit Test quality | ✅ có test đồng thời, test viết từ AC · ⚠️ một test đặt tên "đồng thời" nhưng không phải tranh chấp thật | CR-06 |

## 2. Các issue

| ID | Vấn đề | Vị trí | Mức | Tác động | Đề xuất | Phân loại AI | **Human Decision** |
| --- | --- | --- | :---: | --- | --- | :---: | :---: |
| **CR-01** | Khi chấp nhận **không kiểm lại** bệnh nhân đã có lịch hoạt động trùng giờ. BR-03(a) chỉ áp lúc *chọn* ứng viên; nếu bệnh nhân tự đặt lịch trùng giờ sau khi nhận đề xuất thì vẫn chấp nhận được | `offerService.js:59-69` | **Major** | Bệnh nhân có 2 lịch cùng giờ ở 2 bác sĩ (AC-07.12 chưa định nghĩa) | Thêm truy vấn kiểm trùng giờ trong giao dịch ⇒ 409 *"Bạn đã có lịch trùng giờ"* — **phụ thuộc quyết định Q-15/16** | Chờ BQL | **Accept** — đã sửa |
| **CR-02** | Thứ tự khóa khác nhau: `acceptOffer` khóa đề xuất → mục chờ → các đề xuất khác; `removeEntry` khóa các đề xuất của mục chờ → mục chờ. Mục chờ giữ **≥ 2** đề xuất mà gỡ đúng lúc chấp nhận ⇒ có thể deadlock | `offerService.js:55-78`, `waitlistService.js:69-74` | **Major** | Hiếm; PostgreSQL hủy một giao dịch ⇒ người dùng nhận 409 *"Hệ thống đang bận"*, **không hỏng dữ liệu** | Trong `acceptOffer`, khóa mọi đề xuất `pending` của mục chờ (sắp theo `id`) **trước** khi cập nhật | TECH DEBT | **Adjust** — TECH DEBT, không sửa trong T6 |
| **CR-03** | Đọc đề xuất (404) **trước** khi kiểm chủ sở hữu (403) ⇒ bệnh nhân khác dò được mã đề xuất nào tồn tại | `offerService.js:32-35, 48, 56` | Minor | Lộ thông tin rất ít (mã tuần tự, không lộ nội dung) | Trả 404 cho cả "không tồn tại" lẫn "không phải của bạn". ⚠️ **Mâu thuẫn AC-07.4**, vốn yêu cầu 403 | Chờ Human | **Reject** — giữ 403 theo AC-07.4 |
| **CR-04** | Không kiểm giá trị trả về của `markAccepted` (cập nhật có điều kiện `status = 'pending'`) | `offerService.js:70` | Minor | Hiện không xảy ra (đề xuất đã khóa và đã kiểm `pending`), nhưng nếu sau này đổi thứ tự sẽ tạo lịch mà đề xuất không `accepted` | `if (!(await markAccepted(...))) throw httpError(409, …)` | FIX NOW (rẻ) | **Accept** — đã sửa |
| **CR-05** | Lần chấp nhận thứ hai của **chính chủ** trả 409 *"Đề xuất không còn hiệu lực"*, dù thực chất đã nhận thành công | `waitlistRules.js:59-65` | Minor | Gây khó hiểu nếu mạng chập chờn và người dùng bấm lại | Nếu đề xuất `accepted` và cùng chủ ⇒ trả 200 cùng lịch đã tạo (idempotent) — **Q-27** | Chờ Human | **Reject** — giữ 409 (Q-27), bù bằng CR-07 |
| **CR-06** | Test AC-07.9 đặt tên "cùng chấp nhận" nhưng không phải tranh chấp thật: đề xuất của An đã bị worker đánh dấu `expired` **trước** khi hai request chạy | `tests/waitlist.test.js:401-417` | Minor | Có thể đánh giá cao quá mức độ bảo vệ | Đổi tên test, hoặc thêm test chạy `runOnce()` song song với `accept` | FIX NOW | **Accept** — đã sửa |
| **CR-07** | Giao diện vẫn hiện nút *Chấp nhận* tới 15 giây sau khi slot đã bị người khác đặt (chờ lần hỏi lại kế tiếp) | `public/js/main.js` (`OFFER_POLL_MS`), `patient.js:157-168` | Minor | Bệnh nhân bấm và nhận 409 — có thông báo rõ, không sai dữ liệu | Sau 409 thì tải lại danh sách đề xuất ngay | TECH DEBT | **Accept** — đã sửa |
| **CR-08** | `offerSelect` ghép `limit ${Number(limit)}` bằng chuỗi | `offerRepository.js:15-46` | Minor | Không khai thác được (giá trị là hằng trong code, đã ép `Number`), nhưng đi ngược tinh thần nguyên tắc IV | Truyền `limit` qua tham số `$n` | TECH DEBT | **Reject** — TECH DEBT (giá trị là hằng) |

**Không phát hiện issue Critical.**

## 3. Điểm AI đánh giá là làm tốt (không cần sửa)

- Kiểm hạn bằng `expires_at <= now()` **của CSDL** ngay trong giao dịch, nên AC-07.7 đúng kể cả khi worker trễ hoặc chết.
- Mọi phép đổi trạng thái đều có điều kiện, cùng 3 lớp chống trùng: khóa dòng slot, chỉ mục `one_pending_offer_per_slot`, chỉ mục `one_active_appointment_per_slot`.
- Không gọi `bookAppointment`, nên không vi phạm nguyên tắc III và không thừa hưởng lỗi đổi âm thầm `type` (HT-GAP-09).
- Lỗi CSDL được đổi sang tiếng Việt, không lộ SQL (HT-GAP-06).

## 4. Issue đã xử lý / chưa xử lý

| | Danh sách |
| --- | --- |
| **Đã xử lý** | CR-01, CR-04, CR-06, CR-07 — chi tiết ở coding-log §9 |
| **Không xử lý (đã có quyết định)** | CR-02, CR-08: TECH DEBT · CR-03, CR-05: Reject |

Mỗi fix có test chứng minh, trừ CR-07 (giao diện — thử tay).

## 5. Kết quả chạy lại Unit Tests

| Lần chạy | Pass / Fail | 14 test cũ | Ghi chú |
| --- | --- | :---: | --- |
| Trước khi sửa | **Chưa chạy** | ☐ | Thiếu Node / PostgreSQL trên máy sinh code |
| Sau khi sửa (4 fix) | **Chưa chạy** | ☐ | Cùng lý do; 29 + 13 test đang chờ chạy |

## 6. Rủi ro còn lại

| Rủi ro | Mức | Ghi chú |
| --- | :---: | --- |
| **Chưa có bằng chứng chạy test** | **High** | Chặn bàn giao QA cho tới khi có kết quả |
| CR-02 thứ tự khóa — deadlock hiếm | Low | TECH DEBT; trả 409, không hỏng dữ liệu |
| Xác thực demo giả mạo được (HT-GAP-12) | Chấp nhận (bản demo) | Kiểm sở hữu ở service đã giảm thiểu trong phạm vi app |
| Q-17(b) không giữ chỗ | Medium | Rủi ro nghiệp vụ nhóm đã chấp nhận |

## 7. Human Review

| Câu hỏi | Trả lời |
| --- | --- |
| AI phát hiện vấn đề nào có giá trị nhất? | **CR-01** — lỗ hổng nghiệp vụ thật: bệnh nhân có thể có 2 lịch cùng giờ, trong khi AC ban đầu còn để ngỏ |
| Đề xuất nào của AI không phù hợp, vì sao? | **CR-03**: trả 404 an toàn hơn nhưng trái AC-07.4 đã duyệt. **CR-05**: chấp nhận idempotent phức tạp hơn giá trị ở MVP |
| Human đã quyết định những gì? | Accept 4 · TECH DEBT 2 · Reject 2; chốt Q-15: từ chối chấp nhận khi trùng giờ |
| Code và test đã sẵn sàng bàn giao QA chưa? | **Có**, kèm ngoại lệ: test chưa chạy, QA chạy đầu tiên (development-handoff §9) |
