# Business Problem Canvas — Quản lý linh hoạt danh sách chờ (Waiting List)

> **Vai trò:** Senior Business Analyst · **Phạm vi:** Phân tích trước khi đề xuất yêu cầu (BR/US/AC) cho tính năng mới.
> **Nguồn duy nhất được dùng:** `context/yeu-cau-chuc-nang-moi.md`, `context/boi-canh-chung/01, 02, 03, 04, 08, 10`, `README.md` (mục "Bối cảnh case study").
> **Quy ước:** Không tự tạo Business Rule mới. Mọi nội dung chưa có câu chữ trực tiếp trong case study được đánh dấu **[Cần xác nhận]**.

---

## 1. Business Context (từ hiện trạng MedBook)

| Khía cạnh | Hiện trạng | Nguồn |
|---|---|---|
| Actor | Chỉ 2 vai trò đăng nhập: **Patient**, **Staff**. **Doctor chỉ là dữ liệu**, không đăng nhập, không thao tác. Không có Admin. | `01-pham-vi-va-boi-canh.md` §2 |
| Patient đã có | Tìm bác sĩ theo tên/chuyên khoa · xem slot trống theo ngày · đặt lịch (trực tiếp/online) · xem "Lịch của tôi" · hủy lịch của mình | `01-pham-vi-va-boi-canh.md` §3 |
| Staff đã có | Xem lịch hẹn theo ngày · xác nhận lịch đang chờ · hủy lịch của bất kỳ ai · thêm slot · chặn giờ/mở lại slot | `01-pham-vi-va-boi-canh.md` §3 |
| Vòng đời appointment | `booked → confirmed → cancelled` (cancelled là trạng thái cuối, không khôi phục) | `04-du-lieu.md` §4 |
| Vòng đời slot | `available ↔ booked`, lưu tách biệt khỏi appointment | `04-du-lieu.md` §4 |
| Dữ liệu bệnh nhân | Bảng `patients` chỉ có `id, name, phone` — **không có** mức ưu tiên y tế, tình trạng bệnh, ngày sinh | `04-du-lieu.md` §1 (HT-ENT-01) |
| Chưa có (xác nhận bằng code) | Danh sách chờ, đề xuất khung giờ, hết hạn tự động · Đổi lịch (dời appointment) · Thông báo mọi hình thức · Admin · Tác vụ nền/lập lịch | `01-pham-vi-va-boi-canh.md` §4 |

**Vấn đề nghiệp vụ nêu trong đầu vào thô** *(`yeu-cau-chuc-nang-moi.md`)*: Khi một slot khám trống đột ngột (ví dụ bệnh nhân hủy lịch), hệ thống không có cơ chế xử lý tự động; nhân viên gọi điện/nhắn tin thủ công cho từng bệnh nhân trong danh sách chờ.

**Đã giải quyết (Log Q10):** Tên tính năng gợi ý cả "rescheduling" (đổi lịch), nhưng đã được xác nhận: phạm vi **không** bao gồm đổi lịch (dời appointment sang slot khác) — chỉ gồm lấp slot trống bằng danh sách chờ, đúng mô tả gốc.

---

## 2. Thông tin liên quan trực tiếp

| Nhóm | Thông tin | Nguồn | Vì sao liên quan |
|---|---|---|---|
| Trigger slot trống | `HT-BR-09` hủy lịch → slot về `available`; `HT-BR-15` staff mở lại slot (chỉ khi không còn lịch hoạt động) | `02-quy-tac-nghiep-vu.md` | Hai cách duy nhất một slot "trở nên khả dụng" trong hệ thống thật. |
| Bất biến sống còn | Mỗi slot chỉ 1 appointment đang hoạt động (unique index) | `04-du-lieu.md` §1 (HT-BR-07) | Auto-assign từ waiting list phải tôn trọng bất biến này. |
| Rủi ro đồng thời | Sửa slot kiểm tra rồi ghi **không giao dịch** → khe hở | `08-khoang-trong.md` (HT-GAP-10) | Tài liệu nêu rõ: "chính là vùng tính năng mới sẽ chạm — mọi đường mới đổi `slots.status` phải nằm trong giao dịch". |
| Dữ liệu ưu tiên y tế | Bảng `patients` không có trường mức ưu tiên/tình trạng bệnh | `04-du-lieu.md` §1 | Tiêu chí "mức độ ưu tiên y tế" chưa có nguồn dữ liệu nào hiện có. |
| Không có bảng waiting list / thông báo | Xác nhận bằng code | `01-pham-vi-va-boi-canh.md` §4 | Toàn bộ thực thể/luồng cho waiting list và thông báo là xây mới hoàn toàn. |
| Múi giờ | Server UTC, giờ slot không kèm múi giờ | `08-khoang-trong.md` (HT-GAP-23) | Ảnh hưởng trực tiếp tính "X phút phản hồi" và "thời gian chờ". |
| Thiếu luật trùng giờ | Không có luật chặn 1 bệnh nhân đặt 2 lịch trùng giờ | `08-khoang-trong.md` (HT-GAP-03) | Liên quan trực tiếp "xử lý xung đột lịch" nêu trong yêu cầu mới — chưa có nền tảng sẵn có. |
| Ràng buộc kiến trúc | 8 nguyên tắc: không phá hợp đồng API cũ, không thêm dependency, phân lớp route→service→repository, SQL tham số hóa, giao dịch+khóa dòng khi đổi trạng thái, mọi BR phải có mã & nguồn quyết định, tài liệu trước code sau, test từ AC | `10-nguyen-tac-va-rang-buoc.md` | Ràng buộc mọi đặc tả/thiết kế mới cho tính năng này. |

---

## 3. Business Problem Canvas

| Nội dung | Kết quả |
|---|---|
| **Business Problem**<br>Vấn đề nghiệp vụ hiện tại là gì? | Khi một khung giờ khám trở nên trống đột ngột (bệnh nhân hủy lịch, hoặc staff mở lại slot đã chặn), hệ thống **không có cơ chế tự động** để lấp lại slot đó bằng bệnh nhân đang chờ. Nhân viên phải xử lý **thủ công hoàn toàn**: gọi điện hoặc nhắn tin cho từng bệnh nhân trong danh sách chờ. *(Nguồn: `yeu-cau-chuc-nang-moi.md`; xác nhận "chưa có" bằng code: `01-pham-vi-va-boi-canh.md` §4.)* |
| **Pain Points**<br>Khó khăn chính của bệnh nhân, nhân viên y tế và bác sĩ | **Nhân viên (có căn cứ trực tiếp):** xử lý thủ công hoàn toàn — gọi điện/nhắn tin từng người trong danh sách chờ, không có công cụ hỗ trợ tự động xác định hay liên hệ. *(`yeu-cau-chuc-nang-moi.md`)*<br>**Bệnh nhân (đã giải quyết — Log Q11):** không biết khi nào slot mong muốn sẽ trống, phải chờ đợi bị động.<br>**Bác sĩ (đã giải quyết — Log Q11):** slot trống không được lấp kịp, giảm hiệu suất khám, nhưng không tương tác trực tiếp với quy trình (không có tài khoản). |
| **Business Goal**<br>Bệnh viện muốn đạt được điều gì? | Theo câu chữ trực tiếp của yêu cầu mới: xây dựng tính năng tự động **xác định bệnh nhân phù hợp nhất** trong danh sách chờ khi slot trống, **gửi đề xuất**, nhận phản hồi có giới hạn thời gian, và **xử lý xung đột + thông báo đầy đủ**, để thay thế việc gọi điện/nhắn tin thủ công. *(`yeu-cau-chuc-nang-moi.md`)*<br>**Đã giải quyết một phần (Log Q12):** tiêu chí thành công định tính đã được xác nhận (xem Success Criteria). **[Cần xác nhận]** vẫn còn: mục tiêu định lượng bằng số liệu cụ thể (ví dụ giảm bao nhiêu % thời gian xử lý) — case study và Log đều chưa có số liệu. |
| **Stakeholders**<br>Những bên nào bị ảnh hưởng? | **Bệnh viện** (chủ yêu cầu — "Bệnh viện muốn phát triển tính năng…") · **Staff/nhân viên điều phối** (người đang thực hiện xử lý thủ công) · **Patient trong danh sách chờ** (người nhận đề xuất) · **Patient đã hủy lịch** (người tạo ra slot trống).<br>**Đã giải quyết (Log Q8, Q11):** Doctor bị ảnh hưởng gián tiếp (hiệu suất phòng khám) nhưng không tương tác trực tiếp — không có tài khoản, không nhận thông báo qua hệ thống. |
| **Expected Value**<br>Chức năng mới mang lại giá trị gì? | Trực tiếp từ yêu cầu: thay thế thao tác thủ công bằng quy trình tự động gồm chọn người phù hợp nhất → gửi đề xuất → chờ phản hồi có hạn (X phút = 30, Log Q3) → tự chuyển người kế tiếp nếu từ chối/im lặng → xử lý xung đột lịch → thông báo đầy đủ các bên. *(`yeu-cau-chuc-nang-moi.md`)*<br>**[Cần xác nhận]** Giá trị định lượng (thời gian tiết kiệm, tỷ lệ lấp slot tăng thêm) — vẫn không có số liệu trong case study hay Log; chỉ có tiêu chí định tính ở Q12. |
| **In Scope**<br>Những nội dung nằm trong phạm vi thay đổi | Đúng 5 nội dung nêu trong `yeu-cau-chuc-nang-moi.md`:<br>1. Tự động xác định bệnh nhân phù hợp nhất khi slot khám trống<br>2. Tiêu chí chọn: mức độ ưu tiên y tế, thời gian chờ, phù hợp chuyên khoa/bác sĩ<br>3. Gửi đề xuất cho bệnh nhân, nhận phản hồi trong X phút<br>4. Chuyển sang bệnh nhân tiếp theo nếu từ chối hoặc không phản hồi<br>5. Xử lý xung đột lịch, thông báo đầy đủ cho tất cả các bên<br>6. **Ghi log các hành động trên danh sách chờ** (thêm, gửi đề xuất, chấp nhận, từ chối, hết hạn, rút khỏi) — bổ sung sau khi `02-requirement-clarification-log.md` Q17 xác nhận yêu cầu này (2026-11-25); phạm vi chỉ giới hạn ở hành động của **tính năng danh sách chờ**, không mở rộng thành audit log toàn hệ thống |
| **Out of Scope**<br>Những nội dung chưa xử lý trong phiên bản này | Theo xác nhận "hệ thống không có" và không được yêu cầu mới đề cập đến: **Đổi lịch** (dời appointment sang slot khác — xác nhận dứt điểm ở Log Q10) · **Đăng nhập/quản lý cho bác sĩ** · **Admin** · Quản lý bệnh nhân/bác sĩ (thêm/sửa/xóa) · Đăng ký tài khoản, đổi mật khẩu · **Audit log cho các chức năng khác của hệ thống** (đặt lịch, hủy lịch, xác nhận, quản lý slot — các luồng hiện có vẫn không có audit, chỉ riêng danh sách chờ mới có) · TTL/tự động hết hạn mục danh sách chờ (Log Q22) · Giới hạn số lần từ chối/hết hạn (Log Q23) · Thông báo đẩy riêng cho Staff/US-12 (Log Q31 — gộp vào US-10) · Phân trang, rate limit, CORS, security header. *(`01-pham-vi-va-boi-canh.md` §4; ngoại lệ audit log của danh sách chờ xem mục In Scope #6)* |
| **Constraints**<br>Các ràng buộc cần tuân thủ | 8 nguyên tắc bắt buộc cho **mọi** thay đổi mới *(`10-nguyen-tac-va-rang-buoc.md`)*:<br>I. Không phá hợp đồng 16 endpoint cũ; 14 test cũ phải luôn xanh (ranh giới xác nhận ở Log Q39: thêm bảng/endpoint mới được phép)<br>II. Không thêm dependency runtime ngoài `express`, `pg` (cơ chế "tự động" phải chạy đồng bộ/lazy-check, không cron — Log Q29)<br>III. Kiến trúc phân lớp route → service → repository, không nhảy tầng<br>IV. SQL thuần, tham số hóa, không ORM<br>V. Đổi `slots.status` (và các chuyển trạng thái khác) phải nằm trong giao dịch, có khóa dòng / cập nhật có điều kiện; ràng buộc sống còn phải có chỉ mục duy nhất ở DB (việc "giữ slot riêng" không đổi `slots.status` — Log Q21)<br>VI. Mọi quy tắc nghiệp vụ mới phải có mã và nguồn quyết định; thiếu thông tin phải dừng và gắn "cần xác nhận", không tự đặt luật<br>VII. Tài liệu sai/thiếu phát hiện trong lúc code phải sửa tài liệu trước, code sau<br>VIII. Mỗi tiêu chí chấp nhận phải có test tương ứng, viết từ tiêu chí (không viết bằng cách quan sát code)<br>Ràng buộc kỹ thuật bổ sung: thông báo lỗi tiếng Việt, không lộ chi tiết DB; dữ liệu mẫu/seed không được ghi đè dữ liệu người dùng khi khởi động lại (mức ưu tiên y tế lưu ở bảng mới, không sửa `patients` — Log Q40); kiểm tra quyền sở hữu dữ liệu phải ở tầng service (bắt buộc cho chấp nhận/từ chối/rút đề xuất — Log Q44). |
| **Success Criteria**<br>Làm thế nào để biết được giải pháp đã thành công? | **Đã giải quyết một phần (Log Q12):** tiêu chí định tính — tỷ lệ slot trống được lấp lại qua danh sách chờ tăng · thời gian trung bình lấp slot giảm · số lượt gọi điện/nhắn tin thủ công giảm · không phát sinh xung đột lịch/lỗi double-booking từ luồng mới.<br>**[Cần xác nhận]** vẫn còn: ngưỡng đo lường bằng số liệu cụ thể (% cải thiện, SLA) và ai là người chấp nhận (sign-off) các chỉ số này — chưa có căn cứ trong case study hay Log. |

---

## 4. Tổng hợp các điểm cần xác nhận (cập nhật 2026-11-25 — đã giải quyết qua Log)

9 trong 10 điểm dưới đây đã có quyết định ở `02-requirement-clarification-log.md`; chỉ còn mục 10 là chưa có số liệu cụ thể:

1. ✅ Định nghĩa "mức độ ưu tiên y tế" và nguồn dữ liệu — **Log Q2** (giá trị rời rạc, Medical Staff/bác sĩ gán).
2. ✅ Giá trị cụ thể của "X phút" — **Log Q3** (30 phút).
3. ✅ Cách gia nhập/rời danh sách chờ, phạm vi tổ chức — **Log Q4, Q5**.
4. ✅ Kênh gửi đề xuất — **Log Q6** (in-app).
5. ✅ "Xử lý xung đột lịch" — **Log Q7**.
6. ✅ "Thông báo đầy đủ các bên" — **Log Q8**.
7. ✅ Slot mới tạo có kích hoạt không — **Log Q9** (không, xác nhận lại ở Q20).
8. ✅ Phạm vi "rescheduling" — **Log Q10** (không gồm đổi lịch).
9. ✅ Pain points bệnh nhân/bác sĩ — **Log Q11**.
10. ⚠️ **Vẫn mở:** Mục tiêu/giá trị định lượng bằng số liệu cụ thể — Log Q12 chỉ xác nhận tiêu chí **định tính**; case study và toàn bộ 47 câu hỏi trong Log đều không có số liệu % hay KPI cụ thể nào. Đây là điểm duy nhất còn thật sự mở, cần Ban lãnh đạo bệnh viện cung cấp nếu muốn đo ROI sau triển khai — không chặn việc chuyển sang thiết kế kiến trúc.

> Mục 4 giờ chỉ còn 1 điểm mở (so với 10 điểm ban đầu). Toàn bộ quyết định ở trên do Product Owner đóng vai stakeholder phê duyệt trong phiên làm việc — xem lưu ý về mức Assumption nền ở đầu `02-requirement-clarification-log.md` và `03-user-story-backlog.md`.
