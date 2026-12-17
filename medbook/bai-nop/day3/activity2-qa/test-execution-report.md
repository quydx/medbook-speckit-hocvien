# Test Execution Report — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 2 · **Bước 2 — AI-Assisted Test Design & Execution**
> **Ngày:** 2026-12-09 · **Vai AI:** Senior QA Engineer · **Vai Human:** nhóm QA (review, thực thi, xác nhận)
> **Input:** qa-context.md (đã duyệt) · Business Context (spec §2–3, AC-04/05/06/07/08) · development-handoff.md · api-specification.md · source code liên quan
> **Loại kiểm thử đã chọn (qa-context §11):** API Testing · Integration Testing · End-to-End (mức API, hết hạn thật)

## 0. Prompt đã dùng

> Bạn là một Senior QA Engineer chịu trách nhiệm kiểm thử feature. Dựa trên QA Context, hãy thiết kế và hỗ trợ thực hiện loại kiểm thử đã được lựa chọn (API, Integration, E2E mức API). Đối với mỗi test scenario, xác định: mục tiêu kiểm thử · Business Rule hoặc Acceptance Criteria liên quan · test data hoặc preconditions · Expected Result. Nếu phù hợp, sinh mã nguồn kiểm thử theo framework của dự án (`node:test`, `fetch`, `pg`, không thêm dependency). Sau khi thực thi (hoặc nhận kết quả thực thi từ Human): tổng hợp kết quả, chỉ ra test pass / fail, ghi nhận lỗi hoặc hành vi bất thường. Không thiết kế các kịch bản ngoài phạm vi QA Context.

## 1. Test Source Code

| File | Loại | Số kịch bản | Cách chạy |
| --- | --- | :---: | --- |
| `tests/qa/t7b-api-integration.test.js` | API + Integration | 7 + 9 | `node --test --test-concurrency=1 tests/qa/t7b-api-integration.test.js` |
| `tests/qa/e2e-real-ttl.test.js` | E2E (HTTP hộp đen, server thật, TTL thật) | 1 hành trình, 9 bước | `node src/db/seed.js --reset` → `WAITLIST_OFFER_TTL_MINUTES=1 PORT=4310 node server.js` → `E2E_BASE_URL=http://localhost:4310 node --test tests/qa/e2e-real-ttl.test.js` |
| `tests/qa/k1-race-stress.js` | Công cụ thử tải K1 (không phải `node:test`) | — | `node tests/qa/k1-race-stress.js <concurrency> <rounds>` |

Thư mục `tests/qa/` **không** nằm trong glob của `npm test` (`tests/*.test.js`), nên bộ test của Dev không bị ảnh hưởng. ESLint chạy cả `tests/qa/`: sạch.

**Test data chung:**
- Seed chuẩn, reset trước mỗi kịch bản. Appointment 1 của An ở slot 2 (BS Hùng, Tim mạch); slot 4 thuộc BS Mai (Da liễu).
- "Quá hạn" ở API và Integration được giả lập bằng cách lùi `expires_at` (NFR-6).
- **E2E thì không chạm DB**: để thời gian trôi thật 65 giây với TTL 1 phút.

## 2. Test Scenarios

### 2.1 API Testing

| ID | Mục tiêu | BR / AC | Test data / Preconditions | Expected Result |
| --- | --- | --- | --- | --- |
| QA-API-01 | Không đăng nhập → 401, **không** có side-effect hết hạn | Constitution I, AC-07 | Nhi giữ đề xuất quá hạn trên slot 2; gọi cả 4 điểm chạm, không có header | 4 × **401**; đề xuất vẫn `dang_cho` |
| QA-API-02 | Sai vai trò → 403, không có side-effect | AC-07 | Như trên; patient `PUT /slots/2`, staff `POST /appointments` | **403** "Không đủ quyền"; đề xuất vẫn `dang_cho` |
| QA-API-03 | Response shape không đổi | Constitution I | Sau khi hết hạn; `GET /doctors/1/slots`, `GET /slots/available` | `{ data: [...] }`; mỗi slot đúng 11 khóa như trước |
| QA-API-04 | Lọc theo ngày vẫn đúng sau khi hết hạn | AC-06, BR-07a | Như trên; `?date=<ngày slot 2>` và `?date=2099-12-31` | Có slot 2 · `[]` |
| QA-API-05 | Đặt slot vừa được giải phóng: `slotId` dạng chuỗi, `type=online` | AC-06, BR-07b | Như trên; Huy `{ slotId: "2", type: "online" }` | **201**, `slotId: 2`, `type: "online"`, `booked` |
| QA-API-06 | Lỗi cũ không đổi | Constitution I | Slot 9999; slot 3 với `status: "xyz"` | 404 "Không tìm thấy khung giờ" (POST và PUT) · 400 "Trạng thái slot không hợp lệ" |
| QA-API-07 | Người giữ đề xuất phản hồi muộn **sau khi người khác đã chạm slot** | AC-04, Q35 | Huy `GET` trước; sau đó Nhi accept, rồi reject đề xuất cũ | Cả hai **409** "Đề xuất đã hết hạn" |

### 2.2 Integration Testing

| ID | Mục tiêu | BR / AC | Test data / Preconditions | Expected Result |
| --- | --- | --- | --- | --- |
| QA-INT-01 | Chuỗi nhiều bước F2 | AC-04 → AC-06 | Nhi, Nam chờ Tim mạch; hủy slot 2; quá hạn 2 lần, mỗi lần có `GET` | Lần 1: [Nhi `het_han`, Nam `dang_cho`], slot ẩn. Lần 2: cả hai `het_han`, slot công khai. Huy đặt **201**; 2 audit |
| QA-INT-02 | BR-03 sau khi hết hạn: bỏ qua người trùng giờ | BR-03 | Slot mới của doctor 4 lúc 2099-01-20 08:00; Huy đã có lịch cùng giờ; Nhi rồi Huy chờ | Nhi hết hạn → Huy bị bỏ qua → slot công khai; chỉ 1 đề xuất (`het_han`) |
| QA-INT-03 | BR-03: mục chờ chỉ định bác sĩ khác không được mời | BR-03 | Nhi chờ Tim mạch (bất kỳ); Nam chỉ chờ doctor 4; slot 2 thuộc doctor 1 | Slot 2 công khai; không có đề xuất cho Nam |
| QA-INT-04 | Audit và riêng tư sau khi người thứ ba chạm slot | BR-08, AC-08 | Nhi, Nam chờ; Huy `POST` slot 2 | Đúng 1 `offer_expired` (entry của Nhi, `actor = null`) + 1 `offer_created` (Nam); patient xem audit → 403; my-status của Nhi: `dang_cho`, không có `offerId`, không có `priority` |
| QA-INT-05 | **Quan sát OQ-QA-02**: chính ứng viên kế tiếp đặt thẳng slot | BR-07b | Nhi, Nam chờ; Nhi quá hạn; **Nam** `POST` slot 2 | 409 "Khung giờ đã được đặt"; Nam vẫn accept được đề xuất → 200 |
| QA-INT-06 | Nhiều đề xuất trên **nhiều slot** hết hạn song song: không deadlock, mỗi đề xuất đóng đúng 1 lần | Constitution V, BR-04, BR-08 | 8 slot mới, Nhi giữ 8 đề xuất quá hạn, Nam chờ; 4 `GET` + 4 staff `PUT` song song | `GET` 200; `PUT` 200 hoặc 409; **8** audit; mỗi slot 1 `het_han` và ≤ 1 `dang_cho` |
| QA-INT-07 | **K1** thử tải: đặt trực tiếp đồng thời vs lazy-check | AC-04, HT-BR-05, CR-03 | 60 vòng; mỗi vòng Nhi quá hạn, Nam chờ; 2 `GET` + 3 `POST` (An, Linh, Huy) cùng lúc | Tối đa 1 lượt đặt thành công; *(đề xuất `dang_cho` + lịch hoạt động) ≤ 1*; ghi số vòng mà người đặt thẳng thắng |
| QA-INT-08 | **K2** hiệu năng `GET` đầu tiên khi nhiều đề xuất quá hạn | CR-04, OQ-QA-01 | n = 25 và 100 đề xuất quá hạn (Nhi), Nam chờ (mỗi lần đóng lại tạo đề xuất mới, là đường đi nặng nhất) | Đóng đủ n đề xuất; **đo** thời gian baseline, lần 1, lần 2 |
| QA-INT-09 | Ranh giới phạm vi Q-3: màn staff | Q-3, K3 | Nhi quá hạn; staff `GET /slots`, `GET /waitlist/entries` | Màn staff không là điểm chạm (đề xuất vẫn `dang_cho`); slot 2 hiện `available`, không có dấu hiệu đang giữ |

### 2.3 End-to-End (mức API, hết hạn thật)

| ID | Mục tiêu | BR / AC | Preconditions | Expected Result từng bước |
| --- | --- | --- | --- | --- |
| E2E-01 | Hành trình hai vai trò trên **server thật** với TTL 1 phút, **không chỉnh DB**. Kiểm tra cả đồng hồ thật (R5) và cấu hình TTL | AC-04, AC-06, BR-05, BR-07a/b/c, BR-08, AC-08, Q35 | Seed reset; server `WAITLIST_OFFER_TTL_MINUTES=1`, cổng 4310. A: Nhi chờ Tim mạch. B: Nam rồi Linh chờ Da liễu | (1) 6 tài khoản đăng nhập demo được · (2) ghi danh 201 · (3) Huy đặt rồi hủy slot 4; An hủy slot 2 → Nam, Nhi được mời · (4) trong hạn: còn 45–61 giây; slot 2 ẩn; đặt 409; staff PUT 409 · (5) chờ 65 giây thật · (6) Huy đặt slot 4 → **409**; Linh được mời; audit chỉ có **1** `offer_expired` (điểm chạm theo slot không đụng slot 2) · (7) Huy xem danh sách → slot 2 **công khai**; đặt **201**; 2 audit `actor = null` · (8) Nhi, Nam accept muộn → **409** "Đề xuất đã hết hạn"; my-status Nhi không lộ `priority` · (9) Linh accept → 200; staff thấy 2 lịch `booked` trên slot 2 và 4 |

## 3. Kết quả thực thi

**Môi trường:** Windows 11 · Node v26.14.0 · PostgreSQL 16-alpine (Docker, `TimeZone = UTC`, lệch đồng hồ so với Node ~1 ms) · 2026-12-09. Nhóm QA chạy trên máy của nhóm; kết quả dưới đây là output thật.

| Bộ | Kết quả | Ghi chú |
| --- | --- | --- |
| Điều kiện tiếp nhận: `npm test` + `npm run lint` (Dev) | **43/43 pass** · lint sạch | Chạy lại sau toàn bộ QA: vẫn 43/43 |
| API Testing (7) | **7/7 PASS** | |
| Integration Testing (9) | **9/9 PASS** | Chạy 2 lần, cả hai đều 16/16 |
| E2E-01 | **PASS** (65,3 giây) | `waiting 65s for real expiry` |
| **Thử tải K1** (`k1-race-stress.js`) | ⚠️ **Tái hiện được hành vi sai** (xem DEF-01) | Bất biến dữ liệu **luôn giữ**; 0 lỗi 5xx |

| ID | Kết quả | ID | Kết quả | ID | Kết quả |
| --- | :---: | --- | :---: | --- | :---: |
| QA-API-01 | ✅ Pass | QA-INT-01 | ✅ Pass | QA-INT-07 | ✅ Pass (bất biến) · 0/60 lần người đặt thẳng thắng |
| QA-API-02 | ✅ Pass | QA-INT-02 | ✅ Pass | QA-INT-08 | ✅ Pass (chức năng) · số đo ở dưới |
| QA-API-03 | ✅ Pass | QA-INT-03 | ✅ Pass | QA-INT-09 | ✅ Pass (xác nhận ranh giới) |
| QA-API-04 | ✅ Pass | QA-INT-04 | ✅ Pass | E2E-01 | ✅ Pass |
| QA-API-05 | ✅ Pass | QA-INT-05 | ✅ Pass (hành vi được ghi nhận, OBS-01) | | |
| QA-API-06 | ✅ Pass | QA-INT-06 | ✅ Pass | | |
| QA-API-07 | ✅ Pass | | | | |

**Thử tải K1** (`tests/qa/k1-race-stress.js`; mỗi vòng có Nhi quá hạn và Nam chờ kế tiếp; trong mỗi lô request, cứ 3 cái thì 1 cái là `GET` danh sách, 2 cái là `POST /appointments` slot 2):

| Số request đồng thời | Số vòng | Người đặt thẳng lấy mất slot của Nam | Phá bất biến | HTTP 5xx |
| :---: | :---: | :---: | :---: | :---: |
| 5 | 40 | 0 | 0 | 0 |
| 10 | 150 | 0 | 0 | 0 |
| **12** | 40 | **1** | 0 | 0 |
| **12** | 150 | **1** | 0 | 0 |
| 14 | 150 | 0 | 0 | 0 |
| 20 | 40 | 0 | 0 | 0 |
| 30 | 40 | 0 | 0 | 0 |
| *QA-INT-07 (5 request)* | 60 × 2 lần chạy | 0 | 0 | 0 |

⇒ **2 lần trên 730 vòng** (khoảng 0,3%). Chỉ xuất hiện ở mức 12 request đồng thời (khoảng 1% của 190 vòng), tức là ngay trên kích thước connection pool mặc định của `pg` (10).

**Hiệu năng K2** (QA-INT-08, 2 lần chạy):

| n đề xuất quá hạn | `GET` khi không có đề xuất quá hạn | `GET` **đầu tiên** sau khi quá hạn | Mỗi đề xuất | `GET` thứ hai |
| :---: | :---: | :---: | :---: | :---: |
| 25 | 5–6 ms | **284–304 ms** | ~11–12 ms | 3 ms |
| 100 | 4 ms | **1 121–1 156 ms** | ~11–12 ms | 3 ms |

## 4. Defects và hành vi bất thường

| ID | Loại | Mô tả | Bằng chứng |
| --- | --- | --- | --- |
| **DEF-01** | **Defect** (đã biết dưới dạng rủi ro K1 / CR-03, **nay xác nhận tái hiện được**) | Khi đề xuất của Nhi quá hạn và Nam đang chờ kế tiếp, một lượt `POST /appointments` đồng thời **đặt thành công** slot 2 → Nam **không** được mời. Trái AC-04 ("slot quay lại được giữ cho ứng viên kế tiếp") và Q-2. Không có cấp phát đôi | `k1-race-stress.js` 12 request: 1/40 và 1/150 |
| OBS-01 | Hành vi bất thường (UX) | Chính **ứng viên kế tiếp** (Nam) đặt thẳng slot đang giữ cho mình thì nhận 409 **"Khung giờ đã được đặt"**. Thông báo sai sự thật với người dùng này: slot chưa ai đặt, đang chờ chính Nam chấp nhận | QA-INT-05 |
| OBS-02 | Hiệu năng | `GET` danh sách đầu tiên chậm tuyến tính theo số đề xuất quá hạn (~11–12 ms mỗi đề xuất; 100 đề xuất mất ~1,1 giây so với ~5 ms bình thường). Chỉ request đầu tiên chịu | QA-INT-08 |
| OBS-03 | Hạn chế đã biết (Q-3) | Màn staff `GET /slots` hiện slot đang giữ là `available`, không có dấu hiệu giữ. Staff không biết vì sao `PUT` bị 409; màn staff cũng không đóng đề xuất quá hạn | QA-INT-09 |

Không phát hiện lỗi 5xx, deadlock, đóng hai lần, lộ `priority`, hay thay đổi hợp đồng API.

## 5. Acceptance Criteria đã được xác minh

| AC / BR | Kết quả | Bằng chứng |
| --- | :---: | --- |
| **AC-04** Timeout → người kế tiếp | ✅ Đạt ở luồng tuần tự và tải vừa · ⚠️ **vi phạm hiếm dưới tải cao (DEF-01)** | QA-API-07, INT-01, INT-04, E2E-01 bước 6 · stress |
| **AC-06** Hết ứng viên → công khai, đặt được | ✅ | QA-API-04, API-05, INT-01, INT-02, INT-03, E2E-01 bước 7 |
| AC-05 / US-15 (hồi quy: đề xuất còn hạn vẫn giữ slot) | ✅ | E2E-01 bước 4 |
| AC-07 (không side-effect khi không có quyền) | ✅ | QA-API-01, API-02 |
| AC-08 (không lộ ưu tiên) | ✅ | QA-INT-04, E2E-01 bước 8 |
| BR-03 (người kế tiếp đúng luật) | ✅ | INT-01, INT-02, INT-03, E2E-01 bước 6 |
| BR-04 (≤ 1 đề xuất `dang_cho` trên mỗi slot) | ✅ | INT-06, INT-07, stress |
| BR-05 (lazy-check, TTL cấu hình được, đồng hồ thật) | ✅ | E2E-01 (TTL 1 phút thật, còn 45–61 giây khi kiểm tra) |
| BR-07 a / b / c | ✅ | a: API-04, INT-01 · b: API-05, INT-05, E2E bước 6–7 · c: E2E bước 4 |
| BR-08 (đúng 1 audit, `actor = null`) | ✅ | INT-04, INT-06, E2E bước 6–7 |
| HT-BR-05 (không cấp phát đôi) | ✅ | INT-07, stress 730 vòng |

## 6. Nội dung chưa được kiểm thử

| # | Nội dung | Lý do |
| --- | --- | --- |
| N1 | E2E qua giao diện trình duyệt | Nhóm quyết không làm (qa-context §11): T7b không đổi UI |
| N2 | TTL mặc định 30 phút chạy thật | Đã thay bằng TTL 1 phút qua cấu hình; logic giống nhau |
| N3 | Nhiều tiến trình Node cùng chạy (nhiều instance) | Môi trường demo chỉ có 1 instance |
| N4 | Lỗi DB thật giữa lúc lazy-check | Chỉ có test giả lập của Dev (TC-10); QA không có hạ tầng tiêm lỗi |
| N5 | K4: `PUT /slots/:id` với `id` khác trong body | Lỗi kế thừa, ngoài phạm vi (qa-context §3) |
| N6 | Request bị lỗi validate (400) vẫn kích hoạt lazy-check | Phát hiện khi đọc code: lazy-check chạy trước khi validate. Chưa viết test; đưa sang phân tích |
| N7 | Khe đua tương tự ở luồng hủy lịch, từ chối, rút khỏi hàng chờ | Có sẵn trước T7b, ngoài phạm vi feature được bàn giao |

## 7. Human Review

| Việc của nhóm (WB-3) | Kết quả |
| --- | --- |
| Review test scenarios và test source code | ✅ Nhóm **sửa 2 chỗ** trong bản AI: (1) AI định khẳng định cứng "Nam luôn giữ slot" trong QA-INT-07 → nhóm đổi sang khẳng định bất biến cộng **đo tần suất**, vì một test chập chờn không dùng làm bằng chứng được; (2) AI đề xuất dùng Playwright cho E2E UI → **từ chối**: thêm dependency trái constitution II, và nằm ngoài lựa chọn ở qa-context |
| Thực thi kiểm thử trên môi trường phù hợp | ✅ PostgreSQL thật (Docker); E2E trên server chạy thật bằng `node server.js` với TTL thật |
| Xác nhận kết quả thực thi | ✅ 16/16 + 1/1 pass; 43/43 hồi quy; thử tải 730 vòng |
| Ghi nhận defects | ✅ **DEF-01** + OBS-01, OBS-02, OBS-03 |
| Có cần chuyển sang bước phân tích lỗi không? | ✅ **Có**: DEF-01 vi phạm AC-04; OBS-01, OBS-02 cần đánh giá mức ảnh hưởng |
