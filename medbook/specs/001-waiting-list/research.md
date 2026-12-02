# Research: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Date**: 2026-12-02

Nguồn chính: `bai-nop/day2/act2/02-architecture-alternatives.md`, `03-architecture-decision.md`,
`04-architecture-blueprint.md`. Technical Context không còn mục NEEDS CLARIFICATION nào.

---

## R-1. Kiến trúc kích hoạt Offer Engine

**Decision**: **Phương án C — Outbox nội bộ + xử lý đồng bộ ngay sau commit.**

**Rationale**: Là phương án duy nhất đạt đồng thời độ tin cậy tối đa (đề xuất được tạo ngay trong thao
tác hủy/mở lại, đúng Business Goal "ngay khi slot trống") **và** giữ quy ước "service không gọi service
khác" (Nguyên tắc III): service cũ chỉ ghi một dòng outbox không chứa logic nghiệp vụ. Có thêm audit
trail "khi nào slot trống" cho US-13. Software Architect duyệt ngày 2026-11-25.

**Alternatives considered** (ma trận trọng số, thang 1–5):

| Tiêu chí | Trọng số | A — gọi trực tiếp đồng bộ | B — tính lúc đọc (lazy pull) | **C — outbox + xử lý ngay** |
|---|---:|---:|---:|---:|
| Độ tin cậy / đúng "ngay khi slot trống" | 30% | 5 | 2 | 5 |
| Mức thay đổi hệ thống hiện tại | 25% | 3 | 5 | 4 |
| Bảo trì / tách biệt domain | 20% | 3 | 3 | 5 |
| Đơn giản & thời gian triển khai | 15% | 5 | 3 | 3 |
| Khả năng rollback | 10% | 4 | 5 | 4 |
| **Tổng** | | **4.00** | **3.40** | **4.35** |

- **A** bị loại vì `appointmentService`/`slotService` phải gọi thẳng `waitlistService` — vi phạm Nguyên
  tắc III.
- **B** bị loại vì vấn đề đúng-đắn: không có ai gọi endpoint đọc đúng lúc thì slot trống không được đề
  xuất cho ai — mâu thuẫn Business Goal.
- **Message broker + worker riêng** không được đưa vào ma trận vì vi phạm Nguyên tắc II (thêm dependency
  runtime) và cam kết "một lệnh chạy". **Khi nào nên chuyển sang broker:** nhiều instance server cùng xử
  lý outbox với tải lớn, hoặc cần thông báo đẩy/email — khi đó phải có ADR mới.

**Rủi ro chấp nhận**: phải vá `HT-GAP-10` (`slotService.updateSlot` chưa có giao dịch) cùng đợt — cả A và
C đều cần.

## R-2. Phát hiện hết hạn đề xuất

**Decision**: **Lazy-check** — so `expires_at` với `now()` ngay khi có request chạm tới đề xuất (chấp nhận,
từ chối, xem "danh sách chờ của tôi"); hết hạn thì đóng đề xuất và ghi outbox để chuyển người kế tiếp.
TTL 30 phút, cấu hình bằng biến môi trường `WAITLIST_OFFER_TTL_MINUTES` (mặc định 30).

**Rationale**: Không cần tiến trình nền (Nguyên tắc II); Log Q29 đã chốt. Test giả lập quá hạn bằng cách
ghi lùi `expires_at`, không phải chờ 30 phút thật. Log Q35 tự nhiên được đáp ứng: request đến sau hạn
luôn thấy đề xuất đã hết hạn.

**Alternatives considered**: sweeper `setInterval` trong cùng process — đơn giản nhưng thêm trạng thái chạy
nền, chạy chồng khi nhiều instance, khó test xác định; cron/queue — vi phạm Nguyên tắc II.

**Hệ quả đã biết**: slot của một đề xuất quá hạn vẫn bị "giữ" cho đến khi có request chạm tới nó (nếu bệnh
nhân không bao giờ mở lại app). Chấp nhận ở quy mô demo; ghi nhận cho vòng sau.

## R-3. Biểu diễn "giữ slot riêng"

**Decision**: Không thêm trạng thái mới cho `slots`. Slot đang giữ = slot `available` có một
`waitlist_offers` ở trạng thái `dang_cho`. Unique partial index
`one_active_offer_per_slot on waitlist_offers(slot_id) where status = 'dang_cho'` bảo đảm tối đa một đề xuất
đang chờ mỗi slot. `listAvailable*` thêm điều kiện `not exists` để ẩn slot đang giữ.

**Rationale**: Đổi CHECK constraint `slots.status` sẽ chạm 16 endpoint và 14 test cũ (Log Q21, Nguyên tắc I).
Index đồng thời là lớp phòng thủ cuối theo Nguyên tắc V.

**Alternatives considered**: thêm `slots.status = 'held'` — phá hợp đồng cũ; cờ `held_until` trên `slots` —
vẫn đổi schema bảng cũ và trùng dữ liệu với `waitlist_offers`.

## R-4. An toàn đồng thời và thứ tự khóa

**Decision**:
- Mọi chuyển trạng thái: giao dịch → `select … for update` → kiểm tra → ghi.
- **Thứ tự khóa cố định entry → offer → slot** ở mọi luồng (chấp nhận, từ chối, hết hạn, rút). Để biết
  entry nào cần khóa trước khi khóa offer, đọc offer **không khóa** (`peekOffer`) rồi mới khóa theo thứ tự.
- Lấy event outbox bằng `for update skip locked`, xử lý **một event mỗi giao dịch**, khóa dòng slot trước
  khi quyết định (ràng buộc C-2).

**Rationale**: Bản đầu tiên khóa offer trước entry ở `acceptOffer` nhưng entry trước offer ở `removeEntry`
→ nguy cơ deadlock (phát hiện khi tự review, `2-coding-log.md`). Thứ tự cố định loại bỏ chu trình chờ.

**Alternatives considered**: khóa cấp bảng — quá thô, chặn cả đọc danh sách công khai; isolation
`serializable` + retry — thêm logic retry ở mọi chỗ gọi.

## R-5. Xếp hạng ứng viên (BR-03)

**Decision**: Một câu SQL duy nhất trong giao dịch của event: lọc `status = 'dang_cho'`, đúng chuyên khoa,
`doctor_id is null or doctor_id = slot.doctor_id`, không có lịch hẹn `booked/confirmed` trùng ngày-giờ,
chưa từng được đề xuất slot này; `order by` ưu tiên y tế (khan_cap → uu_tien → thuong) → khớp đúng bác
sĩ → `created_at` → `id`; `limit 1`.

**Rationale**: Theo đúng Log Q1, Q28; tie-break bằng `id` cho kết quả xác định (test được).

**Alternatives considered**: tính điểm tổng hợp có trọng số — không có quyết định nào của Day 2 ủng hộ,
và vi phạm Nguyên tắc VI (tự đặt quy tắc).

## R-6. Nhiều đề xuất đang chờ cho cùng một mục chờ (OQ-ARCH-01)

**Decision**: Khi chấp nhận một đề xuất, hủy (`huy`) mọi đề xuất `dang_cho` khác của **cùng mục chờ** và ghi
outbox cho từng slot bị ảnh hưởng. `[CẦN XÁC NHẬN]` — quyết định do AI đưa ra.

**Rationale**: Mục chờ đã "kết thúc vai trò chờ" sau khi nhận một slot; giữ các đề xuất khác treo vô nghĩa
và khóa oan slot cho người khác.

**Alternatives considered**: để các đề xuất khác tự hết hạn — khóa slot oan tới 30 phút; cấm tạo đề xuất
thứ hai cho cùng mục chờ — trái Log Q36.

## R-7. Kênh thông báo

**Decision**: Chỉ trong ứng dụng; bệnh nhân thấy đề xuất khi mở/tải lại trang "Danh sách chờ của tôi"
(kèm đếm ngược). Không SMS/email/thông báo đẩy (OQ-04, ngoài phạm vi).

**Rationale**: Không có hạ tầng gửi tin, và thêm thư viện gửi tin vi phạm Nguyên tắc II.
