# Architecture Blueprint — Dynamic Appointment Rescheduling & Waiting List Management

> **Vai trò:** Software Architect.
> **Activity 2 — Bước 4.** Input: Architecture Decision — **Option C: Outbox nội bộ + xử lý đồng bộ ngay sau** (`10-architecture-decision.md`).
> **Quy ước:** Ưu tiên Reuse → Extend → New. Không tạo entity/state mới nếu không cần thiết. Mọi quyết định thiết kế quan trọng trích dẫn Requirement/AC/Business Rule. Thiếu căn cứ → **[Cần xác nhận]**.

---

## 1. Structural View

| Component | Reuse/New/Extend | Responsibility | Requirement liên quan |
|---|:---:|---|---|
| `appointmentService.js` (`cancelAppointment`) | **Extend** | Giữ nguyên hành vi hủy lịch (F-2); thêm 1 câu `insert` vào `waitlist_slot_events` trong **cùng giao dịch hiện có**, ngay sau khi slot chuyển `available` | US-07, US-08 · Log Q29 · Architecture Decision §6 |
| `appointmentService.js` (`bookAppointment`) | **Extend** | Thêm điều kiện: nếu slot đang có `waitlist_offers.status='dang_cho'`, trả 409 (tái dùng thông báo "Khung giờ đã được đặt" hiện có) — chặn đặt lịch thường trong lúc slot bị giữ riêng | AC-05 · Log Q21 |
| `slotService.js` (`updateSlot`, nhánh mở lại `available`) | **Extend** | (a) Vá HT-GAP-10: bọc nhánh kiểm tra + ghi vào một giao dịch (`begin` → khóa dòng slot → kiểm tra không có lịch hoạt động → ghi → `commit`); (b) trong cùng giao dịch, `insert` vào `waitlist_slot_events`; (c) chặn mọi `PUT` lên slot đang có `waitlist_offers.status='dang_cho'` → trả 409 mới "Slot đang được giữ cho một đề xuất danh sách chờ" | US-07, US-08, **US-15** · HT-GAP-10 · Log Q26, Q29 |
| `slotRepository.js` (`listAvailable`, `listAvailableByDoctor`) | **Extend** | Thêm `and not exists (select 1 from waitlist_offers o where o.slot_id = s.id and o.status = 'dang_cho')` vào câu chọn hiện có | Log Q21 · AC-06 |
| **`waitlistService.js`** | **New** | Toàn bộ nghiệp vụ waitlist: ghi danh/rút (US-01, US-02, US-11, US-14), đổi mức ưu tiên (US-09), xử lý outbox (`processSlotFreedEvents` — xếp hạng BR-05, tạo offer, giữ slot), accept/reject (US-05, US-06 — tái dùng logic tạo `appointments.booked`), lazy-check timeout (AC-04), kiểm tra quyền sở hữu trước accept/reject/withdraw (AC-07), loại trường `priority` khỏi response Patient (AC-08), ghi `waitlist_audit_log` cho mọi hành động (US-13) | US-01→US-11, US-13→US-15 · AC-01→AC-08 |
| **`waitlistRepository.js`** | **New** | SQL tham số hóa cho 4 bảng mới; tái dùng style `*Select(where)` + alias camelCase của `slotRepository`/`appointmentRepository` | Nguyên tắc IV |
| **`routes/waitlist.routes.js`** | **New** | Endpoint REST mới, qua `demoAuth` + `requireRole` như các router hiện có | Nguyên tắc I (không đổi 16 endpoint cũ) |
| `middleware/demoAuth.js`, `requireRole.js` | **Reuse** | Không đổi — xác thực/phân vai trò giữ nguyên; kiểm tra **quyền sở hữu** (khác vai trò) nằm ở `waitlistService`, không ở middleware | AC-07 |
| `patients` (bảng) | **Reuse** | Không sửa — mức ưu tiên và trạng thái waitlist nằm ở bảng mới, không chạm `patients` | Log Q40 |

**Ghi chú ưu tiên Reuse → Extend → New:** 7/9 dòng trên là Reuse hoặc Extend một hàm có sẵn; chỉ 3 thành phần hoàn toàn mới (`waitlistService`, `waitlistRepository`, `waitlist.routes.js`) — không tạo thêm service/component nào ngoài những gì Bước 2–3 đã xác định.

---

## 2. Interaction View

**Critical business flow:** *Khi một appointment slot trở nên khả dụng, hệ thống lựa chọn bệnh nhân phù hợp, gửi offer và xử lý phản hồi.*

### Main Flow — slot được giải phóng → offer được tạo

| Step | Actor/Comp. | Action | API/Event | State tạo/đổi |
|---:|---|---|---|---|
| 1 | Patient | Hủy lịch hẹn | `POST /api/appointments/:id/cancel` | — |
| 2 | `appointmentService.cancelAppointment` | Khóa dòng appointment, đổi `cancelled`; khóa dòng slot, đổi `available` (F-2 nguyên bản, không đổi) | — | `appointments.status`, `slots.status` |
| 3 | `appointmentService.cancelAppointment` *(mới)* | Trong **cùng giao dịch**, `insert` 1 dòng outbox | — | `waitlist_slot_events` (mới, `processed=false`) |
| 4 | Route handler *(mới)* | Sau khi build response xong (vẫn trong request này), gọi `waitlistService.processSlotFreedEvents()` | — | — |
| 5 | `waitlistService.processSlotFreedEvents` | Đọc event chưa xử lý; mở giao dịch mới; khóa dòng slot; kiểm tra slot vẫn `available` và chưa có offer `dang_cho` | — | — |
| 6 | `waitlistService` | Truy vấn `waitlist_entries` trạng thái `dang_cho` phù hợp chuyên khoa/bác sĩ; xếp hạng theo BR-05 (ưu tiên y tế → khớp bác sĩ → thời gian đăng ký, Log Q1/Q28) | — | — |
| 7 | `waitlistService` | Tạo offer cho ứng viên đứng đầu; ghi audit log; đánh dấu event đã xử lý; `commit` | — | `waitlist_offers` (mới, `dang_cho`, `expires_at`=+30p) · `waitlist_audit_log` (mới) · `waitlist_slot_events.processed=true` |
| 8 | Patient (ứng viên) | Xem đề xuất của mình | `GET /api/waitlist/my-status` | — (chỉ đọc, không lộ `priority` — AC-08) |

### Alternative/Exception Flows

| Nhánh | Bước khác biệt | AC liên quan |
|---|---|---|
| **Chấp nhận** | Patient gọi `POST /api/waitlist/offers/:id/accept` → `waitlistService.acceptOffer`: khóa dòng offer+slot, **kiểm tra quyền sở hữu** (AC-07), kiểm tra còn hạn và slot còn `available`, tái dùng logic tạo `appointments.booked` (HT-BR-05→08), offer→`da_nhan`, entry→`da_nhan`, slot→`booked`, ghi audit | AC-01, AC-07 |
| **Từ chối** | Patient gọi `.../reject` → offer→`tu_choi`, entry trở lại `dang_cho`, `insert` lại `waitlist_slot_events` cho slot đó ngay trong cùng request → gọi lại `processSlotFreedEvents` (chọn người kế tiếp, US-08) | AC-02 |
| **Rút khi đang treo đề xuất** | Patient gọi `withdraw` khi đang có offer `dang_cho` → offer→`huy` ngay (xử lý như từ chối tức thời, Log Q18), entry→`da_rut`, `insert` event để chọn người kế tiếp | AC-03 |
| **Hết hạn (lazy-check)** | Bất kỳ request nào chạm tới offer đó sau `expires_at` (Patient phản hồi muộn, hoặc Staff xem) → `waitlistService` tự đóng offer→`het_han` trước khi xử lý tiếp, entry→`dang_cho`, `insert` event để chọn người kế tiếp | AC-04, Log Q35 |
| **Conflict — Staff chặn slot khi đang giữ riêng** | `PUT /api/slots/:id` bị chặn 409 nếu slot có offer `dang_cho` (US-15); nếu xảy ra trước khi quy tắc này tồn tại hoặc có ngoại lệ, Patient chấp nhận → tái dùng `HT-BR-05` (409 "Khung giờ đã được đặt") | AC-05 |
| **Hết ứng viên** | Bước 6 không tìm thấy entry phù hợp → không tạo offer; slot giữ `available`, không có `waitlist_offers.dang_cho` nào → tự động hiển thị lại công khai (hệ quả tự nhiên của Extend ở `listAvailable`, không cần xử lý riêng) | AC-06 |

---

## 3. Data & State View

| Entity | Reuse/Extend/New | Purpose | Requirement / Rule |
|---|:---:|---|---|
| `slots` | **Reuse** | Không đổi schema; chỉ đổi câu đọc (`listAvailable`) | Log Q21 |
| `appointments` | **Reuse** | Logic tạo `booked` khi accept tái dùng y nguyên | HT-BR-05→08 |
| `patients` | **Reuse** | Không đổi | Log Q40 |
| `waitlist_entries` | **New** | Người đang chờ: `patient_id`, `specialization_id`, `doctor_id` (null = không yêu cầu bác sĩ cụ thể), `priority` (`khan_cap`/`uu_tien`/`thuong`, mặc định `thuong`), `status` (`dang_cho`/`da_nhan`/`da_rut`), `created_at` (mốc tính thời gian chờ) | US-01, 02, 09, 10, 11, 14 · Log Q27, Q32, Q37, Q40 |
| `waitlist_offers` | **New** | Một đề xuất slot↔entry: `waitlist_entry_id`, `slot_id`, `status` (`dang_cho`/`da_nhan`/`tu_choi`/`het_han`/`huy`), `offered_at`, `expires_at` | US-04, 05, 06, 08 · AC-01→06 · Log Q3, Q18, Q19, Q30, Q35, Q36 |
| `waitlist_slot_events` | **New** *(outbox, riêng của Option C)* | `slot_id`, `created_at`, `processed_at` (null = chưa xử lý) — tín hiệu domain-agnostic "slot này vừa giải phóng" | Architecture Decision §6 · Log Q29 |
| `waitlist_audit_log` | **New** | `waitlist_entry_id` (null nếu hành động không gắn với 1 entry cụ thể), `action`, `actor_user_id`, `detail` (jsonb), `created_at` — không giới hạn thời gian lưu | US-13 · Log Q34, Q43, Q46 |

### State Transitions

```
waitlist_entries.status:  dang_cho ──accept offer──► da_nhan (cuối)
                           dang_cho ──rút/Staff xóa──► da_rut (cuối)

waitlist_offers.status:   dang_cho ──accept──► da_nhan (cuối)
                           dang_cho ──reject──► tu_choi (cuối, entry quay lại dang_cho)
                           dang_cho ──hết hạn (lazy-check)──► het_han (cuối, entry quay lại dang_cho)
                           dang_cho ──rút khi đang treo──► huy (cuối, entry → da_rut)

waitlist_slot_events:      processed_at = null ──xử lý xong──► processed_at = now()
```

### Constraint — Consistency, Concurrency, Idempotency

| # | Constraint | Cơ chế | Nguồn |
|---|---|---|---|
| C-1 | Tối đa 1 offer `dang_cho` cho mỗi slot tại một thời điểm (đảm bảo "giữ riêng") | `create unique index one_active_offer_per_slot on waitlist_offers(slot_id) where status = 'dang_cho'` — cùng kiểu với `one_active_appointment_per_slot` hiện có | Log Q19, Q21 · tái dùng mẫu HT-ENT-06 |
| C-2 | `processSlotFreedEvents` không xử lý trùng một slot 2 lần đồng thời | Khóa dòng slot (`select … for update`) trước khi đọc `waitlist_entries` — tái dùng đúng pattern "khóa dòng → kiểm tra → ghi" của `appointmentService.js:14-33` | Nguyên tắc V |
| C-3 | Một event outbox không bị xử lý 2 lần nếu request gọi lại | `update waitlist_slot_events set processed_at = now() where id = $1 and processed_at is null returning id` — tái dùng mẫu câu lệnh có điều kiện của `appointmentRepository.confirmBooked` | Nguyên tắc V, VIII |
| C-4 | Lazy-check hết hạn phải idempotent | Kiểm tra `status = 'dang_cho' and expires_at < now()` trong cùng giao dịch trước khi cho accept/reject xử lý tiếp | Log Q29, Q35 |

### Open Question chưa đủ thông tin — không tự suy diễn

**[Cần xác nhận] OQ-ARCH-01** (mang từ Bước 1): `waitlist_offers` hiện **không** giới hạn "tối đa 1 offer `dang_cho` / entry" (chỉ giới hạn theo slot — C-1), đúng với Log Q36 (cho phép nhiều offer treo cùng lúc tới các slot khác nhau cho cùng 1 entry). Nhưng **chưa có Business Rule nào** quy định điều gì xảy ra với các offer khác của cùng entry khi một trong số đó được accept — Data/State View này **không tự thêm** một ràng buộc hay trigger xử lý trường hợp đó. Cần đưa lại vào Requirement Clarification Log trước khi viết code cho `acceptOffer`.

---

## Human checkpoint

- [ ] Component boundary và responsibility hợp lý — không component nào thiếu trách nhiệm hoặc chồng chéo.
- [x] Ưu tiên Reuse → Extend → New — 3/9 dòng Structural View là New, đúng tối thiểu đã xác định ở Bước 1–3.
- [x] Không có component/API/entity nào thêm mà chưa có lý do rõ ràng — `waitlist_slot_events` có lý do từ Architecture Decision §6.
- [x] Critical Interaction Flow khớp đúng AC-01→AC-06.
- [x] Data ownership và State Transition rõ ràng cho cả 2 entity mới chính (`waitlist_entries`, `waitlist_offers`).
- [ ] **OQ-ARCH-01 chưa xác nhận** — cần quay lại Log trước khi code `acceptOffer`.
- [x] Không có design element nào không truy vết được về Requirement/AC/Business Rule — mọi dòng ở cả 3 view đều có cột trích dẫn.
