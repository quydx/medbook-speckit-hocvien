<!--
Sync Impact Report
- Version change: (template, chưa có giá trị) → 1.0.0
- Modified principles: không có (lần ban hành đầu tiên)
- Added sections:
  - Core Principles I–VIII (từ context/boi-canh-chung/10-nguyen-tac-va-rang-buoc.md)
  - Ràng buộc kỹ thuật bổ sung
  - Quy trình phát triển & cổng chất lượng
  - Governance
- Removed sections: không có
- Templates cần đối chiếu:
  - .specify/templates/plan-template.md ✅ mục "Constitution Check" đọc file này lúc chạy, không cần sửa
  - .specify/templates/spec-template.md ✅ không cần sửa
  - .specify/templates/tasks-template.md ✅ không cần sửa (test task là bắt buộc theo Nguyên tắc VIII)
- Follow-up TODOs: không có
- Ghi chú: bỏ qua mọi tham chiếu tới thư mục WB-2 (không tồn tại trong repo này).
-->

# MedBook Constitution

## Core Principles

### I. Không phá hợp đồng đang chạy

16 endpoint hiện có (`HT-API-01…16`) PHẢI giữ nguyên request, response và mã lỗi. Thay đổi chỉ
được **thêm** endpoint mới hoặc thêm điều kiện/side-effect không đổi hình dạng response; KHÔNG sửa
path hay response shape của endpoint cũ. 14 test tích hợp trong `tests/api.test.js` PHẢI luôn xanh;
một phần việc làm đỏ bất kỳ test nào trong số đó coi như chưa xong, bất kể phần mới đã đúng đến đâu.

*Lý do:* bản demo dạy học không có môi trường thử riêng; hỏng hệ thống đang chạy là hỏng buổi học.
Nguồn: `K-10`, `HT-API-01…16`.

### II. Không thêm dependency runtime

Chỉ dùng `express` và `pg` ở runtime. Thêm bất kỳ thư viện runtime nào (kể cả cron, queue, ORM,
thư viện tiện ích) là thay đổi quyết định kiến trúc: PHẢI được ghi lại thành ADR kèm lý do, không
được tự quyết ở mức một task. Dependency chỉ dùng khi phát triển (ví dụ `eslint`) không bị ràng buộc.

*Lý do:* dự án cam kết chạy bằng một lệnh `docker compose up`, không bước build, không ma trận
tương thích để bảo trì. Nguồn: `K-08`, `K-09`.

### III. Kiến trúc phân lớp, không nhảy tầng

- Route chỉ nhận/trả HTTP rồi gọi service; route KHÔNG viết SQL, KHÔNG chứa luật nghiệp vụ.
- Service chứa luật nghiệp vụ và giao dịch; service KHÔNG đụng đối tượng request/response.
- Repository chỉ chứa SQL tham số hóa; repository KHÔNG quyết định mã HTTP, KHÔNG chứa luật nghiệp vụ.
- Service KHÔNG gọi service khác — chỉ gọi xuống repository, để tránh vòng phụ thuộc.

*Lý do:* bốn endpoint hiện có gọi thẳng repository từ route là sai lệch đã biết (`HT-GAP-20`),
không phải mẫu để nhân rộng. Nguồn: `K-06`, `HT-GAP-20`.

### IV. SQL thuần, tham số hóa, không ORM

Mọi câu lệnh SQL PHẢI dùng tham số (`$1, $2, …`). Nối chuỗi giá trị người dùng vào SQL bị từ chối
ngay khi rà soát, không có ngoại lệ. KHÔNG đưa ORM hay query builder vào dự án.

*Lý do:* đơn giản, minh bạch cho mục đích giảng dạy, tránh lớp trừu tượng che lỗi tiêm SQL.
Nguồn: `K-01`.

### V. Đổi trạng thái đồng thời phải an toàn

- Mọi thao tác đổi `slots.status` PHẢI nằm trong một giao dịch, khóa dòng (`for update`) trước khi
  đọc và ghi.
- Mọi phép chuyển trạng thái đơn lẻ khác PHẢI dùng cập nhật có điều kiện (chỉ đổi khi đúng trạng
  thái nguồn, trả về dòng đã đổi) — KHÔNG đọc-rồi-ghi ở hai câu lệnh rời.
- Ràng buộc nghiệp vụ sống còn PHẢI có chỉ mục duy nhất ở cơ sở dữ liệu làm lớp phòng thủ cuối,
  không chỉ dựa vào kiểm tra ở tầng service.
- Khi một giao dịch khóa nhiều bảng, thứ tự khóa PHẢI cố định và giống nhau ở mọi luồng.

*Lý do:* việc sửa slot hiện tại kiểm tra rồi ghi ở hai câu lệnh riêng, không giao dịch
(`HT-GAP-10`) — một khe hở đồng thời thật, không được lặp lại. Nguồn: `K-04`, `HT-GAP-10`.

### VI. Không quy tắc nghiệp vụ nào thiếu mã và nguồn quyết định

Mọi quy tắc nghiệp vụ PHẢI có một mã ổn định, một nguồn quyết định (ai, khi nào, dựa trên gì) và
một thành phần chịu trách nhiệm duy nhất. Mã chỉ cấp một lần; loại bỏ thì đánh dấu bỏ, không xóa mã.
Thiếu thông tin để quyết một quy tắc thì PHẢI dừng lại, gắn nhãn `[CẦN XÁC NHẬN]` và nêu rõ thiếu
gì, vì sao quan trọng, ai nên trả lời — KHÔNG tự đặt quy tắc rồi trình bày như đã chốt.

*Lý do:* đây là điểm dễ tự bịa nhất khi đặc tả còn mơ hồ (ví dụ thứ tự ưu tiên chọn bệnh nhân).
Nguồn: `NT-02`, `NT-03`.

### VII. Tài liệu trước, code sau

Phát hiện tài liệu (yêu cầu hoặc thiết kế) sai/thiếu trong lúc viết code thì PHẢI dừng lại, sửa
tài liệu và đưa qua đúng cổng xác nhận của nó trước, rồi mới sửa code theo tài liệu đã sửa. KHÔNG
sửa code "cho đúng ý" rồi để tài liệu lệch lại phía sau.

*Lý do:* điểm đứt gãy thông tin này là nguyên nhân khiến việc rà soát tốn gấp đôi thời gian ở buổi
đầu của case study. Nguồn: `NT-05`.

### VIII. Kiểm thử từ tiêu chí chấp nhận, không từ code

Mỗi tiêu chí chấp nhận PHẢI có ít nhất một ca kiểm thử trỏ đúng về nó (ghi mã AC trong tên hoặc
comment của test). Ca kiểm thử được viết để chứng minh tiêu chí, KHÔNG viết bằng cách quan sát code
rồi mô tả lại. Luồng nào chạm tới ràng buộc duy nhất ở cơ sở dữ liệu PHẢI có kiểm thử đồng thời
(nhiều yêu cầu cùng lúc).

*Lý do:* 3/16 quy tắc hiện có không có test bảo vệ, 9 quy tắc chỉ được bảo vệ một phần — "test cũ
vẫn xanh" là bảo đảm yếu nếu không chủ động lấp khoảng trống này. Nguồn: `NT-08`, `09-truy-vet.md`.

## Ràng buộc kỹ thuật bổ sung

- **Ngăn xếp cố định:** Node.js 20, Express 4, PostgreSQL 16; giao diện HTML/CSS/JavaScript thuần
  (ES module, không framework, không bước build).
- **Xác thực demo có chủ ý yếu** (header `X-Demo-User-Id`, giả mạo được) — KHÔNG thay bằng xác thực
  thật trong phạm vi bài tập. Bù lại, mọi kiểm tra **quyền sở hữu dữ liệu** PHẢI nằm ở tầng service
  và có kiểm thử; KHÔNG dựa vào vai trò hay header để đảm bảo an toàn.
- **Thông báo lỗi** PHẢI bằng tiếng Việt, ngắn, không lộ câu lệnh SQL, tên bảng hay dấu vết kỹ thuật.
- **Khởi tạo và nạp dữ liệu mẫu** PHẢI chạy lại được nhiều lần không lỗi và KHÔNG BAO GIỜ ghi đè dữ
  liệu người dùng (hoặc một phiên chạy trước) đã tạo.

## Quy trình phát triển & cổng chất lượng

- `context/boi-canh-chung/` là nguồn sự thật về hệ thống đang chạy; PHẢI đọc trước khi thiết kế bất
  kỳ phần nào chạm vào luồng đặt lịch, hủy lịch hoặc trạng thái slot.
- Một phần việc chỉ coi là **xong** khi đồng thời: không thêm dependency runtime; 14 test cũ vẫn xanh;
  `npm run lint` sạch; mọi quy tắc được giao có vị trí hiện thực và kiểm thử tương ứng; kiểm tra
  quyền sở hữu ở tầng service đã có kiểm thử; mọi giả định trong lúc làm đã được xác nhận hoặc ghi
  thành câu hỏi mở.
- Trình tự Spec-Kit: constitution → specify → clarify → plan → checklist → tasks → analyze →
  implement → converge. `/speckit-implement` chỉ chạy khi mọi checklist đã tick và `/speckit-analyze`
  không còn finding CRITICAL.

## Governance

- Constitution này có hiệu lực cao hơn mọi tài liệu tham khảo khác trong repo khi có mâu thuẫn về
  ràng buộc bất biến; các tài liệu khác vẫn là nguồn đúng cho chi tiết nghiệp vụ/thiết kế không nêu ở đây.
- Vi phạm một nguyên tắc PHẢI được giải thích (lý do, phương án đơn giản hơn bị bỏ vì sao) trong mục
  "Complexity Tracking" của `plan.md` — không vi phạm âm thầm.
- **Sửa đổi:** mọi thay đổi đi qua `/speckit-constitution`, kèm Sync Impact Report. Phiên bản theo
  SemVer: MAJOR khi bỏ/định nghĩa lại nguyên tắc; MINOR khi thêm nguyên tắc/mục hoặc mở rộng đáng kể;
  PATCH khi chỉ làm rõ câu chữ.
- **Rà soát tuân thủ:** mỗi lần review code PHẢI đối chiếu lần lượt Nguyên tắc I–VIII; `/speckit-analyze`
  coi vi phạm constitution là finding CRITICAL.

**Version**: 1.0.0 | **Ratified**: 2026-12-02 | **Last Amended**: 2026-12-02
