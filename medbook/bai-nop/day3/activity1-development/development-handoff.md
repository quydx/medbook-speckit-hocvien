# Development Handoff — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 1 · **Bước 5 — Development Quality Gate**
> **Ngày:** 2026-12-08 · **Vai AI:** Technical Lead (tổng hợp bằng chứng) · **Vai Human:** nhóm (quyết định cuối)
> **Input:** task-plan.md · development-context.md · source code + coding-log.md · unit tests + unit-test-report.md · review-report.md · api-specification.md
> **Tài liệu QA đọc đầu tiên.**

## 0. Prompt đã dùng

> Bạn là Technical Lead của dự án MedBook. Dựa trên Task Plan, Development Context, Source Code và Coding Log, Unit Tests và Unit Test Report, Code Review Report, hãy đánh giá mức độ sẵn sàng của coding task trước khi bàn giao sang Quality Assurance. Với từng tiêu chí (đúng phạm vi · BR/AC đã hiện thực · Unit Tests đã thực thi và đạt · Code Review hoàn thành · không còn Critical Issue · hạn chế, giả định, rủi ro đã ghi nhận), đánh giá Đạt / Chưa đạt và nêu bằng chứng. Cuối cùng: tóm tắt phần đã hoàn thành, chỉ ra rủi ro còn tồn tại, đề xuất PASS – Ready for QA hoặc FAIL – Not Ready for QA (nếu FAIL, nêu việc cần làm).

## 1. Coding task đã thực hiện

**T7b — Lazy-expiry tại các điểm chạm slot** (US-08 · AC-04, AC-06 · BR-05, BR-07).

**Vấn đề đã sửa:** nếu chủ của một đề xuất hàng chờ không bao giờ mở app, đề xuất quá hạn vẫn giữ slot **vô thời hạn**:
- slot bị ẩn khỏi danh sách;
- người khác đặt slot nhận 409;
- staff sửa slot nhận 409;
- người kế tiếp trong hàng chờ không bao giờ được mời.

Lỗi này đã được tái hiện trên DB thật (task-plan §3).

**Hiện nay:** khi có request chạm tới slot (xem danh sách công khai, đặt lịch, staff sửa slot), đề xuất quá hạn bị đóng trước, rồi slot được chuyển cho người kế tiếp. Nếu không còn ai chờ, slot trở lại công khai. Không thêm tiến trình nền.

## 2. Các thành phần chính đã thay đổi

| Lớp | File | Thay đổi |
| --- | --- | --- |
| Route | `src/routes/doctors.routes.js` | `GET /doctors/:id/slots`, `GET /slots/available`, `PUT /slots/:id` gọi lazy-check trước khi xử lý |
| Route | `src/routes/appointments.routes.js` | `POST /appointments` gọi lazy-check theo `slotId` |
| Service | `src/services/waitlistService.js` | **Mới:** `expireOverdueOffers`, `expireOverdueOfferForSlot`, helper `expireOfferIds` (best-effort, CR-01). `myStatus` dùng hàm repository chung |
| Repository | `src/repositories/waitlistRepository.js` | **Mới:** `findExpiredPendingOfferIds({ patientId, slotId })`, thay `findExpiredPendingOfferIdsByPatient` (CR-02) |
| Test | `tests/waitlist-expiry.test.js` | **Mới:** 10 test (TC-01 → TC-10) |

**Không đổi:** schema, UI, response và mã lỗi của mọi endpoint, `appointmentService`, `slotService`, dependency. Diff `src/`: **+76 / −5** trên 4 file.

## 3. Business Rules và Acceptance Criteria đã hiện thực

| BR / AC | Trạng thái | Bằng chứng |
| --- | :---: | --- |
| **AC-04** Timeout → mời ứng viên kế tiếp | ✅ | TC-01, TC-02, TC-04, TC-07 |
| **AC-06** Hết ứng viên → slot công khai, đặt được | ✅ | TC-01, TC-03, TC-05 |
| **BR-05** Lazy-check, 30 phút, không cron | ✅ | Thêm 3 điểm chạm; TC-06 (đề xuất còn hạn không bị đụng) |
| **BR-07a / b / c** Chỉ giữ slot khi đề xuất **còn hạn** | ✅ | a: TC-01, TC-02 · b: TC-03, TC-04 · c: TC-05 · hồi quy: TC-06 |
| BR-03, BR-08 (tái dùng) | ✅ | TC-02, TC-04 (người kế tiếp) · TC-01, TC-07 (đúng 1 audit) |

## 4. Kết quả Unit Tests

Node v26.14.0 · PostgreSQL 16 (Docker) · 2026-12-08.

| | Kết quả |
| --- | --- |
| `npm test` | **43/43 pass**: 14 hợp đồng cũ + 19 feature + **10 T7b** |
| `npm run lint` | **sạch** |
| Ổn định | File T7b chạy 6 lần (bản đầu) + 5 lần (bản cuối): luôn pass |
| Test bắt được lỗi thật | Trên code cũ: 7/8 test T7b **đỏ** (TC-06 là test hồi quy, pass ở cả hai bản là đúng) · TC-10 đỏ trên code trước review (`500 !== 200`) |

## 5. Kết quả Code Review

**0 Critical · 2 Major · 5 Minor.**

| Quyết định của Human | Issue |
| --- | --- |
| ✅ Accept và đã sửa | CR-01 (lỗi lazy-check làm `GET` trả 500), CR-02 (trùng SQL), CR-05 (TC-07 phụ thuộc thứ tự đua), CR-06 (thiếu test hợp đồng lỗi cũ) |
| 🕒 TECH DEBT | CR-03 (khe đua kiến trúc Option C), CR-04 (quét toàn cục mỗi `GET`) |
| ❌ Reject | CR-07 (chuyển lazy-check vào service sẽ vi phạm constitution III) |

## 6. Đánh giá theo tiêu chí Quality Gate (AI)

| # | Tiêu chí | Đạt? | Bằng chứng |
| :---: | --- | :---: | --- |
| 1 | Coding task được thực hiện đúng phạm vi | ✅ Đạt | Đúng 3 điểm chạm trong development-context. 2 đề xuất ngoài khuôn của AI bị từ chối trước khi code (coding-log §5). Không đổi UI, schema hay hợp đồng |
| 2 | BR và AC liên quan đã được hiện thực | ✅ Đạt | Mục 3: AC-04, AC-06, BR-05, BR-07 a/b/c đều có test |
| 3 | Unit Tests đã được thực thi và đạt yêu cầu | ✅ Đạt | 43/43 pass, lint sạch; test đỏ trên code cũ (mục 4) |
| 4 | Code Review đã hoàn thành | ✅ Đạt | 7/7 issue có Human Decision; 4 issue Accept đã sửa và chạy lại test |
| 5 | Không còn Critical Issue chưa xử lý | ✅ Đạt | 0 Critical. 2 Major: CR-01 đã sửa; CR-03 là TECH DEBT có bằng chứng (0/40 lần thử tải, không cấp phát đôi) |
| 6 | Hạn chế, giả định, rủi ro đã ghi nhận | ✅ Đạt | Mục 7; development-context §8–9; review-report §6 |

## 7. Known Issues và rủi ro còn lại

| # | Vấn đề | Mức | Gợi ý cho QA |
| :---: | --- | :---: | --- |
| K1 | **CR-03 – khe đua:** đặt trực tiếp có thể chen giữa lúc "đóng đề xuất" và lúc "mời người kế tiếp", lấy mất slot của ứng viên kế tiếp. Đã có sẵn trong Option C (hủy, từ chối, rút cũng vậy) | Major · TECH DEBT | Test đồng thời: GET danh sách + đặt trực tiếp + đề xuất quá hạn. Bất biến phải giữ: **không bao giờ** có cả lịch hoạt động lẫn đề xuất `dang_cho` trên cùng slot |
| K2 | **CR-04:** mỗi `GET` danh sách quét mọi đề xuất quá hạn, tuần tự | Minor · TECH DEBT | Đo thời gian phản hồi khi có khoảng 20+ đề xuất quá hạn |
| K3 | **Q-3:** màn staff `GET /slots`, `GET /waitlist/entries` chưa lazy-check | Ngoài phạm vi | Staff có thể thấy trạng thái cũ cho tới khi có request chạm slot |
| K4 | **HT-API-11:** `id` trong body ghi đè `:id` (lỗi kế thừa). Khi đó lazy-check chạy trên slot sai | Kế thừa | Không làm xấu hơn trước T7b |
| K5 | **R5:** đồng hồ Node và PostgreSQL khác nhau; múi giờ UTC (HT-GAP-23) | Kế thừa | — |
| K6 | **Hành vi mới quan sát được:** request `GET` danh sách nay có thể **ghi** DB (đóng và tạo đề xuất), cùng tiền lệ `GET /waitlist/my-status` | Thiết kế | Kiểm tra audit log sau mỗi lần xem danh sách |

## 8. Kết luận của AI

**Đề xuất: ✅ PASS – Ready for QA.**

**Đã hoàn thành:**
- sửa một khoảng trống nghiệp vụ có thật (slot bị giữ vô thời hạn), có bằng chứng trước và sau;
- 10 test mới bám AC, có test đồng thời, test độ tin cậy và test hợp đồng lỗi;
- review xong, 4 issue Accept đã được sửa và kiểm chứng lại.

**Rủi ro còn lại:** K1 (Major, TECH DEBT có kiểm soát) và K2. Cả hai đã có hướng dẫn test cho QA.

## 9. Cách chạy cho QA

```bash
cd medbook
docker compose up db -d
npm ci && npm run db:migrate && npm run db:seed
npm test && npm run lint                          # kỳ vọng 43/43 pass, lint sạch
WAITLIST_OFFER_TTL_MINUTES=1 npm start            # http://localhost:4300, hạn đề xuất 1 phút để thử tay
```

**Kịch bản thử tay nhanh (AC-04 / AC-06):**
1. Đăng nhập `nhi@medbook.local` (mật khẩu `demo123`) → *Danh sách chờ* → ghi danh **Tim mạch**.
2. Đăng nhập `an@medbook.local` → hủy lịch hẹn của An (slot của BS. Phạm Mạnh Hùng). Nhi nhận đề xuất.
3. **Không** đăng nhập lại Nhi. Chờ hơn 1 phút.
4. Đăng nhập `huy@medbook.local` → xem slot của BS. Hùng. Slot vừa hủy **hiện lại**; đặt được (201).
5. *Biến thể AC-04:* trước bước 2, cho `nam@medbook.local` ghi danh thêm. Ở bước 4, slot **không** hiện; Nam thấy thẻ đề xuất mới.
6. Kiểm tra audit (UI chưa có màn audit log; dùng API với vai staff): `curl -H "X-Demo-User-Id: 2" http://localhost:4300/api/waitlist/audit-log`. Kết quả phải có đúng một dòng `offer_expired` cho đề xuất của Nhi, với `actorUserId: null` (hệ thống thực hiện).

## 10. Quyết định cuối cùng của Human

| Nội dung | |
| --- | --- |
| Quyết định | ☑ **PASS – Ready for QA** · ☐ FAIL – Return to Development |
| Người quyết định · ngày | Nhóm (Tech Lead) · 2026-12-08 |
| Đồng ý với AI? | **Đồng ý.** Cả 6 tiêu chí có bằng chứng chạy thật, không chỉ bằng chứng đọc code |
| Rủi ro chấp nhận | K1 (CR-03): chấp nhận cho MVP vì không cấp phát đôi và khe đã có sẵn trong kiến trúc. **Điều kiện:** QA chạy test đồng thời ở K1. Nếu thấy bất biến bị phá (lịch + đề xuất `dang_cho` cùng tồn tại trên một slot) thì trả về Development |
| Việc tiếp theo ngoài QA | Đưa CR-03 lên Architect: gộp "đóng + mời" vào một giao dịch, hoặc thêm luật "slot chờ Offer Engine xử lý". Đưa Q-3 lên PO. Cập nhật tên hàm trong `specs/001-waiting-list/tasks.md` (T030) |

## 11. Development Package

| File | Nội dung |
| --- | --- |
| [task-plan.md](task-plan.md) | Bước 0: phân rã 11 task, đối chiếu code, chọn T7b |
| [development-context.md](development-context.md) | Bước 1: context cho T7b, câu hỏi Q-1 → Q-4 |
| [coding-log.md](coding-log.md) | Bước 2: thay đổi, BR, giả định, quyết định kỹ thuật |
| [unit-test-report.md](unit-test-report.md) | Bước 3: 10 test, độ phủ, kết quả chạy, chứng minh test bắt lỗi |
| [review-report.md](review-report.md) | Bước 4: 7 issue, Human Decision, kết quả chạy lại |
| [api-specification.md](api-specification.md) | Hành vi mới của 4 endpoint (hợp đồng không đổi) |
| development-handoff.md | Bước 5: file này |
| [presentation.md](presentation.md) | Deliverables: dàn ý trình bày 5 phút |
| Source | `src/routes/doctors.routes.js`, `src/routes/appointments.routes.js`, `src/services/waitlistService.js`, `src/repositories/waitlistRepository.js`, `tests/waitlist-expiry.test.js` |
