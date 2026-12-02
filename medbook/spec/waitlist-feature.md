# Specification Package — Dynamic Appointment Rescheduling & Waiting List Management

> **Vai trò tạo tài liệu:** AI đóng vai Business Analyst + Software Architect, tổng hợp lại (không bịa thêm) các quyết định đã có ở Day 2.
> **Trạng thái:** Đông cứng (frozen) để làm input duy nhất cho Day 3 — Activity 1 (Development) và Activity 2 (QA). Khi tài liệu này mâu thuẫn với mô tả chung trong `HUONG-DAN-DAY-DU.md`, **tài liệu này thắng** (đúng quy tắc override của WB-3).
> **Nguồn:** `bai-nop/day2/act1/*.md`, `bai-nop/day2/act2/*.md`, `context/boi-canh-chung/*.md`. Mỗi quy tắc dưới đây trích dẫn nguồn gốc; không có quy tắc nào được suy diễn mới ở bước này.
> **1 quyết định chưa có trong Day 2, do AI tự quyết (không có team thật để hỏi):** xem mục 8, OQ-ARCH-01.

---

## 1. Context & Scope

MedBook hiện tại (3-tier Express + PostgreSQL, 16 endpoint, raw SQL tham số hóa) cho bệnh nhân đặt/hủy/xác nhận lịch khám và cho Staff quản lý khung giờ (`slots`) và lịch hẹn (`appointments`). Khi không còn khung giờ trống phù hợp, bệnh nhân hiện không có cách nào để "xếp hàng chờ" — họ phải tự quay lại kiểm tra.

**Tính năng mới:** một hàng chờ (waiting list) theo chuyên khoa (và tùy chọn theo đúng bác sĩ). Khi một khung giờ được giải phóng (bệnh nhân hủy lịch, hoặc Staff mở lại slot đã chặn), hệ thống tự động:
1. Xếp hạng các bệnh nhân đang chờ phù hợp với slot đó.
2. Gửi một **đề xuất (offer)** riêng cho người đứng đầu, giữ slot đó cho họ trong 30 phút.
3. Xử lý accept/reject/hết hạn/rút lui, và tự động chuyển sang người kế tiếp khi cần.

**Trong phạm vi (In scope):** ghi danh/rút khỏi hàng chờ, xếp hạng ứng viên, vòng đời đề xuất (tạo/accept/reject/hết hạn), giữ slot riêng trong lúc có đề xuất, Staff xem/thêm/đổi mức ưu tiên/xóa mục hàng chờ, audit log, UI tối thiểu cho cả hai vai trò.

**Ngoài phạm vi (Out of scope — xem mục 7 NFR và `5-development-handoff.md`):** tiến trình nền/cron để quét hết hạn (dùng lazy-check), tra cứu bệnh nhân qua tên/SĐT khi Staff ghi danh hộ (dùng danh sách tài khoản demo có sẵn), thông báo qua email/SMS, cho bệnh nhân chọn hình thức khám (online/trực tiếp) khi accept một đề xuất (mặc định `in_person`).

**Điểm nối với hệ thống hiện có:**
- `appointmentService.cancelAppointment` — Extend.
- `appointmentService.bookAppointment` — Extend (chặn đặt slot đang giữ riêng).
- `slotService.updateSlot` — Extend (vá HT-GAP-10 + chặn sửa slot đang giữ riêng + sinh outbox event khi mở lại).
- `slotRepository.listAvailable` / `listAvailableByDoctor` — Extend (loại slot đang giữ riêng khỏi danh sách công khai).
- 4 bảng mới, 1 service mới, 1 repository mới, 1 router mới (xem mục 4–6).

---

## 2. Frozen Business Rules (BR-01 → BR-08)

Đánh số lại từ 7/10 (`04-architecture-blueprint.md`), `02-requirement-clarification-log.md` và `04-acceptance-criteria.md` thành đúng 8 quy tắc theo khuôn WB-3. Mỗi dòng trích nguồn Day 2 gốc.

| ID | Quy tắc | Nguồn |
|---|---|---|
| **BR-01** | Offer Engine chỉ kích hoạt khi một slot **chuyển từ trạng thái khác sang `available`** (hủy lịch, hoặc Staff mở lại slot đã chặn) — **không** kích hoạt khi tạo slot mới, và không kích hoạt nếu request không đổi gì (PUT rỗng). | `04-architecture-blueprint.md` §1–2 · Log Q9, Q29 |
| **BR-02** | Mức ưu tiên y tế (`khan_cap`/`uu_tien`/`thuong`) chỉ Staff gán được; khi ghi danh không truyền, mặc định `thuong`. Bệnh nhân không tự chọn mức ưu tiên của mình. | Log Q32 · US-09 |
| **BR-03** | **Xếp hạng ứng viên** cho một slot cụ thể: lọc còn `dang_cho`, đúng chuyên khoa, (không yêu cầu bác sĩ cụ thể HOẶC đúng bác sĩ của slot), và **không có lịch hẹn nào khác đang hoạt động (`booked`/`confirmed`) trùng đúng ngày-giờ** của slot đó. Sắp theo: mức ưu tiên giảm dần → khớp đúng bác sĩ → thời điểm ghi danh sớm hơn → id tăng dần (tie-break xác định). | Log Q1, Q28 · `04-architecture-blueprint.md` bước 6 |
| **BR-04** | Một đề xuất (`offer`) gắn 1-1 giữa một `waitlist_entries` và một `slots` cụ thể; tối đa **1 offer `dang_cho` cho mỗi slot** tại một thời điểm (ràng buộc C-1 bằng unique partial index) — đây chính là cơ chế "giữ slot riêng". Một entry **có thể** đồng thời giữ nhiều offer `dang_cho` cho các slot khác nhau (Log Q36) — hệ quả của việc này với accept được giải quyết ở OQ-ARCH-01 (mục 8). | Log Q19, Q21, Q36 · `04-architecture-blueprint.md` C-1 |
| **BR-05** | Đề xuất có hạn phản hồi cố định **30 phút** kể từ lúc tạo, theo giờ server/UTC. Hết hạn được phát hiện bằng **lazy-check** (so `expires_at` với `now()` ngay khi có request chạm tới offer đó — accept, reject, hoặc xem "danh sách chờ của tôi"), không dùng tiến trình nền/cron. | Log Q3, Q30 (giá trị) · Q29 (lazy-check) |
| **BR-06** | Accept một đề xuất tái dùng y nguyên logic tạo lịch hẹn hiện có của hệ thống (HT-BR-05→08, `context/boi-canh-chung/02-quy-tac-nghiep-vu.md`): tạo `appointments` trạng thái `booked` (chưa `confirmed`, Staff vẫn phải xác nhận như luồng thường), chuyển `slots.status → booked`. | `04-architecture-blueprint.md` dòng Alternative/Exception "Chấp nhận" · HT-BR-05→08 |
| **BR-07** | Trong suốt thời gian một slot đang giữ riêng cho một offer `dang_cho`: (a) slot đó **không hiển thị** trong danh sách khung giờ trống công khai; (b) **không đặt được** qua `POST /api/appointments` thông thường (409 "Khung giờ đã được đặt"); (c) Staff **không sửa được** slot đó qua `PUT /api/slots/:id` dưới bất kỳ hình thức nào (409 "Slot đang được giữ cho một đề xuất danh sách chờ") — áp dụng vô điều kiện, không có ngoại lệ. | Log Q21, Q26 · US-15 · AC-05 |
| **BR-08** | Mọi hành động trên hàng chờ (ghi danh, đổi mức ưu tiên, rút, tạo/accept/reject/hết hạn một offer) được ghi vào `waitlist_audit_log`, lưu vô thời hạn, chỉ Staff xem được (US-13). Response cho **Patient** xem trạng thái của chính mình (`GET /waitlist/my-status`) **không bao giờ chứa trường mức ưu tiên y tế** dưới bất kỳ hình thức nào — che ngay ở tầng câu lệnh SQL, không chỉ ở tầng mapping JSON. | Log Q34, Q43, Q45, Q46 · AC-08 |

---

## 3. User Stories & Acceptance Criteria

### 3.1 User Stories (tóm tắt từ `03-user-story-backlog.md`, giữ đúng ID)

| US | Là... | Muốn... | Để... |
|---|---|---|---|
| US-01 | Bệnh nhân | ghi danh vào hàng chờ của một chuyên khoa (tùy chọn chỉ định bác sĩ) khi không còn slot phù hợp | được báo ngay khi có slot trống |
| US-02 | Bệnh nhân | tự rút khỏi hàng chờ bất kỳ lúc nào | không bị làm phiền khi đã hết nhu cầu |
| US-03/US-04 | Bệnh nhân | xem trạng thái mục hàng chờ của mình, kể cả khi đang có một đề xuất treo | biết cần phản hồi hay không |
| US-05 | Bệnh nhân | chấp nhận một đề xuất | giữ được slot đó thành lịch hẹn thật |
| US-06 | Bệnh nhân | từ chối một đề xuất | nhường slot cho người kế tiếp mà không bị loại khỏi hàng chờ |
| US-07 | Hệ thống | phát hiện slot vừa được giải phóng (hủy lịch / Staff mở lại) | kích hoạt việc chọn ứng viên |
| US-08 | Hệ thống | tự chuyển đề xuất sang ứng viên kế tiếp khi người hiện tại từ chối/hết hạn/rút | không bỏ sót slot trống |
| US-09 | Staff | đổi mức ưu tiên y tế của một mục hàng chờ | phản ánh đúng mức độ khẩn cấp lâm sàng |
| US-10/US-13 | Staff | xem toàn bộ hàng chờ và audit log | điều phối và kiểm tra lại khi cần |
| US-11 | Staff | ghi danh hộ một bệnh nhân gọi điện | không bắt bệnh nhân tự dùng app |
| US-14 | Staff | xóa một mục hàng chờ của bất kỳ ai | xử lý yêu cầu qua điện thoại |
| US-15 | Staff | không thể vô tình sửa một slot đang giữ riêng cho ai đó | tránh phá vỡ cam kết giữ chỗ |

### 3.2 Acceptance Criteria (nguyên văn Given–When–Then, từ `04-acceptance-criteria.md`)

8 AC — AC-01 (Happy Path) → AC-08 (không lộ mức ưu tiên) — **giữ nguyên, không rút gọn**, xem bảng đầy đủ tại `bai-nop/day2/act1/04-acceptance-criteria.md`. Ma trận AC → test case nằm ở `bai-nop/day3/activity1-dev/3-unit-test-report.md`.

---

## 4. Data Model (DDL — đã triển khai tại `src/db/migrate.js`)

```sql
create table waitlist_entries (
  id serial primary key,
  patient_id integer not null references patients(id),
  specialization_id integer not null references specializations(id),
  doctor_id integer references doctors(id),              -- null = không yêu cầu bác sĩ cụ thể
  priority text not null default 'thuong'
    check (priority in ('khan_cap', 'uu_tien', 'thuong')),
  status text not null default 'dang_cho'
    check (status in ('dang_cho', 'da_nhan', 'da_rut')),
  created_at timestamptz not null default now()
);

create table waitlist_offers (
  id serial primary key,
  waitlist_entry_id integer not null references waitlist_entries(id),
  slot_id integer not null references slots(id),
  status text not null default 'dang_cho'
    check (status in ('dang_cho', 'da_nhan', 'tu_choi', 'het_han', 'huy')),
  offered_at timestamptz not null default now(),
  expires_at timestamptz not null
);

-- BR-04/C-1 — tối đa 1 offer "dang_cho" cho mỗi slot (giữ riêng).
create unique index one_active_offer_per_slot
  on waitlist_offers (slot_id) where status = 'dang_cho';

create table waitlist_slot_events (        -- outbox nội bộ, Architecture Decision Option C
  id serial primary key,
  slot_id integer not null references slots(id),
  created_at timestamptz not null default now(),
  processed_at timestamptz
);

create table waitlist_audit_log (
  id serial primary key,
  waitlist_entry_id integer references waitlist_entries(id),  -- null nếu không gắn 1 entry cụ thể
  action text not null,
  actor_user_id integer references users(id),                 -- null nếu hệ thống tự thực hiện (hết hạn)
  detail jsonb,
  created_at timestamptz not null default now()
);
```

Không sửa schema `patients`, `slots`, `appointments` hiện có (chỉ sửa câu đọc/ghi ở service/repository — xem mục 6).

---

## 5. API Contract

Tiền tố `/api`, cùng `demoAuth` (`X-Demo-User-Id`) + `requireRole` như 16 endpoint hiện có. Response `{ data: ... }` thành công, `{ error: "..." }` lỗi — không đổi convention HT-API-* hiện có.

| Method | Path | Role | Mô tả | Lỗi chính |
|---|---|---|---|---|
| POST | `/waitlist/entries` | patient, staff | Ghi danh (US-01, US-11). Staff phải truyền `patientId`; Patient tự lấy từ session. Staff mới truyền được `priority`. | 400 thiếu field/priority không hợp lệ |
| GET | `/waitlist/entries?status=` | staff | Xem toàn hàng chờ, lọc tùy chọn theo `status` (US-10). | — |
| PUT | `/waitlist/entries/:id/priority` | staff | Đổi mức ưu tiên (US-09) — chỉ khi entry còn `dang_cho`. | 404, 409 |
| POST | `/waitlist/entries/:id/cancel` | patient (chính mình), staff (bất kỳ) | Rút/xóa khỏi hàng chờ (US-02, US-14); nếu đang có offer treo → hủy ngay (AC-03). | 403, 404, 409 |
| GET | `/waitlist/my-status` | patient | Xem mục + offer treo của chính mình (US-03/04); **không có trường `priority`** (AC-08, BR-08). | — |
| POST | `/waitlist/offers/:id/accept` | patient (đúng chủ) | Chấp nhận (US-05, AC-01); tái dùng logic tạo `appointments.booked`. | 403 (AC-07), 404, 409 (hết hạn/không hiệu lực/slot không còn `available`) |
| POST | `/waitlist/offers/:id/reject` | patient (đúng chủ) | Từ chối (US-06, AC-02); chuyển sang ứng viên kế tiếp. | 403, 404, 409 |
| GET | `/waitlist/audit-log` | staff | Xem audit log (US-13). | — |

Ngoài ra, 2 endpoint hiện có được **extend** (không đổi path/response shape):
- `POST /appointments/:id/cancel` — sau khi service commit, route gọi thêm `waitlistService.processSlotFreedEvents()` trước khi trả response.
- `PUT /slots/:id` — sau khi service commit, route gọi thêm `waitlistService.processSlotFreedEvents()`; service tự thêm 409 mới khi slot đang giữ riêng (BR-07c).
- `POST /appointments` — service tự thêm 409 khi slot đang giữ riêng (BR-07b), dùng lại đúng thông báo "Khung giờ đã được đặt".

Xem đặc tả request/response field-by-field đầy đủ tại `bai-nop/day3/activity1-dev/5-api-specification.md`.

---

## 6. Component → File Mapping

| File | Loại | Trách nhiệm |
|---|:---:|---|
| `src/db/migrate.js` | Extend | Thêm 4 bảng + 1 index (mục 4) |
| `src/db/seed.js` | Extend | Thêm 4 bảng mới vào danh sách truncate khi reset |
| `src/repositories/waitlistRepository.js` | **New** | Toàn bộ SQL tham số hóa cho 4 bảng mới |
| `src/repositories/appointmentRepository.js` | Extend | Thêm `countActiveBySlotForUpdate` (dùng lại ở `slotService.updateSlot`, vá HT-GAP-10) |
| `src/repositories/slotRepository.js` | Extend | Loại slot đang giữ riêng khỏi `listAvailable`/`listAvailableByDoctor`; thêm `updateSlotWithClient`, `findCoreById` |
| `src/services/waitlistService.js` | **New** | Nghiệp vụ hàng chờ + Offer Engine (`processSlotFreedEvents`, `offerNextCandidate`) + lazy-expiry (`expireIfNeeded`) |
| `src/services/appointmentService.js` | Extend | `bookAppointment` chặn slot giữ riêng; `cancelAppointment` ghi outbox event trong cùng giao dịch |
| `src/services/slotService.js` | Extend | `updateSlot` viết lại thành transactional, chặn slot giữ riêng, ghi outbox event khi mở lại |
| `src/routes/waitlist.routes.js` | **New** | 8 endpoint ở mục 5 |
| `src/routes/appointments.routes.js` | Extend | Gọi `waitlistService.processSlotFreedEvents()` sau khi hủy lịch thành công |
| `src/routes/doctors.routes.js` | Extend | Gọi `waitlistService.processSlotFreedEvents()` sau khi sửa slot thành công |
| `server.js` | Extend | Mount `waitlist.routes.js` |
| `public/js/state.js` | Extend | Nhãn tiếng Việt cho trạng thái/mức ưu tiên mới |
| `public/js/views/waitlist.js` | **New** | UI Patient (ghi danh, xem đề xuất kèm đếm ngược, accept/reject/rút) + UI Staff (thêm/đổi mức ưu tiên/xóa) |
| `public/index.html`, `public/js/main.js` | Extend | Gắn panel/nút mới, nạp dữ liệu, bind event |
| `tests/waitlist.test.js` | **New** | Test tích hợp theo AC-01→AC-08 + đồng thời |

**Quy ước giữ nguyên:** route → service → repository; SQL thô tham số hóa; alias camelCase; khóa dòng (`for update`) → kiểm tra → ghi trong 1 giao dịch cho mọi state transition; không thêm runtime dependency ngoài `express`/`pg` đã có (Nguyên tắc II).

---

## 7. Non-Functional Requirements

| # | Yêu cầu | Cách đáp ứng |
|---|---|---|
| NFR-1 | Không phá vỡ 16 endpoint/14 test hiện có | Mọi thay đổi ở endpoint cũ chỉ **thêm** điều kiện/side-effect, không đổi response shape hay path (Nguyên tắc I) |
| NFR-2 | Không thêm runtime dependency | Chỉ dùng `pg`/`express` đã có; không cron/queue/worker ngoài (Nguyên tắc II) |
| NFR-3 | Toàn vẹn dữ liệu dưới concurrency | Mọi state transition: khóa dòng (`for update`) → kiểm tra → ghi, trong 1 giao dịch; `for update skip locked` cho outbox; unique partial index C-1 | 
| NFR-4 | Không hồi quy hiệu năng đọc danh sách công khai | Điều kiện `not exists` thêm vào `listAvailable*` dùng index có sẵn trên `waitlist_offers(slot_id)` (unique index C-1 phủ luôn) |
| NFR-5 | Có thể truy vết mọi quyết định | Mọi state transition của hàng chờ ghi `waitlist_audit_log`; mọi Business Rule trích nguồn Day 2 (mục 2) |
| NFR-6 | Dễ kiểm thử không cần tiến trình nền | Lazy-check (BR-05) thay cron; test có thể "giả lập quá hạn" bằng cách ghi thẳng `expires_at` vào DB, không cần chờ 30 phút thật |

---

## 8. Open Questions

| ID | Câu hỏi | Trạng thái |
|---|---|---|
| OQ-ARCH-01 | `waitlist_offers` cho phép 1 entry giữ nhiều offer `dang_cho` đồng thời (BR-04/Log Q36) — khi 1 trong số đó được accept, các offer còn lại của **cùng entry** xử lý thế nào? | **AI tự quyết (không có team thật để duyệt lại, xem Day 2 mục "Human checkpoint" chưa tick của `04-architecture-blueprint.md`):** khi accept, **hủy hộ** (`huy`) mọi offer `dang_cho` khác của cùng entry, và sinh outbox event cho mỗi slot bị ảnh hưởng để Offer Engine chuyển ngay sang ứng viên kế tiếp cho slot đó. Lý do: entry đã "kết thúc vai trò chờ" sau khi nhận 1 slot; giữ các offer khác treo vô nghĩa và khóa oan slot cho người khác. Triển khai tại `waitlistRepository.cancelOtherPendingOffers` + `waitlistService.acceptOffer`. **Cần Human xác nhận lại trước khi dùng thật** — ghi rõ trong `5-development-handoff.md`. |
| OQ-01 | Bệnh nhân chọn hình thức khám (online/trực tiếp) khi accept? | Chưa quyết — mặc định `in_person` (xem mục 1 "Ngoài phạm vi"). Ghi TECH DEBT ở `5-development-handoff.md`. |
| OQ-02 | Staff ghi danh hộ: tra cứu bệnh nhân bằng tên/SĐT thật? | Chưa làm (Log Q33 nằm ngoài phạm vi coding Day 3) — dùng danh sách tài khoản demo có sẵn. Ghi TECH DEBT. |
| OQ-03 | Có cần giới hạn số mục một bệnh nhân được ghi danh đồng thời? | Chưa có quyết định ở Day 2 — không giới hạn ở Day 3 (mặc định không giới hạn). |
| OQ-04 | Thông báo đẩy/email khi có offer mới? | Ngoài phạm vi — UI chỉ hiện khi Patient tự tải lại/mở trang (polling không có, xem NFR-6). |
| OQ-05 | `listMyStatus` hiển thị thế nào khi 1 entry có ≥ 2 offer `dang_cho` đồng thời (hệ quả OQ-ARCH-01 trước khi accept)? | Hiện tại trả về **nhiều dòng cho cùng 1 entry** (một dòng/offer) do cấu trúc LEFT JOIN — đúng dữ liệu nhưng hơi khó hiểu trên UI. Ghi TECH DEBT ở `4-review-report.md`/`5-development-handoff.md`, không chặn vì hiếm gặp và không sai dữ liệu. |
| OQ-06 | Môi trường chạy thật chưa có Node/Docker/PostgreSQL ở máy hiện tại — `npm test`/`npm run lint` chưa được tự chạy để xác nhận. | Xem `5-quality-gate.md` — người dùng tự chạy khi có công cụ, theo đúng lựa chọn đã chọn ở đầu Day 3. |

---

## Handoff Checklist

- [x] 8 Business Rule (BR-01→08) đều trích nguồn Day 2, không có quy tắc bịa mới.
- [x] 8 AC (AC-01→08) giữ nguyên từ `04-acceptance-criteria.md`, không rút gọn nội dung.
- [x] Data Model khớp 100% với `migrate.js` đã viết (mục 4).
- [x] API Contract khớp 100% với `waitlist.routes.js` đã viết (mục 5) — xem chi tiết tại `5-api-specification.md`.
- [x] Component → File Mapping khớp với Structural View của `04-architecture-blueprint.md`, không thêm component ngoài kế hoạch.
- [x] Mọi Open Question còn treo (mục 8) đều có trạng thái rõ ràng (đã quyết/chưa làm/ghi TECH DEBT) — không có mục im lặng bỏ qua.
- [ ] **Chưa chạy được `npm test`/`npm run lint`** — môi trường không có Node/Docker/PostgreSQL (OQ-06). Xem `5-quality-gate.md`.
