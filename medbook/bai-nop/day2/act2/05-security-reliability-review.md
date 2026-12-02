# Security and Reliability Review — Dynamic Appointment Rescheduling & Waiting List Management

> **Vai trò:** Software Architect + AI review hỗ trợ.
> **Activity 2 — Bước 5.1.** Input: Requirement Context (`01-07`) + Design Context (`08-11`).
> **Quy ước:** AI phát hiện rủi ro và đề xuất mitigation. Human xác nhận mức độ rủi ro, chấp nhận/từ chối, chọn biện pháp xử lý, quyết định trade-off. Không tự đổi Business Rule — thiếu thông tin ghi "Open Question".

---

## 1. Review theo 4 góc nhìn

| # | Góc nhìn | Mô tả rủi ro | Thành phần/luồng ảnh hưởng | Mức độ | Biện pháp giảm thiểu | Human cần quyết định? |
|---|---|---|---|:---:|---|:---:|
| SEC-1 | Security & Privacy | Giả mạo quyền sở hữu offer qua header `X-Demo-User-Id` dễ giả mạo (HT-GAP-12) | `waitlistService.acceptOffer/rejectOffer/withdraw` | High | Đã thiết kế: kiểm tra `patientId` khớp `req.user` ở tầng service trước khi xử lý (AC-07) | Không — đã quyết ở Log Q44 |
| SEC-2 | Security & Privacy | Lộ mức ưu tiên y tế (dữ liệu nhạy cảm) qua endpoint mới nếu thiếu kiểm tra | `GET /api/waitlist/my-status`, `GET /api/waitlist` (staff), `GET /api/waitlist/audit-log` | Medium | `my-status` loại trường `priority` khỏi response (AC-08); 2 endpoint còn lại chỉ `requireRole('staff')` — tái dùng middleware hiện có | Không — đã quyết ở Log Q43, Q45 |
| CONC-1 | Concurrency & Data Consistency | Một entry nhận ≥2 offer đồng thời (Log Q36) và accept gần như cùng lúc → có thể vô tình giữ ≥2 lịch hẹn mới | `waitlistService.acceptOffer` × 2 lần gọi gần nhau | **High** | Chưa có — phụ thuộc **OQ-ARCH-01** (xem Scenario 1 bên dưới) | **Có** |
| CONC-2 | Concurrency & Data Consistency | Vá HT-GAP-10 không triệt để (chỉ bọc nhánh "mở lại" mà bỏ sót nhánh "chặn giờ"/"đổi giờ" của `updateSlot`) vẫn để lại khe hở ở các nhánh đó | `slotService.updateSlot` | Medium | Review code theo đúng từng nhánh; viết test riêng cho mỗi nhánh sau khi vá (Nguyên tắc VIII) | Không — là việc triển khai |
| FAIL-1 | Failure Handling & Recovery | Process crash/lỗi sau khi outbox `waitlist_slot_events` đã commit nhưng trước khi `processSlotFreedEvents` chạy xong trong cùng request → event tồn đọng vĩnh viễn (không có cron xử lý lại, theo chủ ý Log Q29) | Toàn bộ Main Flow bước 4–7 (`11-architecture-blueprint.md` §2) | Medium | **[Cần xác nhận]** Đề xuất: mọi endpoint đọc liên quan (`GET /api/waitlist`, `GET /api/slots/available`) tự quét và xử lý event tồn đọng (`processed_at is null`) mỗi khi được gọi — "lazy sweep", nhất quán với triết lý lazy-check đã chọn (Log Q29/Q35), không cần tác vụ nền mới | **Có** |
| FAIL-2 | Failure Handling & Recovery | Lỗi giữa lúc accept và tạo `appointments.booked` | `waitlistService.acceptOffer` | Low | Tái dùng đúng pattern giao dịch hiện có → lỗi giữa đường tự `rollback` toàn bộ, không có trạng thái nửa vời (nhất quán Log Q42) | Không |
| BIZ-1 | Business Risks | (= CONC-1 nhìn từ góc nghiệp vụ) Bệnh nhân vô tình nhận nhiều hơn 1 lịch hẹn mới nếu accept nhiều offer | Trải nghiệm bệnh nhân, uy tín hệ thống | High | Xem Scenario 1 | **Có** |
| BIZ-2 | Business Risks | Thời hạn phản hồi 30 phút tính từ lúc **tạo** offer, không phải lúc bệnh nhân **thấy** offer — nếu bệnh nhân mở app muộn, thời gian phản hồi thực tế ngắn hơn 30 phút danh nghĩa | Trải nghiệm bệnh nhân, công bằng | Medium | Hiển thị rõ `expires_at` tuyệt đối trên giao diện; xem Scenario 2 | **Có** |

---

## 2. Top Risk Review — 3 tình huống bắt buộc

| Tình huống rủi ro | Tác động | Mitigation đề xuất | Human cần quyết định? |
|---|---|---|:---:|
| **Hai bệnh nhân chấp nhận cùng một slot gần như đồng thời.** Vì `waitlist_offers` có ràng buộc duy nhất "tối đa 1 offer `dang_cho`/slot" (C-1) và luôn khóa dòng slot trước khi tạo offer, **2 bệnh nhân khác nhau không thể cùng giữ offer cho 1 slot** — rủi ro thật nằm ở biến thể: **cùng 1 bệnh nhân** nhận 2 offer cho 2 slot khác nhau (Log Q36 cho phép) và accept cả hai gần như cùng lúc | Bệnh nhân vô tình có 2 lịch hẹn mới trong khi chỉ cần 1; gây nhầm lẫn, có thể phải gọi Staff để hủy 1 — đi ngược mục tiêu "giảm khối lượng công việc nhân viên" | Trường hợp 2 bệnh nhân khác nhau: đã an toàn nhờ khóa dòng slot + ràng buộc duy nhất C-1 (bên thua cuộc nhận 409 "đề xuất đã được xử lý", không có dữ liệu sai). Trường hợp 1 bệnh nhân/2 slot: **chưa có Business Rule** xử lý — cần trả lời OQ-ARCH-01 (tự hủy các offer khác của entry khi 1 được accept, hoặc chấp nhận để bệnh nhân tự hủy lịch dư qua chức năng hủy lịch hiện có) | **Có — OQ-ARCH-01** |
| **Notification gửi thất bại nhưng offer vẫn đang đếm thời gian.** Hệ thống hiện tại **không** có kênh gửi chủ động (in-app only, Log Q6) — không có bước "gửi" độc lập có thể lỗi. Nhưng đồng hồ 30 phút bắt đầu từ lúc **tạo** offer, không phải lúc bệnh nhân **nhìn thấy** nó — nếu bệnh nhân mở app muộn (hoặc gặp lỗi đọc tạm thời), thời gian phản hồi thực tế của họ ngắn hơn 30 phút danh nghĩa | Bệnh nhân mất cơ hội không do lỗi của họ; cảm giác không công bằng, đặc biệt nếu offer hết hạn ngay khi họ vừa thấy | Hiển thị rõ mốc `expires_at` tuyệt đối (không chỉ "còn X phút") để bệnh nhân biết chính xác hạn, dù xem muộn. **[Cần xác nhận]** liệu đồng hồ 30 phút nên tính từ lúc tạo offer (hiện tại) hay từ lúc bệnh nhân **xem lần đầu** — đây là thay đổi Business Rule (Log Q3/Q19), AI không tự quyết | **Có** |
| **Bệnh nhân chấp nhận offer sau khi offer đã hết hạn.** Thiết kế đã yêu cầu `acceptOffer` kiểm tra `expires_at < now()` **tại thời điểm xử lý** (lazy-check, C-4), không tin thời điểm client gửi request | Nếu kiểm tra bị bỏ sót trong lúc code: có thể tạo lịch hẹn cho người đã bị coi là "hết hạn", hoặc nếu slot đã bị người khác nhận, nhận 409 gây khó hiểu nếu lỗi không phân biệt rõ nguyên nhân | Thiết kế đã có (C-4); bổ sung: trả lỗi 409 **riêng** "Đề xuất đã hết hạn" khác với "Khung giờ đã được đặt" để UX rõ ràng; viết test chuyên biệt cho ca này (Nguyên tắc VIII) | Không — chỉ cần xác nhận sẽ có test riêng |

---

## Human checkpoint

- [ ] **OQ-ARCH-01** và **FAIL-1 (lazy sweep)** cần quyết định trước khi hoàn thiện code `waitlistService` — cả hai đã được đưa trở lại Requirement Clarification Log (xem `02-requirement-clarification-log.md`, mục bổ sung).
- [ ] **BIZ-2** (mốc tính 30 phút) cần Medical Staff/Product Owner xác nhận — hiện giữ hành vi "tính từ lúc tạo" vì đó là điều Log Q3/Q30 đã chốt, nhưng rủi ro công bằng được ghi nhận rõ ở đây để không bị quên.
- [x] SEC-1, SEC-2 không cần quyết định thêm — đã có Business Rule xác nhận.
- [x] FAIL-2, "Bệnh nhân chấp nhận offer sau khi hết hạn" không cần quyết định nghiệp vụ, chỉ cần đảm bảo được triển khai + test đúng như thiết kế.
