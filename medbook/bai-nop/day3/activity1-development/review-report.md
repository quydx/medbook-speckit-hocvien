# Review Report — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 1 · **Bước 4 — AI-Assisted Code Review**
> **Ngày:** 2026-12-08 · **Vai AI:** Senior Full-Stack Software Engineer (reviewer) · **Vai Human:** nhóm Developer (quyết định)
> **Input:** development-context.md · diff `src/` (4 file) · `tests/waitlist-expiry.test.js` · BR-05, BR-07, AC-04, AC-06 · constitution I–VIII · ADR-006

## 0. Prompt đã dùng

> Bạn là một Senior Full-Stack Software Engineer đang review mã nguồn và Unit Tests của một coding task (T7b) thuộc chức năng Dynamic Appointment Rescheduling & Waiting List Management trên hệ thống MedBook. Dựa trên Development Context, Source Code, Unit Tests, Business Rules và Acceptance Criteria liên quan, Coding Standards, hãy review code và tập trung vào các vấn đề có ảnh hưởng đáng kể đến: Functional correctness · Business Rule compliance · Maintainability · Reliability · Security · Unit Test quality. Với mỗi vấn đề: vấn đề và vị trí · mức độ Critical / Major / Minor · tác động · đề xuất cải thiện. **Không sửa mã nguồn cho đến khi Human xác nhận.**

## 1. Tóm tắt

| Mức độ | Số issue |
| --- | :---: |
| Critical | **0** |
| Major | **2** (CR-01, CR-03) |
| Minor | **5** (CR-02, CR-04, CR-05, CR-06, CR-07) |

**Security:** không phát hiện vấn đề mới.
- Mọi SQL mới đều tham số hóa (`$1`, `$2`).
- Request lazy-check **không trả về** dữ liệu của đề xuất người khác.
- Bất kỳ người dùng đăng nhập nào cũng có thể *kích hoạt* việc đóng một đề xuất quá hạn của người khác. Đây chính là hành vi BR-05 yêu cầu; không ai rút ngắn hay kéo dài được hạn.
- Không có thông báo lỗi mới nào lộ SQL.

## 2. Các issue AI phát hiện

### CR-01 · **Major** · Reliability — Lỗi lazy-check làm hỏng request chính
- **Vị trí:** `waitlistService.expireOfferIds` (bản đầu) · 4 route gọi lazy-check.
- **Vấn đề:** lazy-check là bước **phụ**, nhưng nếu `expireIfNeeded` ném lỗi (deadlock, mất kết nối giữa chừng) thì lỗi lan lên route và request trả **500**. Ví dụ: `GET /slots/available` vốn chỉ đọc giờ có thể hỏng vì một đề xuất của người khác.
- **Tác động:** bệnh nhân không xem được danh sách slot, staff không sửa được slot; vi phạm tinh thần Constitution I (không phá endpoint cũ).
- **Đề xuất:** bắt lỗi **từng đề xuất** trong `expireOfferIds`, ghi `console.error` rồi tiếp tục. Giao dịch đã rollback nên đề xuất vẫn `dang_cho` và được thử lại ở lần chạm sau. Thêm test giả lập lỗi.

### CR-02 · Minor · Maintainability — Trùng SQL giữa hai hàm repository
- **Vị trí:** `waitlistRepository.findExpiredPendingOfferIdsByPatient` và `findExpiredPendingOfferIds` (bản đầu).
- **Vấn đề:** hai câu SQL gần như giống nhau (`dang_cho and expires_at < now()`). Khi đổi định nghĩa "quá hạn", rất dễ sửa một chỗ mà quên chỗ kia.
- **Đề xuất:** gộp thành một hàm `findExpiredPendingOfferIds({ patientId, slotId })`, cho `myStatus` dùng chung.

### CR-03 · **Major** · BR compliance / Reliability — Khe đua giữa "đóng đề xuất" và "mời người kế tiếp"
- **Vị trí:** `expireIfNeeded`: giao dịch 1 đóng đề xuất và ghi outbox, sau đó `processSlotFreedEvents` mở giao dịch 2 để mời người kế tiếp.
- **Vấn đề:** giữa hai giao dịch có một khoảng vài ms mà slot `available` và **không bị giữ**. Một `POST /appointments` chen đúng vào khoảng đó sẽ đặt được slot, dù hàng chờ vẫn còn ứng viên. Điều này trái với AC-04 ("slot quay lại được giữ cho ứng viên kế tiếp") và Q-2.
- **Mức độ thực tế:** thử tải 40 vòng (đề xuất quá hạn, 2 GET + 1 đặt lịch đồng thời) → **0/40** lần xảy ra. **Không** có cấp phát đôi: index `one_active_appointment_per_slot` và khóa dòng slot vẫn bảo vệ.
- **Nguồn gốc:** khe này **đã có sẵn** trong kiến trúc Option C. Hủy lịch, từ chối và rút khỏi hàng chờ đều "commit rồi mới mời". T7b không tạo khe mới, chỉ thêm một đường đi vào khe.
- **Đề xuất:** (a) gộp "đóng đề xuất + mời người kế tiếp" vào một giao dịch. Cách này đổi thứ tự khóa (entry → offer → slot → entry khác) và có nguy cơ deadlock với `processSlotFreedEvents` (slot → entry), nên cần thiết kế lại. (b) Hoặc coi slot có outbox event chưa xử lý là "đang giữ", nhưng đây là **luật mới**, chưa có trong spec.

### CR-04 · Minor · Performance — Quét toàn cục ở mỗi `GET` danh sách
- **Vị trí:** `GET /doctors/:id/slots`, `GET /slots/available` → `expireOverdueOffers()`.
- **Vấn đề:** mỗi request đọc chạy thêm 1 truy vấn. Nếu nhiều đề xuất quá hạn dồn lại, request đầu tiên phải đóng **tuần tự** tất cả, mỗi đề xuất tốn 2–3 giao dịch. `GET /doctors/1/slots` cũng đóng đề xuất của bác sĩ khác.
- **Đề xuất:** lọc theo bác sĩ hoặc ngày; hoặc đặt giới hạn số đề xuất mỗi request.

### CR-05 · Minor · Unit Test quality — TC-07 khẳng định kết quả phụ thuộc thứ tự đua
- **Vị trí:** `tests/waitlist-expiry.test.js` TC-07 (bản đầu), dòng `appointments … = 0`.
- **Vấn đề:** vì có CR-03, lượt đặt lịch trong TC-07 **có thể** thắng hợp lệ. Test sẽ chập chờn: hiếm, nhưng không tất định. Đây là test phụ thuộc thứ tự thực thi chứ không phải hành vi.
- **Đề xuất:** chỉ khẳng định **bất biến**: đúng 1 `het_han`, đúng 1 audit, *(đề xuất `dang_cho` + lịch hoạt động) ≤ 1*, người giữ (nếu có) chỉ có thể là Nam.

### CR-06 · Minor · Unit Test quality — Thiếu test hợp đồng lỗi cũ qua HTTP
- **Vị trí:** TC-08 chỉ kiểm tra ở tầng service.
- **Vấn đề:** 2 route cũ (`POST /appointments`, `PUT /slots/:id`) được thêm một bước trước service chính. Chưa có test chứng minh **qua HTTP** rằng lỗi cũ (thiếu hoặc sai `slotId`) không đổi (Constitution I).
- **Đề xuất:** thêm test: `POST /appointments` với body `{}` → 400 "Thiếu slotId"; `PUT /slots/abc` → 404 "Không tìm thấy khung giờ".

### CR-07 · Minor · Consistency — Route gọi hai hàm service
- **Vị trí:** 4 route đã sửa.
- **Vấn đề:** ADR-006 quy định route "gọi **đúng một** hàm service".
- **Đề xuất của AI:** chuyển lời gọi lazy-check vào trong `appointmentService` và `slotService`.

## 3. Human Decision

| Issue | Mức độ | Quyết định | Lý do của Human |
| --- | :---: | :---: | --- |
| CR-01 | Major | ✅ **Accept** | Request đọc không được hỏng vì một bước phụ. Khi lỗi, hệ thống quay về đúng hành vi cũ (slot vẫn giữ), không tệ hơn trước |
| CR-02 | Minor | ✅ **Accept** | Rủi ro thấp: `myStatus` đã có test AC-04 bảo vệ |
| CR-03 | Major | 🕒 **TECH DEBT** — chấp nhận rủi ro | Khe đã có sẵn trong Option C (hủy, từ chối, rút đều có). Sửa triệt để cần đổi kiến trúc khóa hoặc thêm luật mới, vượt phạm vi T7b và phải qua Architect/PO (constitution VI, VII). Không có cấp phát đôi; 0/40 lần trong thử tải. **Chuyển QA test kỹ** |
| CR-04 | Minor | 🕒 **TECH DEBT** | Không có SLA bằng số (Log Q41). Mỗi đề xuất chỉ bị đóng một lần nên chi phí dàn đều. Số đề xuất `dang_cho` tối đa bằng số slot (index C-1) |
| CR-05 | Minor | ✅ **Accept** | Test phải tất định; khẳng định bất biến đúng tinh thần "test hành vi" |
| CR-06 | Minor | ✅ **Accept** | Constitution I bắt buộc |
| CR-07 | Minor | ❌ **Reject** | Đề xuất của AI vi phạm **constitution III** (service không gọi service) và có nguy cơ vòng `require`. Spec §5 đã chấp nhận rõ mẫu "route gọi thêm `waitlistService`" (`processSlotFreedEvents` ở hủy lịch và sửa slot). Đây là ngoại lệ có tài liệu, không phải sai lệch mới |

**Đề xuất AI không phù hợp:** CR-07. AI áp đúng chữ của ADR-006 nhưng bỏ qua constitution III, một quy định có hiệu lực cao hơn, và spec §5. Human phải đối chiếu hai nguồn này để quyết định.
**Issue có giá trị nhất:** CR-03. AI chỉ ra một khe đồng thời mà cả test lẫn thử tải đều không bắt được, và lần ra nó đã có sẵn trong kiến trúc chứ không do T7b sinh ra. CR-01 đứng thứ hai: lỗi này sẽ biến một request chỉ đọc thành 500.

## 4. Issue đã xử lý

Chỉ sửa các issue Human **Accept**.

| Issue | Thay đổi | Vị trí | Test bảo vệ |
| --- | --- | --- | --- |
| CR-01 | `try/catch` quanh từng `expireIfNeeded`; ghi `console.error` kèm id đề xuất; tiếp tục với đề xuất tiếp theo | `waitlistService.js:231-246` | **TC-10** (mock `waitlistRepository.peekOffer` ném lỗi → `GET /slots/available` vẫn 200; đề xuất vẫn `dang_cho`; lỗi được log 1 lần) |
| CR-02 | Gộp thành `findExpiredPendingOfferIds({ patientId, slotId })`; xóa `findExpiredPendingOfferIdsByPatient`; `myStatus` dùng hàm chung | `waitlistRepository.js:115-141` · `waitlistService.js:162` | 2 test AC-04 của `waitlist.test.js` (lazy-check qua my-status) |
| CR-05 | TC-07 chỉ khẳng định bất biến | `waitlist-expiry.test.js:213-257` | — |
| CR-06 | Thêm **TC-09** (hợp đồng lỗi cũ qua HTTP) | `waitlist-expiry.test.js:267` | — |

## 5. Kết quả chạy lại Unit Tests sau khi sửa

Môi trường như unit-test-report §3, ngày 2026-12-08.

| Kiểm tra | Kết quả |
| --- | --- |
| `npm test` (toàn bộ) | **43/43 pass**: 14 `api` + 19 `waitlist` + **10** `waitlist-expiry` |
| `npm run lint` | **sạch** |
| Chạy riêng `waitlist-expiry.test.js` 5 lần liên tiếp | 10/10 pass cả 5 lần |
| TC-10 trên code **trước** review | ✖ `500 !== 200`: xác nhận CR-01 là lỗi thật và test bắt được |
| Thử tải khe đua (CR-03), 40 vòng, code cuối | 0/40 lần đặt trực tiếp chen được; luôn 409 |
| Hồi quy | Không có: 14 test hợp đồng cũ và 19 test feature vẫn xanh |

Diff cuối so với `main`: `src/` 4 file, **+76 / −5** · `tests/waitlist-expiry.test.js` **mới** (306 dòng).

## 6. Issue chưa xử lý và rủi ro còn lại

| # | Nội dung | Loại | Ai cần biết |
| --- | --- | --- | --- |
| CR-03 | Khe đua đặt trực tiếp có thể lấy slot của ứng viên kế tiếp. Hiếm, không cấp phát đôi | TECH DEBT · rủi ro chấp nhận | QA (test đồng thời), Architect |
| CR-04 | Quét toàn cục ở mỗi `GET` danh sách | TECH DEBT | QA (đo thời gian phản hồi khi có nhiều đề xuất quá hạn) |
| Q-3 | Màn staff `GET /slots`, `GET /waitlist/entries` chưa lazy-check: staff có thể thấy đề xuất quá hạn vẫn "đang giữ" cho tới khi có request chạm slot | Ngoài phạm vi | QA, PO |
| HT-API-11 ⚠️ | `PUT /slots/:id` có lỗi cũ: `id` trong body **ghi đè** `:id` (`{ id: req.params.id, ...req.body }`). Lazy-check theo `:id`, nên nếu body mang `id` khác thì slot thực sự bị sửa **không** được lazy-check. Hệ quả: vẫn 409 như trước T7b, không xấu hơn | Lỗi kế thừa, ngoài phạm vi | QA |
| R5 | Node (`new Date()`) và PostgreSQL (`now()`) dùng hai đồng hồ khác nhau | Rủi ro kế thừa | QA |
| Doc | `specs/001-waiting-list/tasks.md` (T030) vẫn ghi tên hàm cũ `findExpiredPendingOfferIdsByPatient` | Tài liệu lệch nhẹ (bản ghi lịch sử) | Dev — cập nhật ở vòng Spec-Kit sau |

## 7. Human Review

| Câu hỏi (WB-3) | Trả lời |
| --- | --- |
| AI phát hiện vấn đề nào có giá trị nhất? | CR-03 (khe đua kiến trúc) và CR-01 (`GET` bị 500) |
| Có đề xuất nào của AI không phù hợp? Vì sao? | CR-07: vi phạm constitution III và bỏ qua spec §5 |
| Human đã phải đưa ra những quyết định nào? | Accept 4 (CR-01, 02, 05, 06) · TECH DEBT 2 (CR-03, 04) · Reject 1 (CR-07) · chấp nhận rủi ro CR-03 có điều kiện QA test kỹ |
| Code và Unit Tests đã sẵn sàng bàn giao QA chưa? | ✅ Có, xem development-handoff.md |
