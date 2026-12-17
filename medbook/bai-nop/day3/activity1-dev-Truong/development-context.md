# Development Context — T6 · Bệnh nhân chấp nhận đề xuất

> **Bước WB-3:** Activity 1 · Bước 1 — Xây dựng Development Context
> **Ngày:** 2026-12-02 · **Trạng thái:** AI soạn — **Human đã review và phê duyệt** (mục 9, 11)
> **Nguyên tắc:** chỉ đưa thông tin liên quan trực tiếp tới T6; chỗ thiếu căn cứ ghi **Cần xác nhận**.

| | |
| --- | --- |
| **Task ID** | T6 |
| **Task name** | Bệnh nhân chấp nhận đề xuất khung giờ |
| **Task objective** | Chấp nhận đề xuất hợp lệ ⇒ một giao dịch tạo lịch, khóa slot, đóng đề xuất và mục chờ; mọi trường hợp không hợp lệ ⇒ lỗi rõ ràng, không đổi dữ liệu |
| **Related User Story** | US-07 |

**Input đã dùng:** `bai-nop/day2/requirement-context/{UserStories, AcceptanceCriteria, BusinessRules}.md` · `bai-nop/day2/design-context/{03-ArchitectureDecision, 04-ArchitectureBlueprint, 05-ArchitectureDesignReview}.md` · `context/boi-canh-chung/{02, 04, 05, 07, 10}` · mã nguồn `src/`.

---

## 1. Requirement, User Story và Acceptance Criteria

| Thông tin | Liên hệ với T6 | Cách dùng | Căn cứ |
| --- | --- | --- | --- |
| US-07 | Story chính của task | Định nghĩa "xong" | UserStories.md |
| AC-07.1 Happy | Kết quả khi chấp nhận thành công | Test hành vi chính | AcceptanceCriteria.md §4 |
| AC-07.2 Staff xác nhận như lịch thường | Lịch sinh ra phải đi được luồng xác nhận cũ | Tái sử dụng HT-API-15, không viết mới | AC-07.2 |
| AC-07.3 Hình thức khám | Giá trị `type` của lịch | **Cần xác nhận (Q-09)** — đang theo DC-04: `type` bắt buộc trong body | AC-07.3, DC-04 §4 |
| AC-07.4 / 07.5 / 07.6 | Không phải chủ (403) · sai vai trò (403) · không tồn tại (404) | Kiểm ở service và route | AC-07.4..6 |
| AC-07.7 Hết hạn | Chấp nhận sau hạn ⇒ 409, kể cả khi worker chưa chạy | So `expires_at` với giờ CSDL trong giao dịch | AC-07.7, DC-05 §5.1 |
| AC-07.8 Đã từ chối | 409 *"Đề xuất không còn hiệu lực"* | Kiểm trạng thái | AC-07.8 |
| AC-07.9 / 07.10 Đồng thời | Đúng một lịch, không lỗi 500 | Khóa dòng + chỉ mục duy nhất | AC-07.9, 07.10 |
| AC-07.11 Slot đã mất | 409 *"Khung giờ đã được đặt"* | Kiểm `slots.status` sau khi khóa | AC-07.11, Q-17(b) |
| AC-07.12 Trùng giờ phát sinh sau | **Cần xác nhận (Q-15/16)** — không hiện thực trong T6 | Ghi là việc còn lại | AC-07.12 |

## 2. Business Rules cần hiện thực

| BR | Nội dung | Hiện thực trong T6 |
| --- | --- | --- |
| **BR-09** | Chấp nhận ⇒ lịch *đã đặt (chờ xác nhận)*, slot *đã đặt*, mục chờ *đã xếp lịch* | Các bước ghi trong giao dịch |
| **BR-10** | Chỉ chấp nhận khi: thuộc người gửi · đang chờ · chưa hết hạn · slot còn trống | 4 kiểm tra trước khi ghi |
| **BR-14(a)** | Bệnh nhân chỉ phản hồi đề xuất của chính mình — kiểm ở tầng service | `assertOwner` |
| **BR-15** | Không đổi hành vi endpoint cũ | Chỉ **thêm** endpoint |
| **BR-17** | Slot mất khả dụng khi đề xuất đang chờ ⇒ theo **Q-17(b)**: không giữ chỗ, chấp nhận bị từ chối | Kiểm slot sau khi khóa |
| HT-BR-07 | Một slot tối đa một lịch hoạt động | Dựa vào chỉ mục `one_active_appointment_per_slot` làm lớp cuối |
| SR-04 / Q-28 | Một mục chờ không ra hai lịch | **Cần xác nhận** — đang theo DC-05: vô hiệu các đề xuất khác của mục chờ trong cùng giao dịch |

## 3. Module, màn hình, UI component

| Thành phần | Liên hệ | Thay đổi |
| --- | --- | --- |
| Màn hình Bệnh nhân (`public/index.html`, panel mới *"Đề xuất từ danh sách chờ"*) | Nơi bệnh nhân bấm *Chấp nhận* | Mới: panel + `#myOffers` |
| `public/js/views/patient.js` | Vẽ thẻ đề xuất, gọi API | Mới: `acceptOffer(id)`, chọn hình thức khám |
| `public/js/api.js` → `api()` | Gửi header `X-Demo-User-Id`, ném lỗi thành toast | **Tái sử dụng** |
| `public/js/ui.js` → `renderRail`, `onClick` | Hiển thị theo trục thời gian, bắt lỗi API | **Tái sử dụng** |

## 4. Service, API, utility

| Thành phần | Liên hệ | Cách dùng | Căn cứ |
| --- | --- | --- | --- |
| `POST /api/offers/:id/accept` (API-06) | Endpoint của T6 | **Mới**, `requireRole("patient")`, trả **201** lịch hẹn | DC-04 §4 |
| `offerService.acceptOffer` | Nghiệp vụ chính | **Mới** | DC-04 §1 CMP-03 |
| `slotRepository.findForUpdate`, `updateStatus` | Khóa và đổi trạng thái slot | **Tái sử dụng** (`slotRepository.js:64, 72`) | ADR-004 |
| `appointmentRepository.create`, `findDetailedById` | Tạo lịch, trả lịch đầy đủ | **Tái sử dụng** (`appointmentRepository.js:51, 31`) | HT-BR-06 |
| `demoAuth`, `requireRole` | Xác thực, phân vai | **Tái sử dụng** | HT-BR-02, 03 |
| `utils/validate.required`, `toInt` | Kiểm tham số | **Tái sử dụng** | Quy ước dự án |
| `errors.httpError` | Lỗi có mã HTTP | **Tái sử dụng** | — |
| `errors.mapDatabaseError` | Đổi lỗi pg (trùng chỉ mục, deadlock) sang 409 tiếng Việt | **Mới** — không lộ SQL (HT-GAP-06) | `10-nguyen-tac` ràng buộc kỹ thuật |
| `waitlistRules.responseBlocker`, `isValidAppointmentType` | Luật BR-10, Q-09 dạng hàm thuần | **Mới** | Nguyên tắc VI |

**Không được dùng:** gọi `appointmentService.bookAppointment` từ `offerService`, vì service không gọi service (nguyên tắc III). Thay vào đó dùng lại **repository** và **mẫu giao dịch** của nó.

## 5. Data entity, DTO, trạng thái

| Entity | Trường liên quan | Trạng thái trước → sau | Căn cứ |
| --- | --- | --- | --- |
| `slot_offers` (mới, T1) | `status`, `expires_at`, `responded_at`, `appointment_id`, `waitlist_entry_id` | `pending → accepted` | DC-04 §3 ENT-02 |
| `waitlist_entries` (mới, T1) | `status`, `patient_id` | `waiting → scheduled` | ENT-01 |
| `slots` (có sẵn) | `status` | `available → booked` | HT-ENT-05 |
| `appointments` (có sẵn) | `patient_id, slot_id, status, type` | mới: `booked` | HT-ENT-06 |

**Request DTO:** `{ "type": "in_person" | "online" }`. **Response DTO:** `{ data: Appointment }`, cùng hình dạng với HT-API-12 (`id, patientId, patientName, slotId, status, type, doctorName, date, startTime, …`).

## 6. File code hiện có cần xem

| File | Vì sao |
| --- | --- |
| `src/services/appointmentService.js:7-35` (`bookAppointment`) | **Mẫu giao dịch** chuẩn của dự án: `begin → khóa dòng → kiểm → ghi → commit/rollback → release` |
| `src/repositories/slotRepository.js:64-74` | Hàm khóa / đổi trạng thái slot dùng lại |
| `src/repositories/appointmentRepository.js:51-59` | Tạo lịch trong giao dịch |
| `src/routes/appointments.routes.js` | Mẫu route: `demoAuth`, `requireRole`, `try/next(error)`, `{ data }` |
| `tests/api.test.js:178-189` | Mẫu test đồng thời |
| `src/db/migrate.js:53-55` | Chỉ mục `one_active_appointment_per_slot` |

## 7. Coding conventions và technical constraints

| Ràng buộc | Áp dụng cụ thể cho T6 | Nguồn |
| --- | --- | --- |
| I. Không phá hợp đồng | Chỉ thêm `POST /api/offers/:id/accept`; 14 test cũ phải xanh | `10-nguyen-tac` |
| II. Không thêm dependency | Chỉ `express`, `pg` | |
| III. Phân lớp | Route không SQL; service không gọi service; repository không chứa luật | |
| IV. SQL tham số hóa | Mọi giá trị qua `$1, $2…` | |
| V. Đồng thời | Một giao dịch; khóa **slot → đề xuất → mục chờ**; cập nhật có điều kiện `where status = …`; chỉ mục duy nhất là lớp cuối | DC-04 §1 |
| VI. Luật có mã | Mỗi kiểm tra trỏ về BR | |
| VIII. Test từ AC | Mỗi AC có test; có test đồng thời | |
| Kỹ thuật | Lỗi tiếng Việt, không lộ SQL; kiểm sở hữu ở service (auth demo giả mạo được, HT-GAP-12); không ghép `...req.body` (HT-GAP-07) | |
| Quy ước code | CommonJS · SQL chữ thường · alias camelCase trong SQL · `module.exports` cuối file · chú thích chỉ nói *vì sao* | `07-phi-chuc-nang` §8 |
| Phản hồi | Thành công `{ data }`, tạo mới **201**; lỗi `{ error: "<tiếng Việt>" }` | `05-api` §1 |

## 8. Dependencies và technical risks

| Mục | Ảnh hưởng | Xử lý dự kiến |
| --- | --- | --- |
| Phụ thuộc T1, T2, T3 | Không có bảng và repository thì T6 không chạy | Làm trước trong cùng đợt |
| Phụ thuộc T4/T5 để có dữ liệu thử | Test cần đề xuất có thật | Test gọi `offerEngine.runOnce()` trực tiếp |
| Đồng thời với đặt trực tiếp | Hai lịch trên một slot | Khóa slot trước; chỉ mục duy nhất ⇒ 409 |
| Đồng thời với worker hết hạn | Chấp nhận đúng lúc hết hạn | So `expires_at` trong giao dịch; worker cập nhật có điều kiện `pending` |
| Deadlock với *gỡ mục chờ* | Thứ tự khóa khác nhau | Lỗi `40P01` ⇒ 409 *"Hệ thống đang bận"* — **rủi ro chấp nhận** |
| Múi giờ (HT-GAP-23) | Không ảnh hưởng T6 (hạn lưu `timestamptz`, so bằng `now()` của CSDL) | — |
| Test song song cùng CSDL | Deadlock giữa các file test | `--test-concurrency=1` (Node ≥ 20.10) |

## 9. Assumptions và câu hỏi cần Human xác nhận

| # | Nội dung | Quyết định của nhóm (2026-12-02) |
| --- | --- | --- |
| A1 | Kiến trúc Option C | ✅ **Xác nhận** |
| A2 | Q-17(b) không giữ chỗ | ✅ **Xác nhận** — rủi ro được chấp nhận, ghi ở handoff |
| A3 | Q-09: `type` bắt buộc khi chấp nhận; lịch tạo ở `booked` | ✅ **Xác nhận** |
| A4 | Q-27: lần chấp nhận thứ hai trả 409 *"Đề xuất không còn hiệu lực"* | ✅ **Xác nhận** — giữ đơn giản; giao diện tải lại ngay sau 409 (CR-07) |
| A5 | Q-28: chấp nhận một ⇒ vô hiệu các đề xuất khác của cùng mục chờ | ✅ **Xác nhận** |
| A6 | AC-07.12 trùng giờ phát sinh sau khi nhận đề xuất | ✏️ **Đổi:** phải hiện thực — chấp nhận bị từ chối 409 *"Bạn đã có lịch hẹn trùng giờ"* (Q-15); luồng đặt trực tiếp giữ nguyên (Q-16). Làm ở CR-01 |
| A7 | Câu chữ lỗi mới (thêm *"Bạn đã có lịch hẹn trùng giờ"*) | ✅ **Xác nhận** |

## 10. Chiến lược coding (để Human phê duyệt)

1. Route mỏng: lấy `req.params.id`, `req.user`, `req.body.type` → service → `201 { data }`.
2. Service: kiểm `type` → đọc nhanh đề xuất (404) → mở giao dịch → **khóa slot → khóa đề xuất** → chủ sở hữu (403) → `responseBlocker` (409) → slot còn trống (409) → mục chờ `waiting → scheduled` có điều kiện (409) → slot `booked` → tạo lịch → đề xuất `accepted` → vô hiệu đề xuất khác của mục chờ và ghi sự kiện → commit.
3. Lỗi trong giao dịch ⇒ rollback ⇒ `mapDatabaseError` (trùng chỉ mục ⇒ 409 *"Khung giờ đã được đặt"*).

## 11. Human Review

- [x] Context bám đúng T6
- [x] Không có thông tin thừa làm context quá rộng
- [x] US, AC, BR liên quan đầy đủ — *bổ sung:* AC-07.12 chuyển từ "không hiện thực" sang **phải hiện thực** (A6)
- [x] Module, UI, service, API đúng
- [x] Ưu tiên tái sử dụng hợp lý — dùng lại repository và mẫu giao dịch, **không** gọi `bookAppointment`
- [x] Entity, DTO, trạng thái nhất quán với BR và API contract
- [x] Không đề xuất thay đổi ngoài phạm vi T6
- [x] Convention phù hợp code hiện tại
- [x] Dependency và rủi ro đã nhận diện
- [x] Giả định A1–A7 đã được xác nhận hoặc ghi nhận
- [x] Thông tin thiếu đã đánh dấu
- [x] Đủ để chuyển sang coding

**Phê duyệt chiến lược coding (§10), thêm bước kiểm trùng giờ sau bước kiểm slot:** Approved — Nhóm [tên Tech Lead] — 2026-12-02
