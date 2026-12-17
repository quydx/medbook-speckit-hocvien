# Architecture Evaluation and Decision — Dynamic Appointment Rescheduling & Waiting List Management

> **Vai trò:** Software Architect (đánh giá) + Software Architecture Reviewer độc lập (phản biện).
> **Activity 2 — Bước 3.** Input: Impact Analysis (`08`), Architecture Alternatives A/B/C (`09`).
> **Quy ước:** AI chỉ phân tích và khuyến nghị. Quyết định cuối cùng thuộc về Software Architect (Human).

---

## 1. Tiêu chí đánh giá được chọn (và lý do)

Không dùng toàn bộ danh sách gợi ý trong template — loại **Security & Privacy** khỏi tiêu chí phân biệt, vì AC-07/AC-08 (kiểm tra quyền sở hữu, không lộ mức ưu tiên) được thực hiện ở tầng service **giống nhau ở cả 3 phương án**; tiêu chí này không giúp phân biệt. Giữ 5 tiêu chí thực sự có ý nghĩa với bài toán này:

| Tiêu chí | Trọng số | Vì sao quan trọng ở đây |
|---|---:|---|
| Độ tin cậy / đúng theo đúng ý định "ngay khi slot trống" | 30% | Đây là giá trị kinh doanh cốt lõi (Business Goal); một phương án không đảm bảo "ngay" thì không giải quyết đúng bài toán |
| Mức độ thay đổi hệ thống hiện tại (bảo toàn F-2/F-4 đã có test) | 25% | Nguyên tắc I — không phá 16 endpoint/14 test hiện có; F-2/F-4 là 2 luồng duy nhất bị chạm |
| Khả năng bảo trì / tách biệt domain | 20% | Ảnh hưởng tới việc đọc hiểu và mở rộng code sau này |
| Độ đơn giản & thời gian triển khai | 15% | Workshop/MVP có giới hạn thời gian và nguồn lực |
| Khả năng rollback | 10% | Tính năng mới, nên dễ gỡ nếu phát sinh vấn đề sau khi lên production |

## 2. Trade-off Matrix

| Tiêu chí | Trọng số | Phương án A | Phương án B | Phương án C |
|---|---:|---:|---:|---:|
| Độ tin cậy / đúng-thời-gian-thực | 30% | 5 | 2 | 5 |
| Mức thay đổi hệ thống hiện tại | 25% | 3 | 5 | 4 |
| Khả năng bảo trì / tách biệt domain | 20% | 3 | 3 | 5 |
| Độ đơn giản & thời gian triển khai | 15% | 5 | 3 | 3 |
| Khả năng rollback | 10% | 4 | 5 | 4 |
| **Tổng điểm (có trọng số, /5)** | | **4.00** | **3.40** | **4.35** |

*(Thang 1–5, 5 = tốt nhất. Cách tính điểm thành phần: xem §3.)*

## 3. Phân tích từng phương án

### Phương án A — Gọi trực tiếp đồng bộ
- **Điểm mạnh:** Đơn giản nhất, ít thành phần nhất, độ trễ phát hiện = 0 (đáp ứng đúng "ngay khi slot trống").
- **Hạn chế:** Phá quy ước hiện có "service không gọi service khác"; `appointmentService`/`slotService` phải biết tới `waitlistService` — tăng coupling.
- **Giải thích bằng Impact Analysis:** Đây là cách mở rộng trực tiếp nhất 2 điểm nối F-2/F-4 đã xác định ở Bước 1, không thêm bảng ngoài 3 bảng cốt lõi.
- **Risk/Assumption ảnh hưởng quyết định:** Vẫn phải xử lý HT-GAP-10 (`updateSlot` chưa có giao dịch) khi Extend.
- **Thông tin còn thiếu cần Human xác nhận:** Nhóm có coi trọng việc giữ quy ước "service không gọi service khác" hay không — nếu không, điểm hạn chế chính của A gần như biến mất.

### Phương án B — Tính toán tại thời điểm đọc (lazy pull)
- **Điểm mạnh:** Không chạm `appointmentService`/`slotService` — rủi ro regression trên F-2/F-4 gần như 0.
- **Hạn chế:** Không đảm bảo "ngay khi slot trống" nếu không có ai gọi endpoint đọc đúng lúc — **mâu thuẫn với Business Goal**, đây là vấn đề đúng-đắn, không chỉ là trade-off thẩm mỹ.
- **Giải thích bằng Requirement:** Business Goal (`00` bối cảnh case study) ghi rõ "giảm thời gian điều phối" — một cơ chế phụ thuộc hoàn toàn vào hành vi polling của client đi ngược mục tiêu này.
- **Risk/Assumption ảnh hưởng quyết định:** Giả định "Patient/Staff sẽ mở app thường xuyên đủ để kích hoạt tính toán" chưa có căn cứ nào trong case study — **[Cần xác nhận]**.
- **Thông tin còn thiếu cần Human xác nhận:** Nếu nhóm chấp nhận độ trễ phát hiện không xác định, B mới trở thành lựa chọn khả thi.

### Phương án C — Outbox nội bộ + xử lý đồng bộ ngay sau
- **Điểm mạnh:** Giữ được cả độ tin cậy của A **và** sự tách biệt domain tốt hơn A (service hiện có chỉ ghi 1 dòng domain-agnostic, không gọi thẳng sang domain waitlist); có sẵn audit trail "khi nào slot trống" hữu ích cho US-13.
- **Hạn chế:** Nhiều hơn A đúng 1 bảng (`waitlist_slot_events`) và 1 lớp gián tiếp; thời gian triển khai nhích hơn A một chút.
- **Giải thích bằng Impact Analysis:** Vẫn đụng đúng 2 điểm nối F-2/F-4 như A, nhưng mỗi điểm chỉ thêm một câu `insert` đơn giản thay vì một lời gọi sang domain khác.
- **Risk/Assumption ảnh hưởng quyết định:** Vẫn phải xử lý HT-GAP-10 giống A.
- **Thông tin còn thiếu cần Human xác nhận:** Bảng outbox thêm có xứng đáng với lợi ích tách biệt domain ở quy mô một tính năng MVP, hay là "thêm component khi chưa thực sự cần thiết" (điều Bước 2 yêu cầu tránh)?

## 4. Khuyến nghị (AI) và Rationale

**AI đề xuất Phương án C** (4.35 điểm, cao nhất) — vì đây là phương án duy nhất đạt đồng thời độ tin cậy tối đa (bằng A) **và** mức bảo trì/tách biệt domain tốt nhất, với chi phí chỉ là 1 bảng nhỏ và không có logic nghiệp vụ. Phương án B bị loại khỏi vị trí đề xuất vì vấn đề đúng-đắn (không chỉ là điểm số thấp) — nó không đáp ứng đúng ý định "ngay khi slot trống" của Business Goal.

---

## 5. Phản biện độc lập (Software Architecture Reviewer)

Đóng vai một reviewer độc lập, phản biện khuyến nghị trên:

1. **Giả định chưa hợp lý nhất trong khuyến nghị:** Việc gán trọng số 20% cho "khả năng bảo trì/tách biệt domain" giả định rằng quy ước "service không gọi service khác" có giá trị bảo trì thật — nhưng đây **không phải một ADR**, chỉ là một quan sát về code hiện tại (`06-thanh-phan-va-luong.md` §4, do 2 service hiện có chưa từng cần gọi nhau, không phải vì có chủ đích tách biệt). Nếu quy ước này không thực sự là một nguyên tắc nhóm cam kết giữ, lợi thế 20% của Option C so với A bị thổi phồng.
2. **Rủi ro bị bỏ sót:** Cả A và C đều yêu cầu vá HT-GAP-10 (bọc `updateSlot` trong giao dịch) — đây là một thay đổi trên một **endpoint đã có test** (`PUT /api/slots/:id`, HT-API-11), tự nó có rủi ro regression độc lập với việc chọn phương án nào. Bảng điểm ở trên **chưa định lượng riêng** rủi ro này; nó ảnh hưởng A và C như nhau nhưng không ảnh hưởng B — nếu nhóm rất ngại đụng vào `updateSlot`, đây là một lý do hợp lệ để xem lại B dù có vấn đề đúng-đắn.
3. **Trường hợp B sẽ phù hợp hơn:** Nếu bệnh viện xác nhận rằng Staff luôn có một màn hình "Danh sách chờ" mở liên tục trong giờ làm việc (tương tự US-10) và sẵn sàng để hệ thống tính lại mỗi khi Staff mở màn hình đó (không cần Patient chủ động), độ trễ phát hiện của B có thể chấp nhận được trong thực tế vận hành — vấn đề đúng-đắn trên lý thuyết sẽ ít nghiêm trọng hơn trên thực tế.
4. **Câu hỏi Software Architect nên tự hỏi trước khi quyết định cuối cùng:**
   - Nhóm có thực sự cam kết giữ quy ước "service không gọi service khác" cho các tính năng sau này, hay đây là lần đầu và cũng là lần cuối cần tới nó?
   - Có sẵn sàng vá HT-GAP-10 (thay đổi hành vi giao dịch của một endpoint đang chạy production) trong cùng một đợt triển khai tính năng mới, hay nên tách làm 2 việc riêng?
   - 1 bảng outbox thêm (`waitlist_slot_events`) có đáng với lợi ích tách biệt domain ở quy mô hiện tại (12 slot mẫu, 1 feature), hay nên để lại cho lần tính năng thứ 2 cần tới waitlist mới cân nhắc?

---

## 6. Architecture Decision

| Nội dung | Quyết định của nhóm |
|---|---|
| Phương án AI đề xuất cao nhất | **Option C** — Outbox nội bộ + xử lý đồng bộ ngay sau (4.35/5) |
| Phương án nhóm lựa chọn | **Option C** — Software Architect đồng ý với khuyến nghị của AI (2026-11-25) |
| Lý do lựa chọn | Đạt đồng thời độ tin cậy tối đa (bằng Option A, đáp ứng đúng "ngay khi slot trống" của Business Goal) và mức tách biệt domain tốt nhất, với chi phí chỉ 1 bảng outbox nhỏ không chứa logic nghiệp vụ |
| Trade-off chấp nhận | Nhiều hơn Option A đúng 1 bảng (`waitlist_slot_events`) và 1 lớp gián tiếp (ghi outbox → xử lý ngay sau); thời gian triển khai nhích hơn A một chút, đổi lại `appointmentService`/`slotService` không cần biết gì về domain waitlist |
| Rủi ro còn lại | (1) Vẫn phải vá HT-GAP-10 (`slotService.updateSlot` chưa có giao dịch) — **chấp nhận vá cùng đợt**, vì cả Option A và C đều yêu cầu, không thể né bằng cách chọn phương án khác ngoại trừ B (đã loại vì vấn đề đúng-đắn). (2) OQ-ARCH-01 (nhiều offer treo cùng lúc cho 1 entry) **vẫn là Open Question**, độc lập với phương án kiến trúc, cần làm rõ trước khi hoàn thiện Data/State View ở Bước 4. (3) "Service không gọi service khác" không phải ADR bắt buộc — theo phản biện ở §5, lợi thế tách biệt domain của C có thể bị đánh giá cao hơn thực tế nếu nhóm không thực sự cam kết giữ quy ước này lâu dài; nhóm ghi nhận rủi ro này nhưng vẫn giữ quyết định C vì lợi ích audit trail (US-13) và độ tin cậy ngang Option A. |

**Quyết định này là input chính thức cho Bước 4 (Component and Responsibility Design).**
