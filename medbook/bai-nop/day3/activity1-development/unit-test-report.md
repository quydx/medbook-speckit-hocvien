# Unit Test Report — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 1 · **Bước 3 — AI-Assisted Unit Testing**
> **Ngày:** 2026-12-08 · **Vai AI:** Senior Software Engineer + Test Engineer
> **Input:** development-context.md · source code (coding-log.md) · BR-05, BR-07 · AC-04, AC-06 · constitution VIII
> **Test source:** `tests/waitlist-expiry.test.js` (**mới**, 8 test; thành 10 test sau review, xem mục 7)

## 0. Prompt đã dùng

> Bạn là một Senior Software Engineer và Test Engineer. Dựa trên Development Context, source code vừa hiện thực, Business Rules, Acceptance Criteria và Coding Standards, hãy xây dựng Unit Tests cho coding task đã chọn (T7b). Với mỗi test, chỉ rõ: scenario · BR/AC liên quan · expected behavior · dependency cần mock (nếu có). Sau đó sinh Unit Test source code, tóm tắt phạm vi kiểm thử, chỉ ra trường hợp chưa bao phủ hoặc khó kiểm thử. Không tạo Unit Tests ngoài phạm vi của coding task. Test kiểm tra **hành vi**, không kiểm tra chi tiết cài đặt.

## 1. Chiến lược

- **Đơn vị được kiểm thử là hành vi của T7b quan sát qua API**, gồm mã HTTP, slot hiện hay ẩn, và trạng thái đề xuất, mục chờ, audit. Không kiểm tra thứ tự câu SQL hay số lần gọi hàm.
- **Theo quy ước dự án**, test chạy trên PostgreSQL thật và không mock (`tests/api.test.js`, constitution VIII). Lý do: hành vi của T7b *chính là* tương tác giao dịch, khóa dòng và index C-1. Mock DB sẽ che đúng phần rủi ro nhất (R2).
- **Giả lập quá hạn** bằng cách lùi `expires_at` trên DB (NFR-6), không chờ 30 phút thật.
- **Một test thuần không DB** (TC-08) cho nhánh bảo vệ đầu vào của service.
- **Mỗi test ghi mã AC/BR trong tên** (constitution VIII).

## 2. Các scenario đã kiểm thử

| TC | Scenario | BR / AC | Expected behavior | Mock |
| --- | --- | --- | --- | --- |
| TC-01 | Đề xuất quá hạn, không còn ai chờ → bệnh nhân khác xem `GET /doctors/1/slots` | AC-04, **AC-06**, BR-07a, BR-08 | Slot 2 **hiện lại**; đề xuất `het_han`; mục của Nhi về `dang_cho`; đúng **1** audit `offer_expired`, `actor = null` | Không |
| TC-02 | Đề xuất quá hạn, còn Nam chờ → `GET /slots/available` | **AC-04**, BR-03, BR-07a | 200; slot 2 **vẫn ẩn** vì đã giữ cho Nam; offers của slot 2 = [Nhi `het_han`, Nam `dang_cho`] | Không |
| TC-03 | Đề xuất quá hạn, không còn ai chờ → Huy `POST /appointments` slot 2 | **AC-06**, BR-07b | **201**, lịch `booked` trên slot 2 | Không |
| TC-04 | Đề xuất quá hạn, còn Nam chờ → Huy đặt slot 2 | **AC-04**, BR-07b, Q-2 | **409** "Khung giờ đã được đặt"; đề xuất mới nhất của slot 2 là của Nam, `dang_cho` | Không |
| TC-05 | Đề xuất quá hạn, không còn ai chờ → staff `PUT /slots/2` | US-15, **BR-07c** | **200**, slot `booked` | Không |
| TC-06 | Đề xuất **còn hạn** → chạm cả 3 điểm | BR-05, BR-07 (hồi quy) | Slot ẩn; đặt lịch **409**; staff PUT **409** "…danh sách chờ"; đề xuất vẫn `dang_cho` | Không |
| TC-07 | **Đồng thời**: 5 request cùng lúc (2 loại GET danh sách, đặt lịch, staff PUT) sau khi đề xuất quá hạn, còn Nam chờ | R2, BR-04 (C-1), BR-08, constitution VIII | Đúng **1** `het_han`, **1** `dang_cho` (Nam), **1** audit `offer_expired`, **0** lịch hoạt động trên slot 2 | Không |
| TC-08 | `expireOverdueOfferForSlot(undefined / "abc" / "")` | Constitution I (giữ lỗi cũ) | Trả `0`, không ném lỗi, không chạm DB | Không cần: nhánh trả về trước mọi truy vấn |

## 3. Kết quả thực thi

**Môi trường:** Windows 11 · Node v26.14.0 · PostgreSQL 16-alpine (Docker, cổng 55432) · `npm test` = `node --test --test-concurrency=1 tests/*.test.js` · 2026-12-08.

| Bộ test | Số test | Pass | Fail |
| --- | :---: | :---: | :---: |
| `tests/api.test.js` (14 test hợp đồng cũ) | 14 | 14 | 0 |
| `tests/waitlist.test.js` (19 test của feature) | 19 | 19 | 0 |
| **`tests/waitlist-expiry.test.js` (T7b)** | **8** | **8** | **0** |
| **Tổng** | **41** | **41** | **0** |

`npm run lint`: **sạch**. Chạy riêng file T7b **6 lần liên tiếp**: 8/8 pass cả 6 lần (kiểm tra test chập chờn).

**Kiểm chứng test thật sự bắt lỗi** (tạm `git stash` phần sửa trong `src/`, chạy file T7b trên code cũ):

| | TC-01 | TC-02 | TC-03 | TC-04 | TC-05 | TC-06 | TC-07 | TC-08 |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Code **cũ** | ✖ | ✖ | ✖ | ✖ | ✖ | ✔ | ✖ | ✖ |
| Code **mới** | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ | ✔ |

TC-06 pass ở cả hai bản: đúng chủ đích, vì nó là test **chống hồi quy** (đề xuất còn hạn phải tiếp tục giữ slot).

## 4. Business Rules và Acceptance Criteria đã bao phủ

| BR / AC | Test |
| --- | --- |
| **AC-04** (Timeout → người kế tiếp) | TC-01 (mục chờ về `dang_cho`), TC-02, TC-04, TC-07 |
| **AC-06** (hết ứng viên → slot công khai) | TC-01, TC-03, TC-05 |
| **BR-05** (lazy-check, không cron) | TC-01→05, TC-07 (quá hạn); TC-06 (còn hạn thì không đụng) |
| **BR-07a / b / c** | a: TC-01, TC-02, TC-06 · b: TC-03, TC-04, TC-06 · c: TC-05, TC-06 |
| BR-03 (xếp hạng người kế tiếp) | TC-02, TC-04, TC-07 |
| BR-08 (audit) | TC-01, TC-07 |
| BR-04 / index C-1 dưới đồng thời | TC-07 |
| US-15 | TC-05, TC-06 |

## 5. Dependency được mock

**Không mock.** Lý do: theo quy ước dự án và constitution VIII; hành vi cần chứng minh nằm ở giao dịch và khóa của PostgreSQL. `pool` được dùng trực tiếp trong test chỉ để **chuẩn bị dữ liệu** (lùi `expires_at`) và **quan sát** trạng thái (đếm offer, audit). Test không gọi thẳng repository hay service để thay đổi trạng thái, trừ TC-08 (unit thuần).

## 6. Trường hợp chưa kiểm thử, giả định, hạn chế

| # | Chưa kiểm thử / hạn chế | Lý do |
| :---: | --- | --- |
| G1 | **Khe đua** giữa lúc đóng đề xuất (giao dịch 1) và lúc mời người kế tiếp (giao dịch 2): một lượt đặt trực tiếp chen vào giữa có thể lấy slot | Khó tái hiện một cách tất định; đã chạy thử tải 40 vòng, **0/40** lần xảy ra. Chuyển sang Code Review (CR-03) |
| G2 | DB lỗi giữa chừng khi lazy-check trên request `GET` | Cần tiêm lỗi vào DB; không có hạ tầng tiêm lỗi trong dự án → CR-01 |
| G3 | Hiệu năng khi có nhiều đề xuất quá hạn cùng lúc | Không có SLA bằng số (Log Q41) → CR-04 |
| G4 | Lệch đồng hồ giữa Node và PostgreSQL | Rủi ro kế thừa R5, ngoài phạm vi |
| G5 | Hợp đồng lỗi cũ qua HTTP (thiếu hoặc sai `slotId`) | TC-08 mới kiểm ở tầng service → **review phát hiện thiếu (CR-06)**, đã bổ sung TC-09 |
| G6 | UI | Không đổi UI |

## 7. Cập nhật sau Code Review (Bước 4)

Chi tiết ở review-report.md.

- **TC-07 viết lại** (CR-05): bỏ khẳng định phụ thuộc thứ tự đua ("0 lịch trên slot 2"), thay bằng **bất biến**: đúng 1 `het_han`, đúng 1 audit, và *(số đề xuất `dang_cho` + số lịch hoạt động) ≤ 1* trên slot 2.
- **Thêm TC-09** (CR-06): `POST /appointments` thiếu `slotId` vẫn trả **400 "Thiếu slotId"**; `PUT /slots/abc` vẫn trả đúng lỗi cũ (**404 "Không tìm thấy khung giờ"**).
- **Thêm TC-10** (CR-01): một đề xuất lỗi khi đóng (giả lập bằng `mock.method` trên repository) **không** làm `GET /slots/available` trả 500.

**Kết quả chạy lại (2026-12-08):** `npm test` **43/43 pass** (14 + 19 + **10**); lint sạch; file T7b chạy 5 lần liên tiếp đều 10/10. TC-10 **đỏ** trên code trước review (`500 !== 200`). Chi tiết ở review-report §5.

## 8. Human Review

| Câu hỏi (WB-3) | Kết luận |
| --- | --- |
| Unit test đã kiểm chứng đúng hành vi của task chưa? | ✅ Mỗi test là một hành vi quan sát được; 7/8 test đỏ trên code cũ |
| BR quan trọng đã bao phủ chưa? | ✅ BR-05, BR-07 a/b/c, AC-04, AC-06 |
| Có test phụ thuộc implementation thay vì behavior không? | ⚠️ TC-07 (bản đầu) khẳng định kết quả phụ thuộc thứ tự đua → đưa vào review (CR-05) |
| Có trường hợp quan trọng chưa kiểm thử không? | G1 (khe đua), G2 (lỗi DB trên `GET`) → đưa vào review |
| Sẵn sàng chuyển sang Code Review chưa? | ✅ **Có** |
