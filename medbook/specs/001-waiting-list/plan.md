# Implementation Plan: Quản lý linh hoạt danh sách chờ (Waiting List)

**Branch**: `001-waiting-list` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-waiting-list/spec.md`

**Note**: This template is filled in by the `/speckit-plan` command; its definition describes the execution workflow.

## Summary

Thêm danh sách chờ theo chuyên khoa (tùy chọn theo bác sĩ) và một **Offer Engine** tự gửi đề xuất slot
trống cho bệnh nhân phù hợp nhất, giữ slot riêng 30 phút, xử lý chấp nhận/từ chối/hết hạn/rút và tự
chuyển người kế tiếp.

**Cách tiếp cận (research.md, R-1):** Phương án **C — outbox nội bộ + xử lý đồng bộ ngay sau commit**.
`appointmentService.cancelAppointment` và `slotService.updateSlot` chỉ ghi thêm một dòng
`waitlist_slot_events` trong chính giao dịch của chúng (không biết gì về domain waitlist); route gọi
`waitlistService.processSlotFreedEvents()` ngay sau commit để chọn ứng viên. Hết hạn dùng **lazy-check**
(R-2), không có tiến trình nền. "Giữ slot riêng" = một đề xuất `dang_cho` + unique partial index (R-3),
không đổi CHECK constraint của `slots`.

## Technical Context

**Language/Version**: JavaScript (CommonJS), Node.js 20

**Primary Dependencies**: `express` ^4.19, `pg` ^8.12 (không thêm dependency runtime — Nguyên tắc II);
dev: `eslint` ^8.57

**Storage**: PostgreSQL 16 — thêm 4 bảng + 1 unique partial index; không đổi schema bảng cũ

**Testing**: `node --test tests/*.test.js` (test tích hợp qua HTTP với `app.listen(0)` + DB thật,
`migrateAndSeed({ reset: true })` trước mỗi test); `npm run lint`

**Target Platform**: Linux server (Docker) / máy dev có Node + PostgreSQL

**Project Type**: web-service + frontend thuần trong cùng repo (single project)

**Performance Goals**: không hồi quy đọc danh sách slot công khai; chọn ứng viên + tạo đề xuất cộng
thêm vào request hủy/mở lại cỡ vài chục ms

**Constraints**: không cron/queue/worker; mọi chuyển trạng thái trong giao dịch có khóa dòng; thứ tự
khóa cố định entry → offer → slot; lỗi tiếng Việt không lộ SQL

**Scale/Scope**: demo dạy học — 12 slot mẫu, 5 bệnh nhân mẫu; 8 endpoint mới, 3 endpoint cũ được mở rộng

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| # | Nguyên tắc | Trước Phase 0 | Sau Phase 1 | Bằng chứng / cách đáp ứng |
|---|---|:---:|:---:|---|
| I | Không phá hợp đồng đang chạy | ✅ | ✅ | Chỉ thêm 8 endpoint; 3 endpoint cũ chỉ thêm 409/side-effect, không đổi path/shape ([contracts](./contracts/waitlist-api.md) §9); 14 test cũ xanh |
| II | Không thêm dependency runtime | ✅ | ✅ | Chỉ `express`/`pg`; outbox + lazy-check thay cho cron/queue (R-1, R-2) |
| III | Phân lớp, service không gọi service | ✅ | ✅ | Service cũ chỉ ghi outbox qua `waitlistRepository`; route (không phải service) gọi `processSlotFreedEvents()` sau commit (R-1) |
| IV | SQL tham số hóa | ✅ | ✅ | Toàn bộ SQL mới ở `waitlistRepository.js`, dạng `$1…$n` |
| V | Đổi trạng thái an toàn | ✅ | ✅ | Giao dịch + `for update`, thứ tự khóa cố định (R-4); unique index `one_active_offer_per_slot`; `for update skip locked` khi lấy event; vá `HT-GAP-10` ở `updateSlot` |
| VI | Quy tắc có mã + nguồn | ✅ | ✅ | BR-01→08 trích Log/AC Day 2; OQ-ARCH-01 gắn `[CẦN XÁC NHẬN]` |
| VII | Tài liệu trước code | ✅ | ✅ | spec/plan/contracts là nguồn cho tasks; lệch phát hiện khi code → sửa tài liệu trước |
| VIII | Test từ AC + test đồng thời | ✅ | ✅ | Mỗi AC-01→08 có test mang mã AC; có test 2 accept đồng thời |

**Kết quả gate:** ĐẠT — không có vi phạm cần giải thích (Complexity Tracking để trống).

## Project Structure

### Documentation (this feature)

```text
specs/001-waiting-list/
├── plan.md              # This file (/speckit-plan command output)
├── research.md          # Phase 0 output (/speckit-plan command)
├── data-model.md        # Phase 1 output (/speckit-plan command)
├── quickstart.md        # Phase 1 output (/speckit-plan command)
├── contracts/
│   └── waitlist-api.md  # Phase 1 output (/speckit-plan command)
├── checklists/
│   ├── requirements.md  # /speckit-specify
│   └── offer-engine.md  # /speckit-checklist
└── tasks.md             # Phase 2 output (/speckit-tasks command)
```

### Source Code (repository root)

```text
server.js                                  # Extend: mount waitlist router
src/
├── db/
│   ├── migrate.js                         # Extend: 4 bảng + 1 index
│   └── seed.js                            # Extend: truncate 4 bảng mới khi reset
├── repositories/
│   ├── waitlistRepository.js              # NEW: toàn bộ SQL của 4 bảng mới
│   ├── appointmentRepository.js           # Extend: countActiveBySlotForUpdate
│   └── slotRepository.js                  # Extend: loại slot đang giữ khỏi listAvailable*; updateSlotWithClient, findCoreById
├── services/
│   ├── waitlistService.js                 # NEW: nghiệp vụ + Offer Engine + lazy-expiry
│   ├── appointmentService.js              # Extend: chặn đặt slot đang giữ; ghi outbox khi hủy
│   └── slotService.js                     # Extend: updateSlot transactional, chặn sửa slot đang giữ, ghi outbox khi mở lại
└── routes/
    ├── waitlist.routes.js                 # NEW: 8 endpoint
    ├── appointments.routes.js             # Extend: gọi processSlotFreedEvents() sau khi hủy
    └── doctors.routes.js                  # Extend: gọi processSlotFreedEvents() sau khi sửa slot
public/
├── index.html, js/main.js, js/state.js    # Extend: panel, nút, nhãn tiếng Việt
└── js/views/waitlist.js                   # NEW: UI bệnh nhân + nhân viên
tests/
├── api.test.js                            # 14 test cũ — không sửa
└── waitlist.test.js                       # NEW: 19 test theo AC + BR + đồng thời
```

**Structure Decision**: giữ nguyên cấu trúc single project hiện có của MedBook (route → service →
repository, frontend thuần trong `public/`). Không tạo thư mục hay lớp mới ngoài 4 file NEW ở trên.

## Complexity Tracking

> Không có vi phạm constitution — để trống.

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| — | — | — |
