# Prioritized Backlog (MoSCoW) — Dynamic Appointment Rescheduling and Waiting List Management

> **Vai trò:** Senior Business Analyst.
> **Nguồn:** `03-user-story-backlog.md` (14 story hoạt động, US-12 đã bỏ) · `04-acceptance-criteria.md` · `02-requirement-clarification-log.md`.
> **Quy ước:** Cột "AI đề xuất" là khuyến nghị, **không phải quyết định cuối cùng**. Cột "Human quyết định" để trống, chờ Product Owner/Medical Staff điền.
> **Yếu tố xem xét cho mỗi story:** Business Value · mức cần thiết với luồng nghiệp vụ chính · phụ thuộc giữa các US · rủi ro nếu không triển khai · khả năng tận dụng API/Service hiện có · độ phức tạp triển khai.

---

## Prioritized Backlog

| User Story | AI đề xuất | Human quyết định | Lý do |
|---|:---:|:---:|---|
| **US-01** — Patient đăng ký vào danh sách chờ | **Must** | ☐ | Tiền đề của toàn bộ tính năng — không có mục này thì không có gì để chọn/đề xuất. Business Value cao nhất (thay thế trực tiếp workaround thủ công). Không phụ thuộc US khác. Độ phức tạp thấp (1 bảng mới + CRUD đơn giản) |
| **US-02** — Patient tự rút khỏi danh sách chờ | **Should** | ☐ | Không chặn luồng lõi (hệ thống vẫn chạy nếu thiếu, chỉ giữ mục "rác"). Giá trị trung bình (data hygiene + trải nghiệm). Rủi ro nếu thiếu: đề xuất gửi nhầm người không còn muốn, lãng phí thời gian chờ của người khác. Phụ thuộc US-01, tương tác với US-04 (Log Q18). Độ phức tạp thấp |
| **US-03** — Patient xem vị trí/trạng thái của mình | **Should** | ☐ | Giá trị minh bạch, giảm gọi hỏi nhân viên (đúng pain point gốc của bệnh nhân — Log Q11), nhưng backend vẫn hoạt động đúng nếu thiếu UI này. Phụ thuộc US-01. API đơn giản (GET theo patientId), độ phức tạp thấp. Rủi ro nếu thiếu: một phần pain point gốc tái diễn (bệnh nhân gọi hỏi) |
| **US-04** — Patient nhận đề xuất trong ứng dụng | **Must** | ☐ | Trung tâm của luồng Offer–Response — không có nó, US-07 (chọn người) vô nghĩa. Phụ thuộc US-01 và US-07. Độ phức tạp trung bình (cơ chế giữ slot riêng — Log Q21). Rủi ro nếu thiếu: tính năng không hoạt động |
| **US-05** — Patient chấp nhận đề xuất | **Must** | ☐ | Hoàn tất mục tiêu kinh doanh (lấp slot thành công). Tái dùng được luồng đặt lịch hiện có (`POST /api/appointments`, HT-BR-05/06/07) nên độ phức tạp vừa phải. Phụ thuộc US-04. Rủi ro nếu thiếu: đề xuất không thể chuyển thành lịch hẹn — tính năng vô dụng |
| **US-06** — Patient từ chối đề xuất | **Must** | ☐ | Yêu cầu gốc minh thị "nếu từ chối... chuyển người tiếp theo" — một trong các nhánh bắt buộc đã xác nhận ở AC-02. Phụ thuộc US-04, kích hoạt US-08. Độ phức tạp thấp |
| **US-07** — Hệ thống tự động xác định bệnh nhân phù hợp nhất | **Must** | ☐ | Đây **chính là** giá trị kinh doanh cốt lõi — thay thế gọi điện thủ công (pain point gốc của nhân viên). Độ phức tạp cao nhất trong backlog (thuật toán xếp hạng 3 tiêu chí, chạy đồng bộ — Log Q29); không tận dụng được API cũ, hoàn toàn mới. Rủi ro nếu thiếu: tính năng không có giá trị gì so với hiện trạng |
| **US-08** — Hệ thống tự động chuyển đề xuất sang người kế tiếp | **Must** | ☐ | Yêu cầu gốc minh thị "không phản hồi → chuyển người tiếp theo". Phụ thuộc US-06/US-04 và cơ chế lazy-check (Log Q29, Q35). Rủi ro nếu thiếu: một người không phản hồi sẽ làm "kẹt" slot vĩnh viễn — rủi ro cao |
| **US-09** — Medical Staff gán/cập nhật mức ưu tiên y tế | **Must** *(biên giới — xem lưu ý Human)* | **Should** *(Human điều chỉnh, 2026-11-25)* | Mức ưu tiên y tế là tiêu chí xếp hạng #1 (Log Q1) — lý do chính bệnh viện muốn tính năng này. Có giá trị mặc định "Thường" (Log Q32) nên hệ thống **không bị chặn kỹ thuật** nếu thiếu UI này, nhưng thiếu nó thì tiêu chí #1 không bao giờ được dùng thật, làm giảm giá trị kinh doanh cốt lõi. Độ phức tạp thấp. **Quyết định Human:** hạ xuống Should — chấp nhận ra mắt MVP với mặc định "Thường" cho mọi người, bổ sung UI gán ưu tiên ngay ở bản kế tiếp, đổi lại rút ngắn thời gian ra mắt |
| **US-10** — Medical Staff xem toàn bộ danh sách chờ | **Must** | ☐ | Lớp an toàn vận hành duy nhất cho Staff khi tự động hóa không xử lý được (ví dụ hết ứng viên — AC-06); thiếu nó, Staff không có cách can thiệp, rủi ro vận hành cao ngay ngày đầu ra mắt. Tận dụng pattern UI/API hiện có (tương tự "Lịch hẹn"), độ phức tạp thấp |
| **US-11** — Medical Staff thêm hộ bệnh nhân qua điện thoại | **Should** | ☐ | Phục vụ bệnh nhân không dùng app (công bằng tiếp cận), nhưng không chặn luồng lõi (patient vẫn tự đăng ký được qua US-01). Tái dùng bảng/luồng của US-01 (Log Q40), độ phức tạp thấp. Rủi ro nếu thiếu: một nhóm bệnh nhân bị loại khỏi tính năng mới — ảnh hưởng công bằng nhưng không chặn ra mắt |
| **US-13** — Medical Staff xem audit log | **Should** *(biên giới — xem lưu ý Human)* | ☐ | Không cần cho vận hành hàng ngày, nhưng là cơ chế duy nhất để tra soát khiếu nại và kiểm tra công bằng trong việc gán ưu tiên (rủi ro Fairness — R-32). Phụ thuộc mọi story khác (phải ghi log xuyên suốt) nên về kỹ thuật nên làm sớm dù giá trị trực tiếp thấp. Độ phức tạp thấp |
| **US-14** — Medical Staff xóa mục danh sách chờ của bất kỳ ai | **Could** | ☐ | Trường hợp hiếm (gian lận/trùng lặp); có thể xử lý tạm thủ công trên DB ở giai đoạn đầu nếu cần. Tái dùng pattern hủy đã có (`HT-BR-09`), độ phức tạp thấp. Rủi ro nếu thiếu: thấp, chỉ ảnh hưởng vài trường hợp ngoại lệ |
| **US-15** — Chặn sửa slot đang giữ cho một đề xuất | **Should** | ☐ | Rào chắn bảo vệ tính đúng của 2 luồng Must (US-04/US-05) — thiếu nó, Staff có thể vô tình làm hỏng một đề xuất đang treo. Tần suất xảy ra thấp (phải đúng lúc Staff sửa slot đang bị giữ). Độ phức tạp thấp (một điều kiện chặn trong service sửa slot) |

**Không có mục nào đề xuất Won't** — toàn bộ 14 story đều đã được stakeholder xác nhận nằm trong phạm vi (qua Log Q1–Q47); mức thấp nhất đề xuất là Could (US-14), không có story nào nên loại bỏ hoàn toàn khỏi phiên bản này.

---

## Những trường hợp cần Human xem xét kỹ

1. **US-09 — Đã quyết định (2026-11-25):** Human hạ từ Must đề xuất xuống **Should**, chấp nhận đánh đổi giữa đúng giá trị kinh doanh và tốc độ ra mắt. MVP khởi điểm dùng mặc định "Thường" cho mọi người; UI gán ưu tiên bổ sung ngay ở bản kế tiếp.
2. **US-02 (Should đề xuất, có thể cần Must):** Nếu bệnh viện lo ngại việc không cho rút khỏi danh sách chờ sẽ gây trải nghiệm xấu ngay từ ngày đầu, có thể cần nâng lên Must.
3. **US-13 (Should đề xuất, có thể hạ xuống Could):** Giá trị audit log chủ yếu là phòng ngừa tranh chấp/thiên vị — nếu bệnh viện chấp nhận rủi ro này ở giai đoạn thử nghiệm đầu, có thể lùi sang Could để rút ngắn thời gian ra mắt.
4. **US-11 (Should đề xuất, có thể hạ xuống Could):** Đây là vấn đề công bằng tiếp cận (bệnh nhân không dùng app) hơn là kỹ thuật — cần bệnh viện cân nhắc mức độ ưu tiên giữa tốc độ ra mắt và việc không bỏ sót nhóm bệnh nhân này.
5. **US-14 (Could đề xuất, có thể lùi hẳn sang phiên bản sau):** Nếu bệnh viện chấp nhận xử lý các trường hợp ngoại lệ hiếm bằng thao tác thủ công trên dữ liệu trong giai đoạn đầu, story này có thể không cần cho lần ra mắt đầu tiên.
6. **Toàn bộ cột "AI đề xuất" dựa trên các quyết định ở Log Q1–Q47 — vốn do Product Owner đóng vai stakeholder, chưa phải xác nhận thật.** Nếu một quyết định nền (ví dụ Log Q29 — cơ chế đồng bộ/lazy-check) bị thay đổi sau khi Software Architect thiết kế chi tiết, độ phức tạp và do đó mức ưu tiên của US-07/US-08/US-15 cần được tính lại.

> Bảng này chỉ là khuyến nghị để Product Owner/Medical Staff tham khảo khi lập kế hoạch sprint — không phải quyết định cuối cùng.
