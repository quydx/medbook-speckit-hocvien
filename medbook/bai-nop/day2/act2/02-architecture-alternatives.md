# Architecture Alternatives — Dynamic Appointment Rescheduling & Waiting List Management

> **Vai trò:** Software Architect.
> **Activity 2 — Bước 2.** Input: Impact Analysis (`08-impact-analysis.md`) đã xác nhận.
> **Quy ước:** 3 phương án khác nhau về cách tổ chức/phối hợp thành phần, không chỉ khác chi tiết triển khai. Không chọn phương án cuối cùng ở bước này. Ưu tiên Reuse, hạn chế thay đổi public API/DB, không thêm component nếu không cần thiết.
> **Ràng buộc chung cho cả 3 phương án** (đã chốt ở Activity 1, không tái đàm phán ở đây): cơ chế kích hoạt phải **đồng bộ, trong vòng đời một HTTP request**, **không** dùng cron/queue/background worker (Log Q29, Nguyên tắc II — không thêm runtime dependency); chỉ slot **vừa giải phóng** (hủy lịch hoặc Staff mở lại) kích hoạt (Log Q9, Q20); không đổi `slots.status` (Log Q21).

Cả 3 phương án đều cần: 3 bảng mới (`waitlist_entries`, `waitlist_offers`, `waitlist_audit_log`), route mới `waitlist.routes.js`, và đều phải tái dùng logic tạo `appointments.booked` hiện có khi một đề xuất được chấp nhận. Sự khác biệt nằm ở **cách slot-được-giải-phóng truyền tín hiệu tới logic waitlist**.

---

## Architecture Alternatives

| | **Option A — Gọi trực tiếp đồng bộ** | **Option B — Tính toán tại thời điểm đọc (lazy pull)** | **Option C — Outbox nội bộ + xử lý đồng bộ ngay sau** |
|---|---|---|---|
| **Ý tưởng chính** | `appointmentService`/`slotService` gọi trực tiếp một `waitlistService` mới ngay trong giao dịch hiện có, ngay sau khi slot chuyển `available` | Không đụng vào luồng hủy/mở slot. Việc "ai là ứng viên phù hợp cho slot này" được tính **mỗi khi có người đọc** (vd. Patient gọi `GET /api/waitlist/my-status`, hoặc Staff gọi `GET /api/waitlist`) | `appointmentService`/`slotService` chỉ ghi một dòng "slot vừa giải phóng" vào bảng `waitlist_slot_events` (domain-agnostic) trong giao dịch hiện có; ngay sau khi route trả response, cùng request đó gọi tiếp `waitlistService.processSlotFreedEvents()` để xử lý các dòng event chưa xử lý |
| **Reuse** | Pattern giao dịch "khóa dòng → kiểm tra → ghi" nguyên bản; `appointmentRepository`, `slotRepository` | Toàn bộ `appointmentService`/`slotService` **giữ nguyên 100%**, không một dòng nào bị sửa | Pattern giao dịch nguyên bản; thêm 1 bảng outbox nhỏ, domain-agnostic (không chứa logic nghiệp vụ waitlist) |
| **Extend/New** | Extend: `cancelAppointment`, `updateSlot` (gọi `waitlistService.matchAndOffer`). New: `waitlistService`, `waitlistRepository`, 3 bảng, routes | Extend: **không có**. New: `waitlistService` (bao gồm hàm tính-và-tạo-offer được gọi từ các endpoint đọc mới), `waitlistRepository`, 3 bảng, routes | Extend: `cancelAppointment`, `updateSlot` (chỉ thêm 1 câu `insert` vào outbox, không gọi sang domain waitlist). New: `waitlistService`, `waitlistRepository`, 4 bảng (thêm `waitlist_slot_events`), routes |
| **Integration Approach** | Gọi hàm trực tiếp (function call), cùng connection/transaction | Không tích hợp ở write-path; tích hợp hoàn toàn ở read-path của các endpoint waitlist mới | Ghi outbox trong transaction hiện có (tích hợp tối thiểu) → đọc & xử lý outbox ngay sau, trong tầng waitlist (tích hợp tách biệt hoàn toàn khỏi `appointmentService`/`slotService`) |
| **Requirement** | US-07/US-08, AC-01→AC-06 (toàn bộ luồng Offer–Response) | US-07/US-08, AC-01→AC-06 — nhưng lệch với ý định "ngay khi slot trống" của Business Goal | US-07/US-08, AC-01→AC-06; thêm lợi ích phụ cho US-13 (audit "khi nào slot trống" có sẵn) |
| **Ưu điểm** | Đơn giản nhất, ít bảng nhất, dễ trace nhất (1 lần gọi = 1 kết quả); độ trễ phát hiện = 0 | **Không chạm** `appointmentService`/`slotService` — rủi ro regression lên 2 luồng có test (F-2, F-4) gần như bằng 0; cô lập hoàn toàn để test | Tách biệt domain rõ ràng nhất — `appointmentService`/`slotService` không cần biết gì về waitlist, chỉ "thông báo sự kiện"; giữ được quy ước hiện có "service không gọi service khác" ở mức ý nghĩa (gọi outbox, không gọi domain khác); có sẵn audit trail sự kiện |
| **Hạn chế** | Phá quy ước hiện có "service không gọi service khác" (06-thanh-phan-va-luong.md §4); `updateSlot` hiện chưa có giao dịch (HT-GAP-10) — buộc phải vá luôn khi Extend, tăng phạm vi thay đổi trên 1 endpoint đã có test | Để đúng (tránh 2 người đọc cùng lúc tính ra cùng 1 kết quả), hàm tính-offer vẫn phải tự mở khóa dòng/giao dịch riêng — không đơn giản như vẻ ngoài; độ trễ phát hiện phụ thuộc hoàn toàn vào việc có ai gọi endpoint đọc hay không (không có gì đảm bảo "ngay khi trống" nếu không ai đang mở app) | Nhiều hơn 1 bảng và 1 lượt gọi gián tiếp so với Option A; vẫn phải vá `updateSlot` (HT-GAP-10) như Option A vì vẫn Extend đúng 2 điểm nối đó |
| **Trade-off** | Đơn giản ⇄ chặt (coupling) | Tách biệt an toàn ⇄ đúng-đắn-thời-gian-thực (có thể không "ngay" như Business Goal kỳ vọng) và vẫn cần xử lý khóa dòng đúng ở read-path | Tách biệt ⇄ thêm 1 bảng + 1 lớp gián tiếp |
| **Risk/Assumption** | **[Cần xác nhận]** OQ-ARCH-01 (nhiều offer treo cùng lúc) áp dụng như nhau cho cả 3 phương án | Risk kỹ thuật: nếu không ai gọi endpoint đọc trong nhiều giờ, slot trống không được lấp mặc dù có ứng viên phù hợp — **mâu thuẫn trực tiếp với Business Goal** ("giảm thời gian điều phối", "ngay khi slot trống" — Log Q29 xác nhận ý định "ngay") → nên coi là rủi ro cao, không chỉ là trade-off | Risk thấp hơn A/B về coupling nhưng vẫn cần `updateSlot` chạy trong giao dịch — nếu nhóm không muốn vá HT-GAP-10 ngay, cả Option A và C đều bị cản |

---

## Nhận xét khách quan trước khi sang Bước 3 (không phải quyết định cuối cùng)

- **Option B có một vấn đề về đúng-đắn, không chỉ về trade-off:** nó không thỏa Business Goal "tự động xác định... ngay khi slot trống" nếu không có cơ chế nào khác đảm bảo client gọi lại đúng lúc (không có WebSocket/push vì Nguyên tắc II cấm thêm dependency). Cần nêu rõ với nhóm ở Human Checkpoint liệu đây có bị loại ngay hay vẫn giữ để so sánh định lượng ở Bước 3.
- **Option A và C đều đụng đến cùng 2 điểm nối (F-2, F-4)** và đều cần quyết định cách xử lý HT-GAP-10 (`updateSlot` chưa có giao dịch) — đây là điểm chung cần giải quyết dù chọn A hay C.
- Không có phương án nào tạo API/Event hoàn toàn mới kiểu "message queue" — đúng với ràng buộc không thêm runtime dependency.

## Human Checkpoint

- [ ] 3 phương án có thực sự khác nhau về cách tổ chức (không chỉ chi tiết code)? → Có: A = gọi trực tiếp, B = tính tại thời điểm đọc, C = outbox nội bộ.
- [ ] AI có bỏ sót khả năng Reuse nào không? → Không phát hiện thêm; cả 3 đều reuse tối đa pattern giao dịch và repository hiện có.
- [ ] Có component/service mới nào chưa thực sự cần thiết không? → `waitlist_slot_events` (chỉ ở Option C) là bảng duy nhất có thể tranh luận là "thêm nếu không cần" — sẽ cân nhắc ở Bước 3.
- [ ] Phương án nào gây thay đổi quá lớn so với Requirement? → Không phương án nào đổi public API hiện có; cả 3 chỉ Extend đúng 2 hàm nội bộ (hoặc 0 hàm với Option B).
- [ ] OQ-ARCH-01 và rủi ro "đúng-đắn-thời-gian-thực" của Option B có thể làm thay đổi tính khả thi — **đưa cả hai sang Bước 3 để đánh giá định lượng**, không tự loại ở đây.
