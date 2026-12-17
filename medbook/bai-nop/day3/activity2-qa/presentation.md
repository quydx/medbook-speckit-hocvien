# Deliverables — Trình bày 5 phút · Activity 2 (AI-Assisted QA & Release Readiness)

> Dàn ý cho 4 câu hỏi bắt buộc của WB-3. Số liệu lấy từ các file trong `activity2-qa/`.

## 1. QA Strategy: chọn loại kiểm thử nào, vì sao? *(qa-context.md)*

- **Đối tượng:** T7b. Đề xuất quá hạn được đóng khi có request chạm slot, gồm 4 endpoint cũ; không có endpoint mới, không đổi UI.
- **API Testing**: vì rủi ro lớn nhất của việc sửa endpoint cũ là **phá hợp đồng**. Kiểm tra shape, 400/401/403/404, và không có side-effect khi sai quyền.
- **Integration Testing**: vì hành vi nằm ở **giao dịch, khóa dòng và Offer Engine** trên PostgreSQL thật. Gồm chuỗi nhiều bước, BR-03, song song nhiều slot, **thử tải K1**, đo **hiệu năng K2**.
- **E2E mức API với hết hạn thật**: mọi test của Dev đều *chỉnh `expires_at` trên DB*, chưa test nào để thời gian trôi thật. QA chạy server thật với TTL 1 phút và chờ 65 giây.
- **Không làm E2E qua UI**: T7b không đổi UI; Playwright sẽ thêm dependency, trái constitution II.

## 2. QA Findings *(test-execution-report.md, test-analysis-report.md)*

- **17/17 kịch bản pass** (7 API + 9 Integration + 1 E2E); hồi quy **43/43**. 0 lỗi 5xx, 0 deadlock, 0 cấp phát đôi.
- **DEF-01 (Medium):** rủi ro K1 mà Dev ghi là "lý thuyết" (đo 0/40), QA **tái hiện được**: **2/730 vòng**, chỉ ở mức ~12 request đồng thời, ngay trên kích thước pool `pg` (10). Người đặt thẳng lấy mất slot của bệnh nhân đang chờ kế tiếp, trái AC-04. Nguyên nhân: "đóng đề xuất" và "mời người kế tiếp" là **hai giao dịch nối tiếp**.
- **Quan sát Low:**
  - OBS-01: chính người được giữ slot đặt thẳng thì nhận 409 "Khung giờ đã được đặt", thông điệp gây hiểu nhầm;
  - OBS-02: `GET` đầu tiên mất ~11 ms cho mỗi đề xuất quá hạn (100 đề xuất ≈ 1,1 giây);
  - OBS-03: màn staff không hiển thị trạng thái giữ slot;
  - OBS-04: request lỗi 400 vẫn chạy lazy-check.

## 3. Human–AI Collaboration

| AI hỗ trợ tốt nhất | Human phải quyết định |
| --- | --- |
| **Bước 2:** sinh nhanh 17 kịch bản và mã test bám AC, công cụ thử tải | Cắt phạm vi QA từ 8 endpoint xuống 4; **thêm** rủi ro "đồng hồ thật" mà AI bỏ sót |
| **Bước 3:** truy nguyên DEF-01 về hai giao dịch nối tiếp, đưa giả thuyết pool 10 | Đổi QA-INT-07 từ khẳng định cứng (sẽ chập chờn) sang **bất biến + đo tần suất** |
| Đề xuất 3 hướng sửa DEF-01 và regression cụ thể | **Từ chối** Playwright (dependency mới) |
| | **Hạ DEF-01 từ High xuống Medium** (hiếm, không hỏng dữ liệu, slot vẫn được lấp) |
| | OBS-01 không phải defect mà là khoảng trống spec → chuyển PO |
| | Quyết định release cuối cùng |

## 4. QA Assessment: mức độ sẵn sàng *(qa-assessment.md)*

- **🟡 Ready with Known Risks.** AI đề xuất, Human đồng ý.
- **Vì sao không "Ready":** AC-04 chỉ đạt *có điều kiện* vì DEF-01.
- **Vì sao không "Not Ready":**
  - 12/14 BR/AC xác minh đầy đủ;
  - không Critical hay High;
  - dữ liệu luôn toàn vẹn;
  - tốt hơn hẳn trước T7b (slot bị giữ vĩnh viễn).
- **Điều kiện của nhóm:** sửa DEF-01 và qua regression stress (≥ 1 000 vòng mỗi mức, 0 lần mất lượt) **trước khi bật hàng chờ cho giờ cao điểm**.
