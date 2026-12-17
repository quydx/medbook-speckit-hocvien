# Requirement Review Report — Dynamic Appointment Rescheduling and Waiting List Management

> **Vai trò:** Senior Business Analyst & Software Architect.
> **Phạm vi review:** Toàn bộ Requirement Package — `01-business-problem-canvas.md`, `02-requirement-clarification-log.md`, `03-user-story-backlog.md`, `04-acceptance-criteria.md` — đối chiếu với hiện trạng hệ thống (`context/boi-canh-chung/`).
> **Quy ước:** Chỉ nêu vấn đề, phân tích tác động, đề xuất câu hỏi/nội dung cần xác nhận. **Không tự sửa** Business Rule hay Requirement nào trong 4 file trên.

---

## 1. Conflicting Requirements (mâu thuẫn)

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-01 | Conflict (đồng bộ tài liệu) | `01-business-problem-canvas.md` mục 3 và mục 4 vẫn ghi **10 điểm "[Cần xác nhận]"** (ưu tiên y tế, X phút, kênh gửi, xung đột lịch, thông báo các bên, trigger slot mới, phạm vi rescheduling, pain points, success criteria...) — nhưng toàn bộ 10 điểm này **đã có câu trả lời Answered** ở `02-requirement-clarification-log.md` (Q1–Q12). Canvas đang mâu thuẫn trực tiếp với Log về trạng thái của chính các câu hỏi này | **High** — người đọc chỉ Canvas (không mở Log) sẽ tin nhầm các quyết định quan trọng vẫn chưa chốt | Cập nhật Canvas: đổi mỗi "[Cần xác nhận]" liên quan thành trích dẫn Log Qx tương ứng, giữ nguyên các mục thật sự còn mở (ví dụ mục tiêu định lượng, Success Criteria KPI cụ thể — Q12 chỉ trả lời định tính) | ☐ Không cần quyết định nghiệp vụ mới — chỉ là việc đồng bộ tài liệu với quyết định đã có |
| R-02 | Conflict (phạm vi vs. mục tiêu) | Log Q9 xác nhận **chỉ slot vừa giải phóng** (hủy lịch/mở lại) kích hoạt đề xuất; slot **mới tạo hoàn toàn không** qua waiting list. Nhưng Canvas "Business Goal" mô tả mục tiêu là tự động xác định người phù hợp **"khi slot khám trống"** nói chung, không phân biệt loại slot — nếu Staff thêm một slot mới đúng lúc có người đang chờ rất phù hợp, người đó sẽ không được đề xuất và phải tự tìm thấy slot qua luồng thông thường | **High** — có thể làm giảm giá trị thực tế của tính năng so với kỳ vọng ban đầu của bệnh viện | Xác nhận lại với Medical Staff/Product Owner: việc loại trừ slot mới khỏi waiting list có đúng ý định không, hay Q9 cần được hỏi lại với một tình huống cụ thể hơn | ☑ Cần |
| R-03 | Conflict (bất biến dữ liệu) | Log Q19 xác nhận slot được "giữ riêng" cho bệnh nhân đang nhận đề xuất (không hiển thị công khai, không đặt được qua luồng thường) suốt 30 phút. Nhưng **chưa có quyết định nào** về cách biểu diễn trạng thái này trong dữ liệu. Nếu dùng lại `slots.status = 'booked'` (giá trị duy nhất khác `available` hiện có) mà chưa có appointment nào tồn tại, điều này có thể **phá vỡ các bất biến đã biết của hệ thống hiện tại** (I-H2, I-H3 ở `04-du-lieu.md` §5: "slot `available` không có lịch hẹn hoạt động", "lịch hẹn hoạt động ⇒ slot `booked`") vì CHECK constraint hiện tại của `slots.status` chỉ có 2 giá trị | **High** | Đưa lại thành câu hỏi làm rõ: trạng thái "giữ riêng cho một đề xuất" là một giá trị trạng thái mới, hay một cơ chế khác (ví dụ không đổi `slots.status`, chỉ lọc ở tầng truy vấn)? Cần cả Medical Staff (ý nghĩa nghiệp vụ) và Software Architect (thiết kế schema) | ☑ Cần |

## 2. Missing Requirements

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-04 | Missing | Không có quy tắc về thời gian tồn tại tối đa (TTL) của một mục trong danh sách chờ — một bệnh nhân có thể ở "đang chờ" vô thời hạn | Medium | Hỏi bệnh viện có cần tự động hết hạn một mục sau N ngày/tháng không | ☑ Cần |
| R-05 | Missing | Không có giới hạn số lần một bệnh nhân bị từ chối/hết hạn trước khi hệ thống coi là không còn nhu cầu thật — Log Q14 chỉ xác nhận "vẫn ở lại trừ khi tự rút", không có ngưỡng nào | Medium | Hỏi có cần một ngưỡng (ví dụ sau N lần không phản hồi, tự rút hoặc cảnh báo) không | ☑ Cần |
| R-06 | Missing | Không có luồng cho Medical Staff **cập nhật** mức ưu tiên y tế sau khi đã gán (US-09 chỉ nói "khi thêm vào danh sách chờ") — tình trạng bệnh nhân có thể thay đổi trong thời gian chờ | Medium | Hỏi có cần khả năng sửa mức ưu tiên sau khi đã đăng ký không | ☑ Cần |
| R-07 | Missing | Không có User Story cho Staff **chủ động xóa/sửa** một mục danh sách chờ không theo yêu cầu của bệnh nhân (ví dụ nghi gian lận, trùng lặp) — Log Q4 chỉ xác nhận Staff "thêm/xóa hộ khi nhận yêu cầu qua điện thoại", chưa bao quát trường hợp chủ động | Low/Medium | Xác nhận phạm vi quyền can thiệp của Staff vào mục của người khác | ☑ Cần |
| R-08 | Missing | Chưa có quy tắc khi slot đang bị "giữ riêng" cho một đề xuất (Log Q19) mà Staff đồng thời sửa giờ bắt đầu/kết thúc của slot đó (`HT-BR-15` vẫn cho phép) — đề xuất đang treo có còn hợp lệ với giờ mới không | Medium | Hỏi Medical Staff: có nên khóa việc sửa slot trong lúc đang có đề xuất treo không | ☑ Cần |
| R-09 | Missing (edge case bị rớt) | Trường hợp "không còn ứng viên nào phù hợp, slot trở lại hiển thị công khai" từng được mô tả ở vòng làm việc trước nhưng **không còn xuất hiện rõ** trong `04-acceptance-criteria.md` hiện tại (AC-02 chỉ nói "nếu còn ứng viên phù hợp", không nói rõ hệ quả khi hết ứng viên) | Medium | Bổ sung lại rõ ràng hệ quả khi danh sách chờ liên quan cạn ứng viên | ☐ Không cần quyết định mới — nội dung đã từng được xác nhận, chỉ cần khôi phục vào AC |

## 3. Ambiguous Requirements

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-10 | Ambiguous | "Thời gian chờ" (tiêu chí xếp hạng #2, BR nguồn Log Q1) chưa xác định mốc bắt đầu tính — từ lúc đăng ký vào danh sách chờ cho chuyên khoa/bác sĩ đó? | Medium | Hỏi rõ mốc tính thời gian chờ | ☑ Cần |
| R-11 | Ambiguous | Tiêu chí xếp hạng #3 (Log Q1) "phù hợp bác sĩ đã chọn hơn chỉ đúng chuyên khoa" chưa nói rõ: bệnh nhân **không chọn bác sĩ cụ thể** (chỉ chuyên khoa) được xếp ngang hay thấp hơn bệnh nhân **chọn một bác sĩ khác** (không phải bác sĩ của slot)? | Medium | Hỏi thứ tự xếp hạng giữa hai trường hợp này | ☑ Cần |
| R-12 | Ambiguous | US-07/US-08 dùng cụm "hệ thống tự động" nhưng chưa rõ chạy ngay trong giao dịch hủy lịch/mở lại slot (đồng bộ) hay qua một tiến trình riêng — trong khi hệ thống hiện tại **không có tác vụ nền** (`01-pham-vi-va-boi-canh.md` §4) | **High** | Làm rõ với Medical Staff mức độ "ngay lập tức" được kỳ vọng, và với Architect cơ chế khả thi trong ràng buộc hiện có | ☑ Cần |
| R-13 | Ambiguous | Hạn 30 phút (Log Q3) và "thời gian chờ" chưa xác nhận tính theo giờ server (UTC) hay giờ địa phương — hệ thống hiện tại chạy UTC và đã có cảnh báo lệch múi giờ (`HT-GAP-23`) | **High** (rủi ro kế thừa đã biết) | Xác nhận chuẩn múi giờ dùng cho mọi phép tính thời gian của tính năng mới | ☑ Cần |

## 4. User Stories trùng lặp / chồng chéo

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-14 | Duplicate/Overlap | US-10 (Staff xem toàn bộ danh sách chờ) và US-12 (Staff nhận thông báo kết quả xử lý) phục vụ cùng nhu cầu "biết tình hình" qua hai cơ chế khác nhau (pull vs push) | Low/Medium | Xác nhận MVP có cần cả hai, hay một là đủ (đã tạm đẩy US-12 sang post-MVP) | ☑ Cần |
| R-15 | Duplicate/Overlap | US-01 (Patient tự đăng ký) và US-11 (Staff thêm hộ) tạo ra cùng loại bản ghi danh sách chờ qua hai luồng khác nhau — chưa xác nhận có khác biệt nào về dữ liệu/validate giữa hai luồng (ví dụ mức ưu tiên mặc định khi Staff thêm hộ) | Low | Xác nhận hai luồng có tạo ra bản ghi tương đương hoàn toàn không | ☑ Cần |

## 5. Assumptions / Open Questions chưa được xác nhận (đã nêu ở backlog, nhắc lại để không bị bỏ sót)

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-16 | Assumption (US-01) | Giá trị mặc định của mức ưu tiên y tế khi Medical Staff chưa gán — chưa có quyết định | Medium | Hỏi giá trị mặc định (ví dụ "Thường") hay bắt buộc phải gán trước khi vào danh sách | ☑ Cần |
| R-17 | Assumption (US-11) | Quy trình xác thực danh tính bệnh nhân khi Staff thêm hộ qua điện thoại — chưa có quyết định | Low/Medium | Hỏi quy trình xác thực tối thiểu (ví dụ đối chiếu tên + số điện thoại đã đăng ký) | ☑ Cần |
| R-18 | Assumption (US-12) | Kênh thông báo cụ thể cho Staff (Log Q8 chỉ xác nhận "có nhận", chưa nói hình thức) | Low | Hỏi hình thức: in-app dashboard, badge số, hay email nội bộ | ☑ Cần |
| R-19 | Assumption (US-13) | Định dạng và thời gian lưu trữ audit log (Log Q17 chỉ xác nhận "cần ghi log") | Low | Hỏi thời gian lưu tối thiểu và ai được truy xuất ngoài Staff | ☑ Cần |

## 6. Edge Cases chưa được xử lý

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-20 | Edge Case | Race condition: bệnh nhân chấp nhận đề xuất đúng lúc hệ thống phát hiện hết hạn (ranh giới giữa AC-01 Happy Path và AC-04 Timeout) — chưa có quy tắc ai thắng | Medium | Hỏi quy tắc phân định (ví dụ: mốc thời gian server nhận được request là quyết định) | ☑ Cần |
| R-21 | Edge Case | Một bệnh nhân có thể ở nhiều danh sách chờ (Log Q5) nên có thể nhận **nhiều đề xuất đồng thời cho các slot khác nhau** — BR-10 chỉ kiểm tra xung đột với appointment **đã tồn tại**, chưa kiểm tra xung đột giữa hai đề xuất đang treo cùng lúc cho cùng một bệnh nhân | **High** | Hỏi: nếu bệnh nhân nhận 2 đề xuất trùng/gần giờ cùng lúc, có giới hạn chỉ nhận 1 đề xuất treo tại một thời điểm không | ☑ Cần |
| R-22 | Edge Case | Mức ưu tiên y tế bị thay đổi sau khi bệnh nhân đã ở trong danh sách chờ một thời gian — chưa rõ "thời gian chờ" (yếu tố xếp hạng #2) có được giữ nguyên hay bị ảnh hưởng | Medium | Hỏi quy tắc khi priority thay đổi giữa chừng | ☑ Cần |
| R-23 | Edge Case | Chưa xác nhận bệnh nhân xếp hạng thấp hơn có được biết "đang có người xếp trên đang giữ slot" khi xem vị trí của mình (US-03) hay hoàn toàn không biết gì | Low/Medium | Hỏi mức độ minh bạch mong muốn | ☑ Cần |

## 7. Yêu cầu chưa phù hợp với hệ thống/API hiện có

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-24 | System Fit | Yêu cầu tự động phát hiện hết hạn sau 30 phút (US-08) ngụ ý cần một cơ chế kiểm tra theo thời gian, nhưng hệ thống hiện tại **không có tác vụ nền** và Nguyên tắc II cấm thêm dependency runtime ngoài `express`, `pg` | **High** | Đưa cho Software Architect quyết định cơ chế khả thi (ví dụ kiểm tra khi có request liên quan, thay vì polling nền) trong đúng ràng buộc đã có; cần Medical Staff xác nhận độ trễ chấp nhận được nếu không polling liên tục | ☑ Cần |
| R-25 | System Fit | "Giữ riêng slot" (Q19) nếu hiện thực bằng thêm giá trị mới cho `slots.status` là thay đổi CHECK constraint của schema hiện có — Nguyên tắc I chỉ bảo vệ **API cũ**, chưa nói rõ ranh giới với thay đổi schema | Medium | Software Architect xác nhận ranh giới "không phá hợp đồng" có bao gồm schema hay chỉ API/response | ☑ Cần |
| R-26 | System Fit | Thêm trường mức ưu tiên y tế (bảng `patients` hoặc bảng mới) cần tránh bị cuốn vào cơ chế seed hiện tại (`insert … on conflict (id) do update`) — nếu không cẩn thận, dữ liệu ưu tiên do Staff gán có thể bị seed ghi đè mỗi lần khởi động lại, giống lỗi đã biết `HT-GAP-01/02` | Medium | Software Architect xác nhận cách thêm dữ liệu mới không đi qua đường seed ghi-đè hiện tại | ☑ Cần |

## 8. Thiếu yêu cầu phi chức năng (Non-Functional)

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-27 | Non-Functional (Performance) | Không có yêu cầu thời gian phản hồi tối đa cho việc "tự động xác định bệnh nhân phù hợp nhất"; bảng mới cho danh sách chờ chưa được yêu cầu index, trong khi hệ thống hiện tại đã thiếu index tương tự (`HT-GAP-15`) | Medium | Hỏi có SLA thời gian xử lý nào không (ví dụ đề xuất phải gửi trong X giây sau khi slot trống) | ☑ Cần |
| R-28 | Non-Functional (Reliability) | Không có yêu cầu về việc xử lý khi quá trình kiểm tra/xử lý timeout bị gián đoạn (ví dụ ứng dụng khởi động lại giữa lúc đang xử lý) — rủi ro tương tự lớp lỗi đã biết ở hệ thống hiện tại (`HT-GAP-01`) | Medium | Hỏi mức độ chấp nhận được khi một đề xuất bị "treo" do gián đoạn hệ thống | ☑ Cần |
| R-29 | Non-Functional (Security) | Chưa có yêu cầu kiểm soát ai được xem Audit Log (US-13) trong khi log chứa thông tin của nhiều bệnh nhân khác nhau | Medium | Xác nhận phạm vi xem log có giới hạn theo vai trò cụ thể nào trong Staff không | ☑ Cần |

## 9. Rủi ro Privacy, Security và Fairness

| ID | Loại vấn đề | Mô tả | Mức độ ảnh hưởng | Đề xuất xử lý | Human cần quyết định |
|---|---|---|---|---|:---:|
| R-30 | Security | Xác thực hiện tại là **demo yếu, giả mạo được** (`HT-GAP-12`: đổi header hoặc `localStorage`). Nếu không kiểm tra quyền sở hữu ở tầng service, một Patient có thể giả mạo để chấp nhận/từ chối/rút đề xuất **của người khác** | **High** | Yêu cầu minh thị: mọi hành động chấp nhận/từ chối/rút phải kiểm tra đề xuất đó đúng thuộc về người gọi, ở tầng service (đã có nguyên tắc chung, cần AC riêng xác nhận) | ☑ Cần |
| R-31 | Privacy | Mức ưu tiên y tế là **dữ liệu sức khỏe nhạy cảm**; chưa có yêu cầu nào hạn chế ai xem/sửa, và chưa xác nhận API nào (ví dụ US-10 cho Staff xem toàn bộ danh sách) có nguy cơ vô tình lộ priority của một bệnh nhân cho một Patient khác | **High** | Hỏi: priority có hiển thị cho Patient xem chính mình không (US-03), và tuyệt đối không hiển thị cho Patient khác — cần một AC riêng xác nhận việc này | ☑ Cần |
| R-32 | Fairness | Mức ưu tiên y tế do con người gán **thủ công, chủ quan** (Log Q2), không có tiêu chí khách quan hay cơ chế audit riêng cho **hành động gán/đổi ưu tiên** (khác với audit hành động trên danh sách chờ ở US-13) — rủi ro thiên vị không kiểm soát được | Medium | Hỏi có cần ghi log riêng cho việc gán/đổi mức ưu tiên, và ai có thể xem lại để kiểm tra công bằng | ☑ Cần |
| R-33 | Fairness | Tiêu chí xếp hạng #3 ("phù hợp bác sĩ đã chọn hơn chỉ đúng chuyên khoa") có thể vô tình ưu tiên bệnh nhân am hiểu hệ thống hơn (biết chọn đích danh bác sĩ) so với bệnh nhân chỉ biết chọn chuyên khoa chung | Low/Medium | Xác nhận đây có phải chủ ý công bằng mong muốn không | ☑ Cần |

## 10. Nội dung cần stakeholder quyết định (tổng hợp)

Gần như toàn bộ 33 mục trên (trừ R-01, R-09 — thuần sửa tài liệu để khớp quyết định đã có) đều cần một quyết định mới từ stakeholder trước khi thiết kế kỹ thuật. Ưu tiên xử lý theo mức độ ảnh hưởng:

**High (xử lý trước):** R-01 (đồng bộ tài liệu, làm ngay) · R-02 · R-03 · R-12 · R-13 · R-21 · R-24 · R-30 · R-31
**Medium:** R-04, R-05, R-06, R-07, R-08, R-09, R-10, R-11, R-14, R-16, R-20, R-22, R-25, R-26, R-27, R-28, R-29, R-32
**Low/Medium trở xuống:** R-15, R-17, R-18, R-19, R-23, R-33

> Báo cáo này chỉ nêu vấn đề và đề xuất câu hỏi — không có Business Rule hay Requirement nào trong 4 file nguồn bị tự sửa. Mọi thay đổi thật sự vào `01–04` cần quay lại đúng quy trình: đưa câu hỏi vào `02-requirement-clarification-log.md`, chờ Answered, rồi mới cập nhật `03` và `04`.

---

## 11. Trạng thái xử lý (cập nhật 2026-11-25)

Toàn bộ 33 vấn đề đã được xử lý theo đúng quy trình trên — câu hỏi đưa vào Log trước (Q20–Q47), sau đó `01`, `03`, `04` được cập nhật theo quyết định Answered.

| R-ID | Giải quyết qua | Câu trả lời / Quyết định | Trạng thái |
|---|---|---|:---:|
| R-01 | Cập nhật trực tiếp `01` | Thay mọi "[Cần xác nhận]" đã có câu trả lời bằng trích dẫn Log Q1–Q12 tương ứng | ✅ Resolved |
| R-02 | Log Q20 | Giữ nguyên Q9: chỉ slot vừa giải phóng kích hoạt. Lý do: giải quyết đúng pain point gốc, không thay thế luồng đặt lịch thường cho slot mới | ✅ Resolved |
| R-03 | Log Q21 | Không đổi `slots.status`; "giữ riêng" là điều kiện lọc ở tầng service (bảng mới `waitlist_offers`), loại slot đó khỏi kết quả slot trống và chặn đặt lịch thường | ✅ Resolved |
| R-04 | Log Q22 | Không áp dụng TTL tự động trong MVP; mục tồn tại đến khi xếp lịch thành công hoặc tự rút | ✅ Resolved |
| R-05 | Log Q23 | Không giới hạn số lần từ chối/hết hạn trong MVP, nhất quán Q14 | ✅ Resolved |
| R-06 | Log Q24 → US-09 | Có — sửa được bất kỳ lúc nào khi mục còn "đang chờ" | ✅ Resolved |
| R-07 | Log Q25 → US-14 (mới) | Có — tương tự quyền hủy lịch bất kỳ hiện có (`HT-BR-09`) | ✅ Resolved |
| R-08 | Log Q26 → US-15 (mới) | Không — từ chối sửa slot trong lúc đang giữ riêng cho một đề xuất, tương tự `HT-BR-15` | ✅ Resolved |
| R-09 | Cập nhật trực tiếp `04` | Thêm AC-06: hết ứng viên → slot trở lại hiển thị công khai | ✅ Resolved |
| R-10 | Log Q27 | Tính từ thời điểm đăng ký vào đúng mục danh sách chờ đó | ✅ Resolved |
| R-11 | Log Q28 | Không chọn bác sĩ = ngang hàng với chọn đúng bác sĩ của slot; chọn bác sĩ khác → không được xét | ✅ Resolved |
| R-12 | Log Q29 | Chạy đồng bộ trong giao dịch hủy lịch/mở slot; hết hạn kiểm tra bằng lazy-check, không cần tác vụ nền | ✅ Resolved |
| R-13 | Log Q30 | Theo giờ server (UTC), không xử lý riêng múi giờ trong MVP | ✅ Resolved |
| R-14 | Log Q31 | Chỉ cần US-10 cho MVP; bỏ US-12 | ✅ Resolved |
| R-15 | Log Q40 | US-01/US-11 tạo bản ghi tương đương trong cùng bảng mới, dùng chung mặc định ưu tiên | ✅ Resolved |
| R-16 | Log Q32 | Mặc định mức ưu tiên = "Thường" nếu chưa có đánh giá cụ thể | ✅ Resolved |
| R-17 | Log Q33 | Đối chiếu tên + số điện thoại trong `patients`; không cần OTP | ✅ Resolved |
| R-18 | Log Q31 | Gộp vào US-10, không cần kênh thông báo đẩy riêng | ✅ Resolved |
| R-19 | Log Q34 | Bảng đơn giản trong PostgreSQL; không giới hạn thời gian lưu trữ | ✅ Resolved |
| R-20 | Log Q35 | Request đến sau 30 phút (giờ server) luôn coi là hết hạn — không có khoảng xung đột thật vì lazy-check | ✅ Resolved |
| R-21 | Log Q36 | Cho phép nhiều đề xuất treo đồng thời, không giới hạn; BR-10 tự chặn khi chấp nhận đề xuất thứ hai trùng giờ | ✅ Resolved |
| R-22 | Log Q37 | Mốc "thời gian chờ" giữ nguyên khi priority đổi; chỉ ảnh hưởng lần xếp hạng kế tiếp | ✅ Resolved |
| R-23 | Log Q38 | Patient chỉ thấy trạng thái của chính mình, không thấy thông tin người khác | ✅ Resolved |
| R-24 | Log Q29 | = R-12 (cùng quyết định) | ✅ Resolved |
| R-25 | Log Q39 | Không vi phạm Nguyên tắc I — thêm bảng/endpoint mới được phép | ✅ Resolved |
| R-26 | Log Q40 | Lưu mức ưu tiên ở bảng mới, không sửa `patients` — tránh rủi ro seed ghi đè | ✅ Resolved |
| R-27 | Log Q41 | Không SLA số liệu cụ thể; chỉ yêu cầu định tính "ngay sau" sự kiện slot trống | ✅ Resolved |
| R-28 | Log Q42 | Đồng bộ trong giao dịch → gián đoạn thì rollback toàn bộ, không cần retry riêng | ✅ Resolved |
| R-29 | Log Q43 | Chỉ vai trò `staff` được xem audit log | ✅ Resolved |
| R-30 | Log Q44 → AC-07 (mới) | Bắt buộc kiểm tra `patientId` khớp người gọi ở tầng service cho accept/reject/withdraw | ✅ Resolved |
| R-31 | Log Q45 → AC-08 (mới) | Mức ưu tiên y tế không hiển thị cho Patient dưới bất kỳ hình thức | ✅ Resolved |
| R-32 | Log Q46 | Mở rộng phạm vi ghi log để gồm cả gán/đổi mức ưu tiên | ✅ Resolved |
| R-33 | Log Q47 | Xác nhận là chủ ý, không phải lỗi thiên vị cần sửa | ✅ Resolved |

**Kết luận:** 33/33 vấn đề đã Resolved. Riêng **R-27** và mục "Business Goal/Expected Value" ở Canvas vẫn còn **1 điểm thật sự mở** (mục tiêu định lượng bằng số liệu cụ thể — không có KPI % trong case study) — đây **không phải lỗi chặn**, chỉ là thông tin bổ sung nếu bệnh viện muốn đo ROI sau triển khai. Requirement Package được coi là **sẵn sàng cho bước Architecture Blueprint** (xem `06-definition-of-done.md`).
