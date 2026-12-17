# Development Context — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 1 · **Bước 1 — Xây dựng Development Context**
> **Ngày:** 2026-12-08 · **Vai AI:** Senior Full-Stack Software Engineer · **Trạng thái:** ✅ Human đã review (mục 11)
> **Input:** task-plan.md (T7b) · `spec/waitlist-feature.md` · `bai-nop/day2/activity1-prioritized-requirements-package/` (03, 04, 02-Log) · `04-architecture-blueprint.md` · mã nguồn `src/` · `doc/adr/006-layered-architecture.md` · `.specify/memory/constitution.md` · `context/boi-canh-chung/`

## 0. Prompt đã dùng

> Bạn là một Senior Full-Stack Software Engineer chuẩn bị hiện thực hóa một coding task của chức năng Dynamic Appointment Rescheduling & Waiting List Management trên hệ thống MedBook.
> **Coding task** — Task ID: T7b · Task name: Lazy-expiry tại các điểm chạm slot · Task objective: khi có request chạm tới một slot (xem danh sách slot trống công khai, đặt lịch, staff sửa slot), đóng đề xuất quá hạn của slot đó trước khi xử lý, rồi chuyển cho ứng viên kế tiếp; không thêm tiến trình nền · Related User Story: US-08.
> Dựa trên AI-Ready Specification Package, Architecture Blueprint, Existing Source Code, Existing APIs, Existing Data Model, Coding Standards, hãy xây dựng Task Context cho coding task trên. Không sinh mã nguồn và không lập kế hoạch coding ở bước này. Chỉ truy xuất và trình bày những thông tin liên quan trực tiếp đến task (…). Với mỗi nội dung, chỉ rõ: thông tin/thành phần liên quan · mối liên hệ với task · cách dự kiến sử dụng / tái sử dụng / thay đổi · căn cứ. Không tự tạo thêm BR, API contract hoặc giả định mới. Nội dung chưa có đủ căn cứ phải đánh dấu **Cần xác nhận**.

## 1. Requirement, User Story và Acceptance Criteria

| Thông tin | Liên hệ với T7b | Cách sử dụng | Căn cứ |
| --- | --- | --- | --- |
| **US-08** — hệ thống tự chuyển đề xuất sang ứng viên kế tiếp khi bị từ chối **hoặc hết hạn** | Nhánh "hết hạn" chỉ chạy khi chính chủ đề xuất gọi lại. Đề xuất bị bỏ quên thì không bao giờ chuyển | User Story chính của task | `03-user-story-backlog.md` dòng 35 |
| **AC-04 (Timeout)** — *Given* đề xuất đã quá 30 phút (giờ server/UTC). *When* "có một request liên quan tới đề xuất đó" (lazy-check). *Then* đề xuất đóng lại; mục chờ của X về "đang chờ"; **slot thôi giữ cho X**, chuyển sang giữ cho ứng viên kế tiếp; nếu hết ứng viên thì theo AC-06 | Ví dụ trong AC chỉ nêu "X mở lại app / X phản hồi muộn". T7b mở rộng *request liên quan* thêm 3 điểm chạm slot. **Cần xác nhận (Q-1)** | AC này là kết quả quan sát được mà test phải chứng minh | `04-acceptance-criteria.md` AC-04 |
| **AC-06** — không còn ứng viên thì slot thôi giữ riêng, **hiện lại công khai và đặt được** qua luồng thường | Kết quả mong muốn khi slot của đề xuất quá hạn không còn ai chờ | Test: hết ứng viên thì slot hiện trong `GET /doctors/:id/slots` và `POST /appointments` trả 201 | AC-06 |
| **US-15 / AC-05** — staff không sửa được slot **đang** giữ riêng | Giữ slot chỉ hợp lệ khi đề xuất còn hạn. Quá hạn thì staff phải sửa được | Không đổi luật 409; chỉ đảm bảo đề xuất quá hạn không còn được coi là "đang giữ" | US-15, AC-05, Log Q26 |

## 2. Business Rules cần hiện thực

| BR | Nội dung liên quan | Cách hiện thực trong T7b | Căn cứ |
| --- | --- | --- | --- |
| **BR-05** | Hạn 30 phút theo giờ server/UTC. Hết hạn phát hiện bằng **lazy-check** khi có request chạm tới đề xuất; **không** cron hay tiến trình nền | Thêm điểm chạm lazy-check; tái dùng nguyên `expireIfNeeded` (so `expires_at` với `new Date()`). Không thêm timer | spec §2 BR-05 · Log Q3, Q29, Q30 |
| **BR-07 (a, b, c)** | Slot bị ẩn, không đặt được, không sửa được **trong suốt thời gian** đề xuất `dang_cho` | Trước khi áp BR-07 ở 3 điểm chạm, phải đóng đề xuất đã quá hạn để BR-07 chỉ chặn đề xuất còn hạn. **Không sửa** câu kiểm tra BR-07 hiện có | spec §2 BR-07 · Log Q21, Q26 |
| BR-03 (tái dùng) | Xếp hạng ứng viên kế tiếp, loại người trùng giờ, không mời lại người đã có đề xuất cho chính slot đó | Không đổi; được gọi qua `processSlotFreedEvents` sau khi đóng đề xuất | spec §2 BR-03 |
| BR-08 (tái dùng) | Mọi đề xuất hết hạn phải có audit log | Không đổi; `expireIfNeeded` đã ghi `offer_expired` với `actor_user_id = null` (hệ thống) | spec §2 BR-08 |
| BR-01 (ràng buộc) | Offer Engine chỉ kích hoạt khi slot chuyển sang `available` | Đề xuất hết hạn đi qua outbox `waitlist_slot_events` như từ chối hoặc rút; không tạo cơ chế kích hoạt mới | spec §2 BR-01 · `expireIfNeeded` hiện có |

## 3. Module, màn hình, UI component liên quan

| Thành phần | Liên hệ | Thay đổi? | Căn cứ |
| --- | --- | --- | --- |
| Patient — danh sách slot theo bác sĩ (`public/js/views/patient.js:69` gọi `GET /api/doctors/:id/slots`) | Nơi bệnh nhân khác "nhìn thấy" slot. Hiện slot giữ bởi đề xuất quá hạn bị ẩn mãi | **Không đổi UI**: hợp đồng API giữ nguyên, chỉ dữ liệu trả về đúng hơn | Constitution I |
| Patient — nút *Đặt lịch* (`POST /api/appointments`) | Điểm chạm BR-07b | Không đổi UI | — |
| Staff — *Lịch làm việc* (`public/js/views/staff.js:131` gọi `PUT /api/slots/:id`) | Điểm chạm BR-07c | Không đổi UI | — |
| Patient — thẻ đề xuất có đếm ngược (`views/waitlist.js`) | Đã có lazy-check qua `my-status` | Ngoài phạm vi | — |

## 4. Service, API, utility tái sử dụng hoặc cần thay đổi

| Thành phần | Vị trí | Dự kiến | Căn cứ |
| --- | --- | --- | --- |
| `waitlistService.expireIfNeeded(offerId)` | `src/services/waitlistService.js:186` | **Tái dùng nguyên**. Hàm tự mở giao dịch, khóa entry rồi offer, kiểm tra lại `dang_cho` và quá hạn, đổi `het_han`, ghi audit và outbox, rồi gọi `processSlotFreedEvents`. Gọi lặp an toàn (idempotent) | BR-05, BR-08 |
| `waitlistService.processSlotFreedEvents()` | `waitlistService.js:342` | Tái dùng gián tiếp: chọn ứng viên kế tiếp và tạo đề xuất mới (AC-04), hoặc không làm gì (AC-06) | Option C |
| `waitlistService.myStatus` | `waitlistService.js:161` | **Mẫu tham chiếu**: tìm id đề xuất quá hạn rồi gọi `expireIfNeeded` từng cái. Cần một hàm service tương tự nhưng lọc theo slot hoặc toàn cục | — |
| `waitlistRepository.findExpiredPendingOfferIdsByPatient` | `waitlistRepository.js:116` | Mẫu SQL (`status = 'dang_cho' and expires_at < now()`). Cần truy vấn tương tự **theo slot** hoặc **toàn bộ** | Constitution IV |
| Route `POST /appointments/:id/cancel`, `PUT /slots/:id` | `appointments.routes.js`, `doctors.routes.js` | **Mẫu tham chiếu**: route gọi thêm `waitlistService.*` ngoài giao dịch của service chính. Spec §5 cho phép rõ cách này | spec §5 "endpoint hiện có được extend" |
| `GET /api/slots/available`, `GET /api/doctors/:id/slots` | `doctors.routes.js` (route gọi thẳng `slotRepository`) | **Cần thay đổi** (điểm chạm 1). Hợp đồng không đổi | BR-07a |
| `POST /api/appointments` → `appointmentService.bookAppointment` | `appointments.routes.js`, `appointmentService.js:8` | **Cần thay đổi** (điểm chạm 2). Không sửa giao dịch đặt lịch; BR-07b giữ nguyên | BR-07b, HT-BR-05 |
| `PUT /api/slots/:id` → `slotService.updateSlot` | `doctors.routes.js`, `slotService.js:35` | **Cần thay đổi** (điểm chạm 3). Không sửa giao dịch sửa slot | BR-07c |
| `validate.toInt` | `src/utils/validate.js` | Tái dùng để chuẩn hóa `slotId` từ body/params | — |

## 5. Data entity, DTO, trạng thái dữ liệu

| Entity / trạng thái | Liên hệ | Thay đổi? | Căn cứ |
| --- | --- | --- | --- |
| `waitlist_offers.status`: `dang_cho → het_han` | Chuyển trạng thái mà T7b kích hoạt thêm | Không đổi schema. Chuyển trạng thái qua `updateOfferStatus` có khóa dòng | spec §4 |
| `waitlist_offers.expires_at` (timestamptz) | Điều kiện quá hạn | Không đổi | BR-05 |
| Index `one_active_offer_per_slot` (partial unique theo `slot_id`, `status = 'dang_cho'`) | Mỗi slot có tối đa 1 đề xuất `dang_cho`, nên lọc theo slot trả tối đa 1 dòng và dùng được index | Không đổi | BR-04, NFR-4 |
| `waitlist_entries.status` → `dang_cho` | AC-04: mục của X trở lại "đang chờ" | Không đổi (đã có trong `expireIfNeeded`) | AC-04 |
| `waitlist_slot_events` (outbox) | Mỗi đề xuất hết hạn sinh 1 event | Không đổi | Option C |
| `waitlist_audit_log` action `offer_expired` | Truy vết | Không đổi | BR-08 |
| `slots.status` | **Không** đổi khi hết hạn: slot vẫn `available`, chỉ thôi bị giữ | Không đổi | Log Q21 |
| DTO response 3 endpoint | Giữ nguyên hình dạng: `{ data: [slot…] }`, `{ data: appointment }`, `{ data: slot }`; lỗi `{ error }` | **Không đổi** | Constitution I |

## 6. Source code hiện có cần xem xét

`src/services/waitlistService.js` (expireIfNeeded, myStatus, processSlotFreedEvents) · `src/repositories/waitlistRepository.js` (findExpiredPendingOfferIdsByPatient, findActiveOfferBySlot) · `src/repositories/slotRepository.js` (`NOT_HELD_FOR_WAITLIST_OFFER`, listAvailable, listAvailableByDoctor) · `src/services/appointmentService.js` (bookAppointment) · `src/services/slotService.js` (updateSlot) · `src/routes/doctors.routes.js` · `src/routes/appointments.routes.js` · `tests/waitlist.test.js` (helper `backdateOffer`, AC-04, AC-05) · `tests/api.test.js` (14 test hợp đồng cũ phải xanh).

## 7. Coding conventions và technical constraints

| Quy ước / ràng buộc | Áp dụng cho T7b | Nguồn |
| --- | --- | --- |
| Route → Service → Repository; **service không gọi service khác** | Không được gọi `waitlistService` từ trong `appointmentService` hay `slotService`. Phối hợp ở **route** như spec §5 đã làm với `processSlotFreedEvents` | Constitution III · ADR-006 |
| Luật nghiệp vụ không nằm trong repository | Điều kiện "quá hạn thì đóng" thuộc service; repository chỉ trả danh sách id | Constitution III |
| SQL tham số hóa `$1…`, alias camelCase | Truy vấn mới phải tham số hóa | Constitution IV |
| Đổi trạng thái: giao dịch, `for update`, thứ tự khóa cố định entry → offer | Tái dùng `expireIfNeeded`, không viết luồng khóa mới | Constitution V |
| Không thêm dependency runtime, không cron, queue hay timer | Chỉ lazy-check theo request | Constitution II · BR-05 · NFR-2 |
| Không đổi path, response hay mã lỗi của endpoint cũ | Chỉ thêm side-effect | Constitution I · NFR-1 |
| Lỗi tiếng Việt, không lộ SQL | Không thêm thông báo lỗi mới | Constitution "Ràng buộc bổ sung" |
| Test bám AC, ghi mã AC trong tên test; luồng chạm unique index phải có test đồng thời | Test mới mang nhãn AC-04 / AC-06 / BR-07; có test đồng thời | Constitution VIII |
| ESLint (`eslint:recommended`, `semi`, `no-unused-vars`); test bằng `node --test`, chạy tuần tự trên PostgreSQL thật, không mock | — | `.eslintrc.json`, `package.json` |

## 8. Dependencies và technical risks

| # | Rủi ro | Ảnh hưởng | Căn cứ |
| :---: | --- | --- | --- |
| R1 | **Request GET sinh thao tác ghi**: hai endpoint danh sách vốn chỉ đọc, nay có thể ghi (đóng đề xuất, tạo đề xuất mới) | Lỗi ở bước ghi có thể làm hỏng một request đọc | Tiền lệ: `my-status` đã làm vậy (BR-05) |
| R2 | **Đồng thời**: nhiều request cùng đóng một đề xuất | Đóng hai lần, hoặc hai đề xuất mới cho cùng slot | Đã được che bởi `expireIfNeeded` (khóa và kiểm tra lại), `skip locked` và index C-1 — **cần test chứng minh** |
| R3 | **Hiệu năng danh sách công khai**: thêm một truy vấn tìm đề xuất quá hạn trước mỗi lần liệt kê | Tăng độ trễ | NFR-4 |
| R4 | **Đổi hành vi quan sát được**: slot trước đây bị ẩn mãi, nay hiện lại, hoặc chuyển sang người kế tiếp | Đúng theo AC-04/06, nhưng là thay đổi hành vi endpoint cũ | Constitution I cho phép thêm side-effect |
| R5 | **Múi giờ**: so sánh hạn dùng `new Date()` của Node và `now()` của PostgreSQL | Lệch đồng hồ giữa hai máy làm lệch vài giây | Log Q30, HT-GAP-23 — rủi ro kế thừa, không mới |
| D1 | Phụ thuộc T4, T5, T6 (đã có, 33/33 test pass ngày 2026-12-08) | — | task-plan §4 |

## 9. Assumptions, thông tin còn thiếu, câu hỏi cho Human

| # | Nội dung | Trạng thái |
| :---: | --- | --- |
| Q-1 | "Request liên quan tới đề xuất" (AC-04) có bao gồm request của **người khác** chạm tới **slot** của đề xuất không (xem danh sách, đặt slot, staff sửa slot)? | **Cần xác nhận** → nhóm (vai Medical Staff/PO) **xác nhận CÓ**, 2026-12-08 (mục 11) |
| Q-2 | Khi bệnh nhân B đặt trực tiếp một slot có đề xuất quá hạn mà **còn ứng viên kế tiếp** trong hàng chờ: slot về tay B, hay được giữ cho ứng viên kế tiếp (B nhận 409)? | **Cần xác nhận**. AC-04 ghi "quay lại được giữ cho ứng viên kế tiếp" → nhóm **chọn giữ cho ứng viên kế tiếp** |
| Q-3 | Màn hình staff `GET /slots` và `GET /waitlist/entries` có cần lazy-check không? | **Cần xác nhận** → nhóm: **ngoài phạm vi T7b**. Hai màn này không chặn thao tác nào; staff sửa slot đã đi qua điểm chạm 3. Ghi TECH DEBT |
| Q-4 | Có cần giới hạn số đề xuất đóng trong một request đọc? | Spec không nêu → **không giới hạn**; ghi rủi ro R3 |
| — | **Thông tin còn thiếu:** spec không có ngưỡng hiệu năng bằng số cho `GET` danh sách (Log Q41: "không có SLA bằng số") | Không suy đoán ngưỡng |

## 10. Những gì AI KHÔNG đưa vào context (đã cố ý loại)

UI hàng chờ của staff, OQ-01 (chọn hình thức khám), OQ-05 (nhiều dòng trong my-status), luồng ghi danh và đổi ưu tiên, audit log UI. Lý do: không liên quan trực tiếp tới T7b.

## 11. Human Review

| Câu hỏi review (WB-3) | Kết luận |
| --- | --- |
| Task Context có bám đúng coding task không? | ✅ Chỉ xoay quanh 3 điểm chạm, BR-05/07 và AC-04/06 |
| Có thông tin không liên quan hoặc làm context quá rộng không? | Bản AI đầu tiên có liệt kê cả 8 endpoint hàng chờ → nhóm **yêu cầu cắt**, chỉ giữ các endpoint liên quan (mục 4) |
| US, AC, BR đã đủ chưa? | ✅ Bổ sung AC-06 (AI bỏ sót ở bản đầu) |
| Module, UI, service, API đúng chưa? | ✅ Đã kiểm tra số dòng trong code |
| Thành phần hiện có được ưu tiên tái dùng hợp lý không? | ✅ Tái dùng nguyên `expireIfNeeded` và `processSlotFreedEvents`; không viết luồng khóa mới |
| Data entity, DTO, trạng thái nhất quán với BR và API Contract không? | ✅ Không đổi schema hay response |
| AI có đề xuất thay đổi vượt phạm vi không? | ⚠️ AI gợi ý **sửa luôn `NOT_HELD_FOR_WAITLIST_OFFER` thành `expires_at > now()`** → nhóm **từ chối**. Cách này chỉ che slot ở danh sách; đề xuất cũ vẫn `dang_cho` nên index C-1 chặn tạo đề xuất mới và người kế tiếp không bao giờ được mời. Như vậy vi phạm AC-04 |
| Conventions và constraints phù hợp code hiện tại không? | ✅ Nhóm xác nhận: gọi `waitlistService` ở route đi theo **mẫu đã được spec §5 chấp nhận**, không phải service gọi service |
| Dependencies và technical risks quan trọng đã nhận diện chưa? | ✅ R1–R5; R2 bắt buộc có test đồng thời |
| Có assumption AI tự tạo mà chưa xác nhận không? | Q-1, Q-2, Q-3 đã được nhóm trả lời ở mục 9; Q-4 giữ nguyên, ghi là rủi ro |
| Câu hỏi mở đã được đánh dấu rõ chưa? | ✅ |
| Đủ để chuyển sang coding chưa? | ✅ **Duyệt** — nhóm, 2026-12-08 |
