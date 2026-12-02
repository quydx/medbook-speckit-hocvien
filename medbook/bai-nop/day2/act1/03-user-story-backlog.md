# User Story Backlog — Dynamic Appointment Rescheduling and Waiting List Management

> **Vai trò:** Senior Business Analyst.
> **Nguồn duy nhất:** `01-business-problem-canvas.md` và `02-requirement-clarification-log.md` (47 quyết định Q1–Q47, trạng thái Answered — cập nhật 2026-11-25 sau khi xử lý `05-requirement-review-report.md`).
> **Quy ước:** Mỗi User Story chỉ mô tả một mục tiêu chính · Không tự quyết Business Rule nào ngoài các quyết định đã Answered trong log · Mỗi story đánh dấu rõ Assumption/Open Question nếu phụ thuộc.

**Lưu ý về nguồn gốc quyết định:** Mọi Business Rule dùng dưới đây đến từ Requirement Clarification Log đã Answered — nhưng người trả lời là Product Owner **đóng vai** Medical Staff/Ban lãnh đạo trong bài tập, **không phải** xác nhận thật từ bác sĩ hoặc nhân viên y tế thật. Vì vậy mọi story dưới đây mang một mức Assumption nền; cột cuối chỉ nêu thêm các Open Question **ngoài** mức nền đó.

---

## Actor coverage — kết quả rà soát trước khi lập backlog

| Actor | Có User Story? | Căn cứ |
|---|:---:|---|
| **Patient** | ✅ | Actor có thật trong hệ thống, trực tiếp tham gia luồng đăng ký/nhận đề xuất |
| **Medical Staff** | ✅ | Actor có thật (`Staff`), chủ sở hữu pain point gốc ("xử lý thủ công hoàn toàn") |
| **Doctor** | ❌ Không có | Xác nhận trong Business Problem Canvas và Log Q8: Doctor không có tài khoản, không nhận thông báo trực tiếp qua hệ thống (BR-13). Không có căn cứ nào trong Canvas/Log mô tả Doctor tương tác trực tiếp với tính năng này |
| **System Administrator** | ❌ Không có | Canvas xác nhận "Admin" thuộc **Out of Scope** — hệ thống hiện tại không có vai trò Admin (`01-pham-vi-va-boi-canh.md` §2, §4). Log không có quyết định nào tạo ra vai trò này |

Nếu nhóm nghiệp vụ thực sự cần Doctor hoặc Admin tương tác, đây phải là một **Open Question mới** đưa lại vào Clarification Log — không tự thêm story cho hai actor này ở bước này.

---

## User Story Backlog

| ID | Actor | User Story | Business Value | MVP? | Assumption / Open Question |
|---|---|---|---|:---:|---|
| **US-01** | Patient | Tôi muốn đăng ký vào danh sách chờ cho một chuyên khoa hoặc bác sĩ cụ thể khi không có slot phù hợp | Bệnh nhân có cơ hội được xếp vào slot trống thay vì phải tự theo dõi thủ công | **Yes** | ✅ Mặc định mức ưu tiên y tế = "Thường" nếu chưa gán (Log Q32); dữ liệu lưu ở bảng mới, không sửa `patients` (Log Q40) |
| **US-02** | Patient | Tôi muốn tự rút khỏi danh sách chờ khi không còn cần nữa | Tránh nhận đề xuất không mong muốn, giữ dữ liệu danh sách chờ chính xác | **Yes** | ✅ Rút khi đang có đề xuất treo → hủy ngay đề xuất đó, xử lý như từ chối tức thời (Log Q18) |
| **US-03** | Patient | Tôi muốn xem vị trí/trạng thái của chính mình trong danh sách chờ | Minh bạch, giảm việc phải gọi hỏi nhân viên | **Yes** | ✅ Không hiển thị thông tin người xếp trên (Log Q38); không hiển thị mức ưu tiên y tế của bản thân (Log Q45) |
| **US-04** | Patient | Tôi muốn nhận đề xuất ngay trong ứng dụng khi có slot phù hợp trống, kèm thời hạn phản hồi rõ ràng | Biết cơ hội kịp thời để quyết định, không bị bỏ lỡ do không ai gọi tới | **Yes** | ✅ Kênh in-app, hạn 30 phút theo giờ server/UTC (Log Q6, Q3, Q30); gửi đồng bộ ngay khi slot trống, không cần tác vụ nền (Log Q29) |
| **US-05** | Patient | Tôi muốn chấp nhận đề xuất để giữ slot đó | Giữ được chỗ khám mong muốn mà không cần gọi điện | **Yes** | ✅ Định nghĩa "xung đột lịch" (Log Q7); bắt buộc kiểm tra quyền sở hữu đề xuất ở tầng service trước khi chấp nhận (Log Q44) |
| **US-06** | Patient | Tôi muốn từ chối đề xuất nếu không còn phù hợp | Không bị ép nhận slot không mong muốn, vẫn giữ cơ hội cho lần sau | **Yes** | ✅ Bắt buộc kiểm tra quyền sở hữu đề xuất ở tầng service trước khi từ chối (Log Q44) |
| **US-07** | Medical Staff | Tôi muốn hệ thống tự động xác định bệnh nhân phù hợp nhất trong danh sách chờ khi một slot trở nên khả dụng | Loại bỏ việc gọi điện/nhắn tin thủ công — đúng pain point gốc của nhân viên | **Yes** | ✅ Thứ tự ưu tiên khi hòa, kể cả trường hợp không chọn bác sĩ cụ thể (Log Q1, Q28); chạy đồng bộ trong giao dịch hủy lịch/mở slot (Log Q29); chỉ áp dụng cho slot vừa giải phóng, không áp dụng slot mới tạo (Log Q9, Q20) |
| **US-08** | Medical Staff | Tôi muốn hệ thống tự động chuyển đề xuất sang bệnh nhân kế tiếp khi bị từ chối hoặc hết hạn | Không phải theo dõi và gọi từng người thủ công khi người đầu tiên không nhận | **Yes** | ✅ Gửi tuần tự (Log Q16); phân định khi chấp nhận trùng lúc hết hạn theo giờ server, không có khoảng xung đột thật (Log Q35) |
| **US-09** | Medical Staff | Tôi muốn gán hoặc cập nhật mức độ ưu tiên y tế cho bệnh nhân trong danh sách chờ | Đảm bảo người cần khám gấp được xem xét trước, và phản ánh đúng tình trạng hiện tại | **Yes** | ✅ Thang đo 3 mức (Log Q2); được sửa bất kỳ lúc nào khi mục còn "đang chờ" (Log Q24), không reset mốc thời gian chờ (Log Q37); mọi lần gán/đổi phải ghi log (Log Q46) |
| **US-10** | Medical Staff | Tôi muốn xem toàn bộ danh sách chờ và trạng thái xử lý của mỗi slot | Có cái nhìn tổng thể để hỗ trợ khi hệ thống không xử lý được (vd. không ai nhận) | **Yes** | ✅ Xác nhận đủ cho MVP, không cần thêm kênh thông báo đẩy riêng (Log Q31 — xem US-12 đã bỏ) |
| **US-11** | Medical Staff | Tôi muốn thêm hộ bệnh nhân vào danh sách chờ khi nhận yêu cầu qua điện thoại | Phục vụ bệnh nhân không dùng app, không gián đoạn quy trình hiện tại | **Yes** *(nâng lên MVP — đã hết Open Question)* | ✅ Xác thực tối thiểu bằng đối chiếu tên + số điện thoại trong `patients` (Log Q33); áp dụng cùng mặc định ưu tiên ở Log Q32 |
| ~~US-12~~ | ~~Medical Staff~~ | ~~Tôi muốn nhận thông báo kết quả xử lý mỗi đề xuất~~ | — | **Đã bỏ** | **[BỎ — giữ mã, không tái sử dụng]** Gộp vào US-10 theo quyết định Log Q31: xem trong màn hình "Lịch làm việc" hiện có là đủ cho MVP, không cần kênh đẩy riêng |
| **US-13** | Medical Staff | Tôi muốn xem log các hành động trên danh sách chờ (bao gồm cả việc gán/đổi mức ưu tiên) để tra soát khi có khiếu nại | Hỗ trợ giải quyết tranh chấp và kiểm tra công bằng trong việc gán ưu tiên | **Yes** | ✅ Lưu dạng bảng đơn giản trong PostgreSQL, không giới hạn thời gian lưu (Log Q34); chỉ vai trò `staff` được xem (Log Q43); phạm vi ghi log mở rộng gồm cả gán/đổi ưu tiên (Log Q46) |
| **US-14** *(mới)* | Medical Staff | Tôi muốn xóa một mục danh sách chờ của bất kỳ bệnh nhân khi cần, không chỉ theo yêu cầu của chính họ | Xử lý được các trường hợp ngoại lệ (trùng lặp, nghi gian lận) mà không phải chờ bệnh nhân tự rút | **Yes** | ✅ Tương tự quyền hủy lịch bất kỳ hiện có của Staff, không cần lý do cụ thể trong MVP (Log Q25) |
| **US-15** *(mới)* | Medical Staff | Tôi muốn hệ thống chặn việc sửa giờ/trạng thái của một slot đang được giữ riêng cho một đề xuất | Tránh làm đề xuất đang treo trở nên không hợp lệ do dữ liệu slot bị đổi giữa chừng | **Yes** | ✅ Quyết định ở Log Q26, cùng cơ chế với `HT-BR-15` |

---

## Ghi chú về MVP (cập nhật 2026-11-25)

Sau khi giải quyết toàn bộ Open Question còn treo (Log Q20–Q47), backlog còn **14 story hoạt động** (US-01 → US-11, US-13 → US-15) đều ở mức **MVP = Yes**; **US-12 đã bị bỏ** (gộp vào US-10, giữ mã theo Nguyên tắc VI). Không còn story nào bị đẩy sang post-MVP vì không còn Open Question chặn nào — mọi Assumption còn lại chỉ là mức nền chung (quyết định do Product Owner đóng vai stakeholder, chưa qua xác nhận thật), không phải thiếu thông tin nghiệp vụ cụ thể.

**Doctor và System Administrator:** vẫn không có story nào, theo đúng phạm vi đã xác nhận ở Business Problem Canvas và Log.

**Lưu ý:** Dù mọi story đã "Yes" cho MVP, nhóm phát triển có thể tiếp tục tự sắp xếp thứ tự triển khai theo độ phức tạp kỹ thuật (ví dụ US-01 → US-07 → US-04 → US-05/US-06 → US-08 trước, US-09/US-10/US-11/US-13/US-14/US-15 sau) — "MVP = Yes" ở đây nghĩa là "cần cho giá trị lõi đã được stakeholder xác nhận", không phải thứ tự thực hiện.
