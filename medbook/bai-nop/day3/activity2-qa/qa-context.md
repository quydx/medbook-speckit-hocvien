# QA Context — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 2 – AI-Assisted Software Quality Assurance and Release Readiness · **Bước 1 — Xây dựng QA Context**
> **Ngày:** 2026-12-09 · **Vai AI:** QA Lead · **Vai Human:** nhóm QA
> **Input:**
> - *Business Context:* `spec/waitlist-feature.md` (BR-01→08, US, AC-01→08); `bai-nop/day2/activity1-prioritized-requirements-package/04-acceptance-criteria.md`; `02-requirement-clarification-log.md` (Q19, Q21, Q26, Q29, Q30, Q35, Q41)
> - *Development Package* (`bai-nop/day3/activity1-development/`): development-handoff.md, api-specification.md, unit-test-report.md, coding-log.md, review-report.md
> - *Source code:* `src/routes/doctors.routes.js`, `src/routes/appointments.routes.js`, `src/services/waitlistService.js`, `src/repositories/waitlistRepository.js`

## 0. Prompt đã dùng

> Bạn là một QA Lead chịu trách nhiệm chuẩn bị hoạt động kiểm thử cho một feature trước khi bắt đầu Quality Assurance. Dựa trên Business Context và Development Package, hãy xây dựng QA Context cho feature. Trong đó, hãy xác định: phạm vi kiểm thử · các thành phần cần kiểm thử · Business Rules và Acceptance Criteria cần xác minh · các luồng nghiệp vụ và Integration Points quan trọng · các rủi ro cần ưu tiên · đề xuất loại kiểm thử phù hợp (API Testing, Integration Testing và/hoặc End-to-End Testing). Không thiết kế test cases ở bước này. Nếu thiếu thông tin cần thiết, hãy đánh dấu **Cần xác nhận** thay vì tự đưa ra giả định.

## 1. Điều kiện tiếp nhận bàn giao

Theo development-handoff §10, **điều kiện bắt buộc** khi nhận bàn giao: QA phải chạy test và lint đầu tiên, trước mọi việc khác.

| Kiểm tra | Kết quả QA (2026-12-09) |
| --- | --- |
| `npm test` | **43/43 pass**: 14 `api` + 19 `waitlist` + 10 `waitlist-expiry` |
| `npm run lint` | sạch |
| Môi trường | Windows 11 · Node v26.14.0 · PostgreSQL 16-alpine (Docker, cổng 55432, `TimeZone = UTC`) |
| Lệch đồng hồ Node ↔ PostgreSQL (rủi ro R5) | **~1 ms**, đo 5 lần |

⇒ Điều kiện tiếp nhận **đạt**; tiếp tục QA.

## 2. Feature Summary

**Feature:** Dynamic Appointment Rescheduling & Waiting List Management.
**Phần được bàn giao để QA:** coding task **T7b – Lazy-expiry tại các điểm chạm slot** (US-08).

Trước T7b, một đề xuất hàng chờ quá hạn 30 phút mà chủ của nó không mở app sẽ giữ slot **vô thời hạn**. Sau T7b, 4 endpoint có chạm tới slot sẽ đóng đề xuất quá hạn trước khi xử lý: 2 endpoint xem danh sách slot công khai, đặt lịch, và staff sửa slot. Sau khi đóng:
- còn người chờ thì slot được giữ cho **ứng viên kế tiếp** (AC-04);
- hết người chờ thì slot **trở lại công khai** (AC-06).

Không có endpoint mới, không đổi schema hay giao diện.

## 3. QA Scope

| Trong phạm vi | Ngoài phạm vi (lý do) |
| --- | --- |
| Hành vi mới của 4 endpoint: `GET /api/doctors/:id/slots`, `GET /api/slots/available`, `POST /api/appointments`, `PUT /api/slots/:id` khi có đề xuất **quá hạn** hoặc **còn hạn** | 8 endpoint hàng chờ, trừ khi được dùng để tạo dữ liệu hoặc quan sát kết quả. Đã có 19 test, không thuộc thay đổi của T7b |
| Chuỗi nghiệp vụ hết hạn: đóng → mời người kế tiếp → hết hạn tiếp → công khai | Ghi danh, đổi ưu tiên, rút khỏi hàng chờ (T3) |
| Hợp đồng của 4 endpoint không đổi: response shape, mã lỗi, phân quyền | UI: không thay đổi (handoff §2) — xem mục 9, OQ-QA-03 |
| Đồng thời và bất biến dữ liệu (K1 / CR-03) | Thông báo email/SMS (OQ-04 của spec) |
| Hiệu năng khi nhiều đề xuất quá hạn dồn lại (K2 / CR-04) | Chọn hình thức khám khi accept (OQ-01) |
| Audit `offer_expired` (BR-08) | Lỗi kế thừa HT-API-11 (`id` trong body ghi đè): chỉ ghi nhận, không kiểm thử sâu (K4) |
| Hết hạn **theo đồng hồ thật**, không chỉnh DB (rủi ro R5) | |

## 4. Components Under Test

| Thành phần | Vai trò trong T7b | Nguồn |
| --- | --- | --- |
| `doctors.routes.js` — `GET /doctors/:id/slots`, `GET /slots/available`, `PUT /slots/:id` | Điểm chạm 1 (BR-07a) và 3 (BR-07c) | api-specification §2 |
| `appointments.routes.js` — `POST /appointments` | Điểm chạm 2 (BR-07b) | api-specification §2 |
| `waitlistService.expireOverdueOffers`, `expireOverdueOfferForSlot`, `expireOfferIds` | Logic lazy-check, best-effort (CR-01) | coding-log §3 |
| `waitlistService.expireIfNeeded`, `processSlotFreedEvents` (tái dùng) | Đóng đề xuất và mời người kế tiếp | development-context §4 |
| `waitlistRepository.findExpiredPendingOfferIds` | Truy vấn đề xuất quá hạn (đã gộp, CR-02); cũng dùng cho `my-status` | review-report §4 |
| Bảng `waitlist_offers`, `waitlist_entries`, `waitlist_slot_events`, `waitlist_audit_log`, `slots`, `appointments` · index `one_active_offer_per_slot`, `one_active_appointment_per_slot` | Dữ liệu bị đổi; lớp phòng thủ cuối | spec §4 |

## 5. Critical Business Rules

| BR | Điều cần xác minh |
| --- | --- |
| **BR-05** | Hạn 30 phút (cấu hình được qua `WAITLIST_OFFER_TTL_MINUTES`); hết hạn phát hiện bằng **lazy-check**; không có tiến trình nền |
| **BR-07 (a, b, c)** | Slot **chỉ** bị ẩn / chặn đặt / chặn sửa khi đề xuất **còn hạn** |
| **BR-03** | Người kế tiếp được chọn đúng thứ hạng; bỏ qua người trùng giờ; không mời lại người vừa hết hạn cho chính slot đó; đúng chuyên khoa và bác sĩ yêu cầu |
| **BR-04** | Tối đa 1 đề xuất `dang_cho` trên mỗi slot, kể cả khi nhiều request chạy đồng thời |
| **BR-08** | Mỗi đề xuất hết hạn có **đúng 1** audit `offer_expired`, `actor = null`. Chỉ staff xem audit |
| HT-BR-05 (hệ thống cũ) | Một slot không bao giờ có 2 lịch hoạt động |

## 6. Acceptance Criteria to Verify

| AC | Nội dung cần xác minh trong phạm vi T7b |
| --- | --- |
| **AC-04** (Timeout) | Request **của người khác** chạm tới slot (Q-1 đã chốt ở development-context) → đề xuất quá hạn đóng; mục chờ của X về `dang_cho`; slot giữ cho người kế tiếp. Phản hồi muộn của X bị coi là hết hạn (Q35) |
| **AC-06** (hết ứng viên) | Slot hiện công khai và đặt được qua luồng thường |
| **AC-05 / US-15** (hồi quy) | Đề xuất **còn hạn** vẫn chặn staff sửa slot và chặn người khác đặt |
| **AC-07** (hồi quy) | Request không có quyền (401/403) **không** được gây side-effect hết hạn |
| **AC-08** (hồi quy) | `my-status` sau khi hết hạn vẫn không lộ `priority` |

## 7. Luồng nghiệp vụ và Integration Points ưu tiên

| # | Luồng / điểm tích hợp | Vì sao ưu tiên |
| :---: | --- | --- |
| F1 | Hủy lịch → Offer Engine → đề xuất cho X → **quá hạn** → người khác xem danh sách → đề xuất cho Y | Giá trị cốt lõi của T7b (AC-04) |
| F2 | Chuỗi nhiều bước: X hết hạn → Y hết hạn → hết ứng viên → công khai → đặt được | Kiểm tra outbox và Engine chạy lặp đúng |
| F3 | Đặt lịch trực tiếp trên slot có đề xuất quá hạn (còn hoặc hết người chờ) | Ranh giới BR-07b và Q-2 |
| F4 | Staff sửa slot có đề xuất quá hạn | BR-07c |
| I1 | Route → `waitlistService` (giao dịch riêng) → route → `appointmentService` / `slotService` (giao dịch chính) | Hai giao dịch nối tiếp: **khe đua CR-03** |
| I2 | `expireIfNeeded` → outbox → `processSlotFreedEvents` (`skip locked`) | Nhiều request cùng đóng một đề xuất |
| I3 | Đồng hồ Node (`expires_at` lúc tạo, so sánh trong `expireIfNeeded`) ↔ `now()` của PostgreSQL (lọc trong repository) | R5 |

## 8. High-Risk Areas

| Rủi ro | Mức | Nguồn | Hướng kiểm thử |
| --- | :---: | --- | --- |
| **K1 – khe đua** đặt trực tiếp chen giữa "đóng" và "mời" | **Cao** | review CR-03, handoff K1 | Integration đồng thời có tải; kiểm tra bất biến "không vừa có lịch vừa có đề xuất `dang_cho` trên một slot" |
| Đóng hai lần hoặc 2 đề xuất mới khi nhiều request song song | Cao | R2 | Integration đồng thời, đếm audit và đề xuất |
| Deadlock khi nhiều đề xuất trên **nhiều slot** cùng hết hạn | Trung bình | Constitution V | Integration song song trên nhiều slot |
| **K2 – hiệu năng** `GET` danh sách khi nhiều đề xuất quá hạn | Trung bình | CR-04 | Đo thời gian phản hồi (chưa có SLA, Log Q41) |
| Đổi hợp đồng endpoint cũ (shape, mã lỗi, phân quyền) | Trung bình | Constitution I | API testing |
| Side-effect khi request bị từ chối quyền | Trung bình | AC-07 | API testing |
| Hết hạn theo **đồng hồ thật** khác với giả lập bằng chỉnh DB | Thấp | R5; mọi test dev đều chỉnh `expires_at` | E2E dùng hạn thật (TTL 1 phút), không chạm DB |
| Màn staff không phản ánh trạng thái giữ slot | Thấp | Q-3, K3 | Quan sát |

## 9. Recommended Testing Strategy

| Loại | Đề xuất | Mục tiêu |
| --- | :---: | --- |
| **API Testing** | ✅ | Hợp đồng 4 endpoint: shape, mã lỗi, 401/403, lọc theo ngày, `type`; AC-04 về phía người giữ đề xuất (phản hồi muộn) |
| **Integration Testing** | ✅ | F1–F4, I1–I2 trên PostgreSQL thật: chuỗi nhiều bước, BR-03 sau khi hết hạn, đồng thời (K1, R2, deadlock), hiệu năng K2, audit |
| **End-to-End Testing** | ✅ (mức API, hộp đen) | Một hành trình người dùng hoàn chỉnh qua HTTP, trên server chạy thật bằng `npm start` với `WAITLIST_OFFER_TTL_MINUTES=1`: đăng nhập demo → ghi danh → hủy → **chờ hết hạn thật** → người khác xem và đặt. Không chỉnh DB |
| E2E qua trình duyệt (UI) | ❌ | T7b không đổi UI; các bước UI đã được thay bằng đúng các API mà UI gọi (`patient.js:69`, `staff.js:131`) — **Cần xác nhận** (OQ-QA-03) |

**Công cụ:** `node:test` + `fetch` + `pg` (cùng stack dự án, không thêm dependency). QA đặt test ở `tests/qa/`, tách khỏi `npm test` của Dev.

## 10. Open Questions

| # | Câu hỏi | Trạng thái |
| --- | --- | --- |
| OQ-QA-01 | Ngưỡng hiệu năng cho `GET` danh sách? Spec ghi "không có SLA bằng số" (Log Q41) | **Cần xác nhận**. QA đo và báo số liệu, không tự đặt ngưỡng đạt/không đạt |
| OQ-QA-02 | Khi **chính ứng viên kế tiếp** (Y) đặt trực tiếp slot vừa chuyển sang giữ cho Y, Y nhận 409 "Khung giờ đã được đặt". Đây là hành vi đúng hay lỗi trải nghiệm? | **Cần xác nhận** (PO). Spec BR-07b chặn mọi lượt đặt thường; không nêu ngoại lệ cho người giữ |
| OQ-QA-03 | Có bắt buộc E2E qua giao diện trình duyệt không? | **Cần xác nhận** → nhóm QA quyết ở mục 11 |
| OQ-QA-04 | K1 có tái hiện được không, và với tần suất nào? | Chưa biết; Dev đo được 0/40. Mục tiêu của Bước 2 |

## 11. Human Review

| Việc của nhóm (WB-3) | Kết quả |
| --- | --- |
| Review QA Context | ✅ Bản AI đầu tiên đưa cả 8 endpoint hàng chờ vào phạm vi → nhóm **cắt**, chỉ giữ 4 endpoint T7b thay đổi; các endpoint khác chỉ dùng để tạo dữ liệu hoặc quan sát |
| Xác nhận phạm vi và rủi ro ưu tiên | ✅ Ưu tiên 1: **K1** (đồng thời). Ưu tiên 2: hợp đồng endpoint cũ. Ưu tiên 3: K2. Nhóm **bổ sung** rủi ro "hết hạn theo đồng hồ thật": toàn bộ test của Dev đều chỉnh `expires_at` trên DB, chưa test nào để thời gian trôi thật |
| Lựa chọn loại kiểm thử | ☑ **API Testing** · ☑ **Integration Testing** · ☑ **End-to-End (mức API, TTL thật)**. ☐ E2E UI: **không làm** (OQ-QA-03), vì T7b không đổi UI; ghi vào "chưa kiểm thử" |
| Người duyệt · ngày | Nhóm QA (QA Lead) · 2026-12-09 |
