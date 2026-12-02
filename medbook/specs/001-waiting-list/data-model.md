# Data Model: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Date**: 2026-12-02

4 bảng mới + 1 unique partial index (hiện thực tại `src/db/migrate.js`). **Không đổi schema** của
`patients`, `doctors`, `specializations`, `slots`, `appointments`, `users` (Nguyên tắc I, research R-3).

## Sơ đồ quan hệ

```mermaid
erDiagram
    patients ||--o{ waitlist_entries : "ghi danh"
    specializations ||--o{ waitlist_entries : "chờ chuyên khoa"
    doctors |o--o{ waitlist_entries : "tùy chọn bác sĩ"
    waitlist_entries ||--o{ waitlist_offers : "nhận đề xuất"
    slots ||--o{ waitlist_offers : "được đề xuất"
    slots ||--o{ waitlist_slot_events : "được giải phóng"
    waitlist_entries |o--o{ waitlist_audit_log : "nhật ký"
    users |o--o{ waitlist_audit_log : "người thực hiện"
```

## 1. `waitlist_entries` — Mục chờ

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | serial | PK | |
| `patient_id` | integer | NOT NULL, FK `patients(id)` | Bệnh nhân chờ |
| `specialization_id` | integer | NOT NULL, FK `specializations(id)` | Chuyên khoa chờ |
| `doctor_id` | integer | FK `doctors(id)`, NULL = bác sĩ nào cũng được | Phải thuộc đúng `specialization_id` (kiểm tra ở service) |
| `priority` | text | NOT NULL, default `thuong`, CHECK ∈ (`khan_cap`,`uu_tien`,`thuong`) | Mức ưu tiên y tế — chỉ staff gán (BR-02); **không bao giờ trả cho patient** (BR-08) |
| `status` | text | NOT NULL, default `dang_cho`, CHECK ∈ (`dang_cho`,`da_nhan`,`da_rut`) | |
| `created_at` | timestamptz | NOT NULL, default `now()` | Mốc "thời gian chờ" cho xếp hạng |

**Chuyển trạng thái:**

```mermaid
stateDiagram-v2
    [*] --> dang_cho : ghi danh (patient/staff)
    dang_cho --> da_nhan : chấp nhận một đề xuất (AC-01)
    dang_cho --> da_rut : patient rút / staff xóa (AC-03, US-14)
    dang_cho --> dang_cho : đề xuất bị từ chối / hết hạn (AC-02, AC-04)
    da_nhan --> [*]
    da_rut --> [*]
```

Đổi `priority` chỉ hợp lệ khi `status = dang_cho` (409 nếu không).

## 2. `waitlist_offers` — Đề xuất

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | serial | PK | |
| `waitlist_entry_id` | integer | NOT NULL, FK `waitlist_entries(id)` | |
| `slot_id` | integer | NOT NULL, FK `slots(id)` | |
| `status` | text | NOT NULL, default `dang_cho`, CHECK ∈ (`dang_cho`,`da_nhan`,`tu_choi`,`het_han`,`huy`) | |
| `offered_at` | timestamptz | NOT NULL, default `now()` | |
| `expires_at` | timestamptz | NOT NULL | `offered_at + WAITLIST_OFFER_TTL_MINUTES` (mặc định 30, UTC) |

**Index:** `one_active_offer_per_slot` — `unique (slot_id) where status = 'dang_cho'` (BR-04, ràng buộc C-1:
một slot tối đa một đề xuất đang chờ = cơ chế "giữ slot riêng").

**Chuyển trạng thái** (mọi chuyển đổi trong giao dịch, khóa entry → offer → slot):

```mermaid
stateDiagram-v2
    [*] --> dang_cho : Offer Engine chọn ứng viên (BR-03)
    dang_cho --> da_nhan : chủ đề xuất chấp nhận, còn hạn, slot còn available (AC-01)
    dang_cho --> tu_choi : chủ đề xuất từ chối (AC-02)
    dang_cho --> het_han : lazy-check thấy expires_at < now() (AC-04)
    dang_cho --> huy : mục chờ bị rút (AC-03) / cùng mục chờ chấp nhận đề xuất khác (OQ-ARCH-01)
```

Mọi chuyển ra khỏi `dang_cho` trừ `da_nhan` đều ghi một dòng `waitlist_slot_events` cho slot đó → Offer
Engine chuyển người kế tiếp (US-08).

## 3. `waitlist_slot_events` — Outbox "slot vừa được giải phóng"

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | serial | PK | |
| `slot_id` | integer | NOT NULL, FK `slots(id)` | |
| `created_at` | timestamptz | NOT NULL, default `now()` | |
| `processed_at` | timestamptz | NULL = chưa xử lý | |

**Ai ghi:** `appointmentService.cancelAppointment` (hủy lịch), `slotService.updateSlot` (mở lại slot đã
chặn — chỉ khi trạng thái thật sự đổi sang `available`, BR-01), và `waitlistService` (từ chối/hết hạn/rút/
hủy hộ). **Ai đọc:** `waitlistService.processSlotFreedEvents()` — `for update skip locked`, một event mỗi
giao dịch, đánh dấu `processed_at` dù có tạo đề xuất hay không.

## 4. `waitlist_audit_log` — Nhật ký

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | serial | PK | |
| `waitlist_entry_id` | integer | FK `waitlist_entries(id)`, NULL được | |
| `action` | text | NOT NULL | `entry_added`, `priority_changed`, `entry_withdrawn`, `entry_removed_by_staff`, `offer_created`, `offer_accepted`, `offer_rejected`, `offer_expired` |
| `actor_user_id` | integer | FK `users(id)`, NULL = hệ thống | |
| `detail` | jsonb | | ví dụ `{ offerId, slotId, appointmentId, from, to }` |
| `created_at` | timestamptz | NOT NULL, default `now()` | |

Lưu vô thời hạn, chỉ `staff` đọc (BR-08, Log Q34, Q43).

## Quy tắc kiểm tra dữ liệu (validation)

| Quy tắc | Nơi kiểm tra | Lỗi |
|---|---|---|
| `specializationId` bắt buộc; staff phải gửi `patientId` | `waitlistService.addEntry` | 400 |
| `priority` ∈ 3 giá trị, thiếu thì mặc định `thuong` | `waitlistService.normalizePriority` | 400 "Mức ưu tiên không hợp lệ" |
| Patient gửi `priority` bị bỏ qua (BR-02) | `waitlist.routes.js` (chỉ chuyển `priority` khi role = staff) | — |
| `doctorId` thuộc đúng `specializationId` | `waitlistRepository.doctorBelongsToSpecialization` | 400 "Bác sĩ không thuộc chuyên khoa đã chọn" |
| Chỉ chủ đề xuất được chấp nhận/từ chối | `acceptOffer` / `rejectOffer` | 403 |
| Bệnh nhân chỉ rút mục của mình | `removeEntry` | 403 |
| Một slot tối đa một đề xuất `dang_cho` | unique index + kiểm tra trong giao dịch | — |

## Thay đổi đọc/ghi trên bảng cũ (không đổi schema)

- `slots`: `listAvailable` / `listAvailableByDoctor` loại slot đang có đề xuất `dang_cho`; `updateSlot` chạy
  trong giao dịch có khóa dòng (vá `HT-GAP-10`).
- `appointments`: chấp nhận đề xuất tạo lịch hẹn `booked`, `type = in_person`, giống luồng đặt thường (BR-06).
- `seed.js`: thêm 4 bảng mới vào danh sách truncate khi `reset`.
