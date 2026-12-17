# Task Plan — Bước 0: Task Planning và Decomposition

> **Activity:** WB-3 · Activity 1 – AI-Assisted Development · **Bước 0**
> **Ngày:** 2026-12-08 · **Vai AI:** Technical Lead · **Vai Human:** nhóm Developer (Tech Lead duyệt)
> **Input:** AI-Ready Specification Package `spec/waitlist-feature.md` (BR-01→08, US-01→15, AC-01→08, mục 4–8) · Architecture Blueprint `bai-nop/day2/activity2-Architecture-Blueprint/04-architecture-blueprint.md` (Option C: outbox + xử lý đồng bộ sau commit, không tiến trình nền) · mã nguồn MedBook hiện tại (nhánh `main`, commit `cd4f05c`)

## 1. Prompt đã dùng

> Bạn là một Technical Lead đang lập kế hoạch phát triển chức năng Dynamic Appointment Rescheduling & Waiting List Management cho hệ thống MedBook. Dựa trên AI-Ready Specification Package và Architecture Blueprint, hãy phân rã feature thành các coding tasks có thể triển khai độc lập. Không sinh mã nguồn. Đối với mỗi task, hãy xác định: mục tiêu, User Story và Acceptance Criteria liên quan, thành phần chính bị ảnh hưởng, các task phụ thuộc, mức độ ưu tiên, ước lượng độ phức tạp (Low / Medium / High). Cuối cùng, đề xuất một coding task phù hợp nhất để thực hiện trong phạm vi workshop và giải thích lý do lựa chọn.
>
> *Bổ sung của nhóm:* Repo đã có bản nền của feature. Với mỗi task, đối chiếu với mã nguồn và ghi **trạng thái hiện tại** (đã có / còn thiếu), để chọn task đúng phần còn thiếu.

## 2. Danh sách Coding Tasks

| ID | Task | Mục tiêu | US / AC | Thành phần bị ảnh hưởng | Phụ thuộc | Ưu tiên | Độ phức tạp | Trạng thái trong repo |
| --- | --- | --- | --- | --- | --- | :---: | :---: | --- |
| T1 | Data model hàng chờ | 4 bảng mới và index `one_active_offer_per_slot` (spec §4) | nền cho mọi US | DB: `migrate.js`, `seed.js` | — | P0 | Low | ✅ Đã có |
| T2 | Repository hàng chờ | SQL tham số hóa cho 4 bảng mới | nền | `waitlistRepository.js` | T1 | P0 | Medium | ✅ Đã có |
| T3 | Ghi danh / rút / đổi ưu tiên | Patient và staff ghi danh, rút, xóa mục; staff đổi mức ưu tiên | US-01, 02, 09, 11, 14 · AC-03 · BR-02 | API `POST/GET /waitlist/entries`, `PUT …/priority`, `POST …/cancel` · Service | T2 | P0 | Medium | ✅ Đã có |
| T4 | Offer Engine và outbox | Slot được giải phóng thì ghi outbox, chọn ứng viên đứng đầu và tạo đề xuất | US-07, 08 · AC-06 · BR-01, 03, 04 | `waitlistService.processSlotFreedEvents`, `appointmentService.cancelAppointment`, `slotService.updateSlot`, 2 route cũ | T2 | P0 | High | ✅ Đã có |
| T5 | Chấp nhận / từ chối đề xuất | Bệnh nhân phản hồi đề xuất của chính mình | US-05, 06 · AC-01, 02, 07 · BR-06 | API `POST /waitlist/offers/:id/accept|reject` · Service | T4 | P0 | High | ✅ Đã có |
| T6 | Giữ slot riêng | Slot có đề xuất `dang_cho` thì bị ẩn khỏi danh sách, không đặt được, staff không sửa được | US-15 · AC-05 · BR-07 | `slotRepository.listAvailable*`, `bookAppointment`, `updateSlot` | T4 | P0 | Medium | ✅ Đã có |
| **T7** | **Hết hạn đề xuất (lazy-check)** | Đề xuất quá 30 phút được đóng và chuyển cho người kế tiếp **ngay khi có request chạm tới** | **US-08 · AC-04, AC-06 · BR-05, BR-07** | Service `expireIfNeeded` · các điểm chạm | T4, T5, T6 | P0 | Medium | ⚠️ **Một phần** — mục 3 |
| T8 | Trạng thái của tôi + che ưu tiên | Bệnh nhân xem mục chờ và đề xuất, không lộ ưu tiên | US-03, 04 · AC-08 · BR-08 | API `GET /waitlist/my-status` | T5 | P1 | Low | ✅ Đã có (OQ-05: nhiều dòng/1 mục — TECH DEBT) |
| T9 | Staff xem hàng chờ + audit log | Danh sách hàng chờ, audit log chỉ staff xem | US-10, 13 · BR-08 | API `GET /waitlist/entries`, `GET /waitlist/audit-log` | T2 | P1 | Low | ✅ Đã có |
| T10 | UI tối thiểu hai vai trò | Ghi danh, thẻ đề xuất có đếm ngược, accept/reject; staff thêm/đổi/xóa | US-01→06, 09→14 | `public/js/views/waitlist.js`, `index.html`, `main.js` | T3, T5, T8, T9 | P1 | Medium | ✅ Đã có |
| T11 | Kiểm thử tích hợp theo AC | Test AC-01→08 và đồng thời | tất cả | `tests/waitlist.test.js` | từng task | P0 | Medium | ✅ 19 test, 33/33 pass (chạy lại 2026-12-08) |

## 3. Khoảng trống phát hiện khi đối chiếu (căn cứ chọn task)

AI đối chiếu BR-05 và AC-04 với code, sau đó chạy thử để kiểm chứng.

- **Code hiện tại:** `expireIfNeeded` chỉ được gọi từ 3 chỗ: `acceptOffer`, `rejectOffer` và `myStatus`. Cả 3 chỗ đều phải do **chính chủ đề xuất** gọi.
- **Hệ quả:** nếu chủ đề xuất không bao giờ mở app, đề xuất đó ở trạng thái `dang_cho` **mãi mãi**. Khi đó:
  - slot bị ẩn khỏi danh sách công khai;
  - người khác đặt slot nhận 409;
  - staff sửa slot nhận 409;
  - người kế tiếp trong hàng chờ **không bao giờ** nhận được đề xuất.
- **Mâu thuẫn với spec:**
  - AC-04 yêu cầu "slot S thôi được giữ riêng cho X … hệ thống gửi đề xuất cho ứng viên kế tiếp";
  - BR-07 chỉ cho giữ slot "trong suốt thời gian" của một đề xuất còn hạn;
  - US-08 yêu cầu chuyển sang người kế tiếp khi hết hạn.
- **Bằng chứng chạy thật** (script tái hiện, DB thật, 2026-12-08). Đề xuất đã quá hạn 1 giờ:

```
slot 2 visible in public list: false
Huy books slot 2 -> 409 Khung giờ đã được đặt
Staff PUT slot 2 -> 409 Slot đang được giữ cho một đề xuất danh sách chờ
offers: [ { id: 1, status: 'dang_cho', overdue: true } ]
```

Đây cũng là câu hỏi CHK012 còn mở trong `bai-nop/day3/summary.md`: *"Một slot có thể bị giữ tối đa bao lâu khi đề xuất đã quá hạn mà không ai mở app?"*

## 4. Dependency giữa các task

```
T1 ─► T2 ─┬─► T3 ─────────────────────────────┐
          ├─► T4 ─┬─► T5 ─┬─► T7 (lazy-check) │
          │       └─► T6 ─┘                   ├─► T10 (UI) ─► T11 (test)
          └─► T9 ──────────► T8 ──────────────┘
```

**Thứ tự triển khai đề xuất:** T1 → T2 → T4 → T6 → T5 → **T7** → T3 → T8 → T9 → T10. T11 viết song song với từng task.
**Phần còn lại của T7** chỉ phụ thuộc T4, T5, T6, cả ba đã có. Vì vậy T7 làm độc lập được, không cần chờ task nào.

## 5. Coding Task được lựa chọn

| | |
| --- | --- |
| **Task ID** | **T7b** (phần còn thiếu của T7) |
| **Task name** | Lazy-expiry tại các điểm chạm slot — giải phóng slot bị giữ bởi đề xuất quá hạn |
| **Task objective** | Khi có request chạm tới một slot, hệ thống đóng đề xuất quá hạn của slot đó **trước** khi xử lý, rồi chuyển đề xuất sang ứng viên kế tiếp. Nếu không còn ứng viên, slot hiện lại công khai. Có 3 điểm chạm: xem danh sách slot trống công khai, đặt lịch, staff sửa slot. Không thêm tiến trình nền |
| **Related User Story** | **US-08** — *Là Medical Staff, tôi muốn hệ thống tự động chuyển đề xuất sang bệnh nhân kế tiếp khi bị từ chối hoặc hết hạn* (kèm US-15 ở phía giữ slot) |
| **Acceptance Criteria** | **AC-04** (Timeout), **AC-06** (hết ứng viên thì slot công khai lại) |
| **Business Rules** | **BR-05** (30 phút, lazy-check, không cron), **BR-07** (chỉ giữ slot trong thời hạn đề xuất), BR-03 (xếp hạng người kế tiếp — tái dùng), BR-08 (audit `offer_expired` — tái dùng) |
| **Độ phức tạp · ưu tiên** | Medium · P0 |

**Lý do chọn:**
1. Đây là **task duy nhất còn thiếu** có ảnh hưởng tới AC bắt buộc. Các task khác đã có code và test pass.
2. Lỗi hiện tại phá **mục tiêu kinh doanh cốt lõi**: slot bị khóa vô thời hạn, nghĩa là đúng hệ quả "khung giờ khám bị bỏ trống" mà feature sinh ra để xử lý.
3. Vừa thời lượng workshop: chạm khoảng 4 file, tái dùng `expireIfNeeded` và `processSlotFreedEvents`, không đổi schema hay hợp đồng API.
4. Kiểm thử độc lập được qua API: giả lập quá hạn bằng cách ghi thẳng `expires_at`, theo NFR-6.

**Ngoài phạm vi task này:** tiến trình nền hoặc cron (bị cấm bởi BR-05 và NFR-2) · OQ-05 (nhiều dòng trong my-status) · OQ-01 (chọn hình thức khám khi accept) · màn hình staff `GET /slots`, `GET /waitlist/entries` (xem development-context §9, Q-1).

## 6. Human Review

| Câu hỏi review (WB-3) | Kết luận của nhóm |
| --- | --- |
| Feature đã được phân rã thành các task hợp lý chưa? | ✅ Có. 11 task bám đúng component mapping ở spec §6. Mỗi task có trạng thái đã đối chiếu với code |
| Mỗi task có phạm vi rõ ràng và triển khai độc lập được không? | ✅ Có. T1, T2 là nền; các task còn lại tách theo US và endpoint |
| Dependency giữa các task đã chính xác chưa? | ✅ Đã kiểm tra lại: T7 cần T6, vì giữ slot là thứ T7 giải phóng. AI ban đầu bỏ sót cạnh T6 → T7; nhóm đã thêm |
| Task được chọn có vừa thời lượng workshop không? | ✅ Medium, khoảng 4 file, không đổi schema |
| Task có bám sát User Story và AC không? | ✅ US-08, AC-04, AC-06; căn cứ là bằng chứng chạy thật ở mục 3 |
| Có task nào vượt ngoài phạm vi feature không? | ❌ Không. AI có gợi ý thêm "cron quét đề xuất quá hạn mỗi phút"; nhóm **từ chối** vì vi phạm BR-05, NFR-2 và Nguyên tắc II (không thêm tiến trình nền) |
| Nhóm đã thống nhất Coding Task chưa? | ✅ **Chốt T7b** |

**Team decision:** ☑ Chọn **T7b – Lazy-expiry tại các điểm chạm slot** · Người duyệt: nhóm (Tech Lead) · 2026-12-08
