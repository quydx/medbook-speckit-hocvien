---

description: "Task list for Quản lý linh hoạt danh sách chờ (Waiting List)"
---

# Tasks: Quản lý linh hoạt danh sách chờ (Waiting List)

**Input**: Design documents from `/specs/001-waiting-list/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/waitlist-api.md

**Tests**: BẮT BUỘC theo Nguyên tắc VIII — mỗi AC có ít nhất một test mang mã AC trong tên, có test đồng
thời. Tất cả test ở `tests/waitlist.test.js` (node --test, cùng style `tests/api.test.js`).

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

**Trạng thái**: đã hiện thực — `npm test` 33/33 pass (14 cũ + 19 mới), `npm run lint` sạch. `[X]` = xong;
`[ ]` = còn mở (Phase 9).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (US1…US6 trong spec.md)
- Đường dẫn tính từ thư mục gốc dự án `medbook/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Xác nhận baseline trước khi đụng vào code

- [X] T001 Chạy baseline: `npm ci && npm run db:migrate && npm run db:seed && npm test && npm run lint` → 14 test cũ xanh
- [X] T002 [P] Khởi tạo Spec-Kit (`specify init --here --integration claude --script sh`) và constitution v1.0.0 tại `.specify/memory/constitution.md`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Bảng, repository và khung route mà mọi user story cần

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

- [X] T003 Thêm 4 bảng `waitlist_entries`, `waitlist_offers`, `waitlist_slot_events`, `waitlist_audit_log` + unique partial index `one_active_offer_per_slot` vào `src/db/migrate.js` (data-model.md)
- [X] T004 [P] Thêm 4 bảng mới vào danh sách truncate khi `reset` trong `src/db/seed.js`
- [X] T005 Tạo `src/repositories/waitlistRepository.js`: SQL tham số hóa cho entry (create/findForUpdate/updateStatus), offer (create/peek/findForUpdate/updateStatus/findActiveBySlot), outbox (`insertSlotEvent`, `claimNextEvent` với `for update skip locked`, `markEventProcessed`), audit (`insertAudit`)
- [X] T006 Tạo khung `src/services/waitlistService.js` (helper `toInt`, `required`, `normalizePriority`, hằng `OFFER_TTL_MINUTES` đọc `WAITLIST_OFFER_TTL_MINUTES`, mặc định 30)
- [X] T007 [P] Tạo `src/routes/waitlist.routes.js` (dùng `demoAuth` + `requireRole`) và mount trong `server.js`
- [X] T008 [P] Thêm helper test (tạo client theo user, `migrateAndSeed({ reset: true })` mỗi test) trong `tests/waitlist.test.js`

**Checkpoint**: Foundation ready — 14 test cũ vẫn xanh sau khi migrate

---

## Phase 3: User Story 1 - Nhận và chấp nhận đề xuất khi có slot trống (Priority: P1) 🎯 MVP

**Goal**: Slot được giải phóng → ứng viên phù hợp nhất nhận đề xuất → chấp nhận thành lịch hẹn

**Independent Test**: ghi danh 1 bệnh nhân, hủy 1 lịch cùng chuyên khoa, bệnh nhân thấy đề xuất và chấp nhận được

### Tests for User Story 1 ⚠️

- [X] T009 [P] [US1] Test `AC-01: cancel frees a slot and the sole waiting candidate gets an offer they can accept` trong `tests/waitlist.test.js`
- [X] T010 [P] [US1] Test `AC-06: freeing a slot with no waiting candidate leaves it publicly available` trong `tests/waitlist.test.js`
- [X] T011 [P] [US1] Test `addEntry rejects a doctorId that does not belong to the chosen specialization` trong `tests/waitlist.test.js`

### Implementation for User Story 1

- [X] T012 [US1] `addEntry` (patient lấy `patientId` từ session; kiểm tra bác sĩ thuộc chuyên khoa qua `waitlistRepository.doctorBelongsToSpecialization`; ghi audit `entry_added`) trong `src/services/waitlistService.js`
- [X] T013 [US1] Endpoint `POST /api/waitlist/entries` trong `src/routes/waitlist.routes.js` (contracts §1)
- [X] T014 [US1] `findTopCandidate` theo BR-03 (lọc + `order by` ưu tiên → đúng bác sĩ → `created_at` → `id`, loại lịch trùng giờ và ứng viên đã được đề xuất slot này) trong `src/repositories/waitlistRepository.js`
- [X] T015 [US1] Offer Engine `processSlotFreedEvents` (một event/giao dịch, khóa slot trước khi quyết định) + `offerNextCandidate` (tạo offer hết hạn sau TTL, audit `offer_created`) trong `src/services/waitlistService.js`
- [X] T016 [US1] `appointmentService.cancelAppointment` ghi `waitlist_slot_events` trong cùng giao dịch, qua `waitlistRepository` (không gọi `waitlistService`) trong `src/services/appointmentService.js`
- [X] T017 [US1] Route hủy lịch gọi `waitlistService.processSlotFreedEvents()` sau commit, response không đổi, trong `src/routes/appointments.routes.js`
- [X] T018 [US1] Viết lại `slotService.updateSlot` thành giao dịch có khóa dòng (vá `HT-GAP-10`, dùng `appointmentRepository.countActiveBySlotForUpdate`, `slotRepository.updateSlotWithClient`); chỉ ghi outbox khi trạng thái thật sự đổi sang `available` (BR-01) trong `src/services/slotService.js`
- [X] T019 [US1] Route sửa slot gọi `processSlotFreedEvents()` sau commit trong `src/routes/doctors.routes.js`
- [X] T020 [US1] `acceptOffer`: khóa entry → offer → slot, tạo lịch `booked` (`in_person`) bằng `appointmentRepository.create`, entry → `da_nhan`, audit `offer_accepted` trong `src/services/waitlistService.js`
- [X] T021 [US1] Endpoint `POST /api/waitlist/offers/:id/accept` (contracts §7)
- [X] T022 [US1] `myStatus` + endpoint `GET /api/waitlist/my-status` (contracts §5)
- [X] T023 [P] [US1] UI bệnh nhân: form ghi danh, thẻ đề xuất có đếm ngược, nút Chấp nhận trong `public/js/views/waitlist.js`, gắn panel ở `public/index.html` + `public/js/main.js`

**Checkpoint**: US1 chạy độc lập — MVP

---

## Phase 4: User Story 2 - Từ chối hoặc hết hạn thì chuyển người kế tiếp (Priority: P1)

**Goal**: Slot không bị kẹt ở người đầu tiên

**Independent Test**: 2 bệnh nhân chờ; người đầu từ chối/quá hạn → người thứ hai nhận đề xuất; người đầu vẫn "đang chờ"

### Tests for User Story 2 ⚠️

- [X] T024 [P] [US2] Test `AC-02: rejecting an offer moves it to the next ranked candidate, original stays dang_cho`
- [X] T025 [P] [US2] Test `AC-04: an expired offer cannot be accepted and lazy-check reopens it to the next candidate` (giả lập quá hạn bằng cách ghi lùi `expires_at`)
- [X] T026 [P] [US2] Test `AC-04: viewing my-status also lazy-expires a stale offer (no accept/reject call needed)`

### Implementation for User Story 2

- [X] T027 [US2] `rejectOffer`: offer → `tu_choi`, entry giữ `dang_cho`, audit `offer_rejected`, ghi outbox rồi `processSlotFreedEvents()` trong `src/services/waitlistService.js`
- [X] T028 [US2] Endpoint `POST /api/waitlist/offers/:id/reject` (contracts §8)
- [X] T029 [US2] Lazy-check `expireIfNeeded` (giao dịch riêng: offer → `het_han`, audit `offer_expired`, ghi outbox), gọi đầu `acceptOffer`/`rejectOffer` trong `src/services/waitlistService.js`
- [X] T030 [US2] `myStatus` hết hạn các offer quá hạn của bệnh nhân trước khi trả (`findExpiredPendingOfferIdsByPatient`) trong `src/services/waitlistService.js`
- [X] T031 [P] [US2] UI: nút Từ chối trên thẻ đề xuất trong `public/js/views/waitlist.js`

**Checkpoint**: US1 + US2 hoạt động độc lập

---

## Phase 5: User Story 6 - Bảo vệ quyền sở hữu và dữ liệu y tế (Priority: P1)

**Goal**: Chỉ đúng chủ thao tác được đề xuất; bệnh nhân không bao giờ thấy mức ưu tiên

**Independent Test**: bệnh nhân Y chấp nhận/từ chối đề xuất của X → 403, đề xuất của X không đổi; `my-status` không có `priority`

### Tests for User Story 6 ⚠️

- [X] T032 [P] [US6] Test `AC-07: a different patient cannot accept or reject someone else's offer`
- [X] T033 [P] [US6] Test `AC-08: patient's own waitlist view never exposes the priority field`

### Implementation for User Story 6

- [X] T034 [US6] Kiểm tra `entry.patientId === user.patientId` ở tầng service trong `acceptOffer`/`rejectOffer` (403 "Không đủ quyền") trong `src/services/waitlistService.js`
- [X] T035 [US6] `listMyStatus` không chọn cột `priority` ngay trong câu SQL trong `src/repositories/waitlistRepository.js`

---

## Phase 6: User Story 3 - Rút khỏi danh sách chờ (Priority: P2)

**Goal**: Bệnh nhân tự rút; nhân viên xóa hộ; đề xuất treo chuyển ngay người kế tiếp

**Independent Test**: bệnh nhân đang có đề xuất treo rút → đề xuất hủy, người kế tiếp nhận ngay

### Tests for User Story 3 ⚠️

- [X] T036 [P] [US3] Test `AC-03: withdrawing while an offer is pending cancels it immediately (entry -> da_rut)`
- [X] T037 [P] [US3] Test `US-14: staff can remove another patient's waitlist entry`
- [X] T038 [P] [US3] Test `a patient cannot remove another patient's waitlist entry`

### Implementation for User Story 3

- [X] T039 [US3] `removeEntry`: kiểm tra quyền (patient chỉ mục của mình), entry → `da_rut`, offer `dang_cho` → `huy` + ghi outbox, audit `entry_withdrawn`/`entry_removed_by_staff` trong `src/services/waitlistService.js`
- [X] T040 [US3] Endpoint `POST /api/waitlist/entries/:id/cancel` (contracts §4)
- [X] T041 [P] [US3] UI: nút Rút (bệnh nhân) / Xóa (nhân viên) trong `public/js/views/waitlist.js`

---

## Phase 7: User Story 4 - Nhân viên điều phối danh sách chờ (Priority: P2)

**Goal**: Ghi danh hộ, đổi mức ưu tiên, xem hàng chờ và nhật ký

**Independent Test**: ghi danh hai bệnh nhân hai mức ưu tiên → người ưu tiên cao nhận đề xuất dù ghi danh sau

### Tests for User Story 4 ⚠️

- [X] T042 [P] [US4] Test `US-11: staff can register a patient on behalf of a phone caller, with an explicit priority`
- [X] T043 [P] [US4] Test `addEntry rejects an invalid priority value`
- [X] T044 [P] [US4] Test `BR-03: a higher medical priority is offered first even if registered later`
- [X] T045 [P] [US4] Test `BR-03: an entry requesting the exact doctor outranks a same-priority generic request`
- [X] T046 [P] [US4] Test `BR-03: a candidate with a conflicting active appointment at the same date/time is skipped`

### Implementation for User Story 4

- [X] T047 [US4] Route ghi danh chỉ chuyển `priority` khi role = staff (BR-02) trong `src/routes/waitlist.routes.js`
- [X] T048 [US4] `updatePriority` (chỉ khi `dang_cho`, audit `priority_changed`) + endpoint `PUT /api/waitlist/entries/:id/priority` (contracts §3)
- [X] T049 [US4] `listEntries` + endpoint `GET /api/waitlist/entries?status=` (contracts §2)
- [X] T050 [US4] `listAuditLog` + endpoint `GET /api/waitlist/audit-log` (contracts §6)
- [X] T051 [P] [US4] UI nhân viên: thêm mục (chọn bệnh nhân + mức ưu tiên), đổi mức ưu tiên, bảng hàng chờ trong `public/js/views/waitlist.js`; nhãn tiếng Việt cho trạng thái/mức ưu tiên trong `public/js/state.js`

---

## Phase 8: User Story 5 - Giữ slot riêng trong lúc chờ phản hồi (Priority: P2)

**Goal**: Slot đang giữ không hiện, không đặt được, không sửa được

**Independent Test**: khi slot đang giữ: không có trong danh sách trống; đặt → 409; nhân viên sửa → 409

### Tests for User Story 5 ⚠️

- [X] T052 [P] [US5] Test `AC-05/BR-07: staff cannot edit a slot while it is held for a pending offer, booking is blocked too`

### Implementation for User Story 5

- [X] T053 [P] [US5] Thêm điều kiện `not exists` offer `dang_cho` vào `listAvailable`/`listAvailableByDoctor` trong `src/repositories/slotRepository.js`
- [X] T054 [US5] `bookAppointment` từ chối slot đang giữ (409 "Khung giờ đã được đặt") trong `src/services/appointmentService.js`
- [X] T055 [US5] `updateSlot` từ chối mọi thay đổi trên slot đang giữ (409 "Slot đang được giữ cho một đề xuất danh sách chờ") trong `src/services/slotService.js`

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: Đồng thời, quyết định mở, xác nhận cuối

- [X] T056 Test `concurrency: two simultaneous accepts on the same offer produce exactly one success` trong `tests/waitlist.test.js`
- [X] T057 Cố định thứ tự khóa entry → offer → slot ở `acceptOffer`/`rejectOffer`/`expireIfNeeded`/`removeEntry` bằng `peekOffer` (không khóa) trước khi khóa (research R-4) trong `src/services/waitlistService.js`
- [X] T058 OQ-ARCH-01: `cancelOtherPendingOffers` + ghi outbox cho slot bị ảnh hưởng khi chấp nhận, kèm test `OQ-ARCH-01: accepting one offer auto-cancels the same entry's other pending offer and frees that slot`
- [X] T059 Chạy `npm test` (33/33 pass) và `npm run lint` (sạch)
- [ ] T060 Kiểm chứng thủ công trên giao diện theo `specs/001-waiting-list/quickstart.md` §3 (gate G9 — chưa ghi nhận)
- [ ] T061 Human chốt 3 mục mở trong `checklists/offer-engine.md` (CHK012 thời gian giữ slot khi đề xuất quá hạn không ai chạm; CHK013 OQ-ARCH-01; CHK019 thông báo cho nhân viên), ghi vào `spec.md` → Clarifications, rồi chạy `/speckit-converge` nếu có thay đổi

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → **Foundational (Phase 2)** → các user story (Phase 3–8) → **Polish (Phase 9)**

### User Story Dependencies

- **US1 (P1)**: chỉ phụ thuộc Phase 2 — là MVP
- **US2 (P1)**: dùng Offer Engine của US1 (T015) để chuyển người kế tiếp
- **US6 (P1)**: kiểm tra quyền nằm trong `acceptOffer`/`rejectOffer` (T020, T027)
- **US3 (P2)**: dùng Offer Engine (T015)
- **US4 (P2)**: độc lập sau Phase 2; test BR-03 cần T014/T015
- **US5 (P2)**: cần offer `dang_cho` tồn tại (T015)

### Within Each User Story

- Test viết trước, chạy đỏ, rồi hiện thực (Nguyên tắc VIII)
- repository → service → route → UI

### Parallel Opportunities

- T004, T007, T008 song song sau T003
- Các test `[P]` của cùng một story song song (cùng file nhưng là các `test(...)` độc lập)
- Các task UI `[P]` (`public/js/views/waitlist.js`) song song với phần backend của story khác

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Phase 1 + Phase 2
2. Phase 3 (US1) → dừng, chạy `npm test` → demo luồng AC-01

### Incremental Delivery

1. US1 → US2 → US6 (đủ P1: đề xuất, xoay vòng, an toàn)
2. US3 → US4 → US5 (P2)
3. Phase 9: đồng thời, OQ-ARCH-01, xác nhận cuối

---

## Notes

- Mỗi task trỏ về AC/BR trong `spec.md`; mỗi AC-01→AC-08 có ít nhất một test (Nguyên tắc VIII).
- 9 ca kiểm thử QA bổ sung (QA-1→QA-8, QA-10 ở `bai-nop/day3/activity2-qa/2-test-execution-report.md`)
  mới ở mức thiết kế, chưa viết thành code — ứng viên cho vòng `/speckit-converge` sau.
