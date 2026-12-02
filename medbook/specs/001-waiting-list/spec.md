# Feature Specification: Quản lý linh hoạt danh sách chờ (Waiting List)

**Feature Branch**: `001-waiting-list`

**Created**: 2026-12-02

**Status**: Implemented (đã hiện thực; `npm test` 33/33 pass, lint sạch — xem `tasks.md`)

**Input**: User description: "Quản lý linh hoạt danh sách chờ (waiting list) cho MedBook. Hiện hệ thống
không có cơ chế nào khi một khung giờ khám trống đột ngột; nhân viên phải gọi/nhắn từng bệnh nhân.
Tính năng mới: khi một slot trở nên khả dụng (do hủy lịch hoặc nhân viên mở lại slot), hệ thống tự
xác định bệnh nhân phù hợp nhất trong danh sách chờ theo mức ưu tiên y tế, thời gian chờ và sự phù
hợp chuyên khoa/bác sĩ; gửi đề xuất cho bệnh nhân; bệnh nhân phản hồi trong X phút; nếu từ chối hoặc
không phản hồi thì chuyển sang bệnh nhân kế tiếp; xử lý xung đột lịch; thông báo đầy đủ cho các bên.
Vai trò: bệnh nhân (patient), nhân viên (staff). Giữ nguyên mọi hành vi hiện có của MedBook; tuân
thủ constitution."

**Nguồn quyết định**: mọi quy tắc dưới đây trích từ `bai-nop/day2/act1/02-requirement-clarification-log.md`
(Log Qxx), `04-acceptance-criteria.md` (AC-xx) và `bai-nop/day2/act2/*` — không có quy tắc nào được suy
diễn mới ở bước này (Nguyên tắc VI). Bản tổng hợp kỹ thuật tương ứng: `spec/waitlist-feature.md`.

## Clarifications

### Session 2026-11-25

> Các câu trả lời dưới đây do Product Owner (đóng vai stakeholder) chốt trong Clarification Log Day 2;
> mỗi dòng ghi số câu hỏi gốc để truy vết.

- Q: Thời hạn phản hồi "X phút" là bao lâu, tính theo giờ nào? → A: **30 phút**, cố định cho mọi đề
  xuất, tính theo giờ server (UTC). (Log Q3, Q30)
- Q: Slot nào kích hoạt việc gửi đề xuất? → A: Chỉ slot **vừa được giải phóng** (bệnh nhân hủy lịch,
  hoặc nhân viên mở lại slot đã chặn); slot mới tạo không kích hoạt. (Log Q9)
- Q: Thứ tự chọn ứng viên khi nhiều người phù hợp? → A: Mức ưu tiên y tế giảm dần → khớp đúng bác sĩ
  của slot trước yêu cầu "bác sĩ nào cũng được" → ghi danh sớm hơn → mã tăng dần. Người đã chỉ định
  một bác sĩ khác không phù hợp với slot đó. (Log Q1, Q28)
- Q: Ai gán mức ưu tiên y tế, mặc định là gì? → A: 3 mức Khẩn cấp > Ưu tiên > Thường; chỉ nhân viên
  gán/đổi; chưa đánh giá thì mặc định **Thường**; bệnh nhân không tự chọn. (Log Q2, Q24, Q32)
- Q: "Tự động" chạy thế nào khi hệ thống không có tác vụ nền? → A: Chọn ứng viên ngay khi slot được giải
  phóng (cùng thao tác hủy/mở lại); hết hạn được phát hiện **khi có thao tác chạm tới đề xuất** (lazy-check),
  không dùng tiến trình nền. (Log Q29)
- Q: Slot có được giữ riêng trong lúc chờ phản hồi không? → A: Có — không hiển thị công khai, không đặt
  được qua luồng thường, nhân viên không sửa được. (Log Q19, Q21, Q26)
- Q: Bệnh nhân rút khỏi danh sách khi đang có đề xuất treo? → A: Đề xuất bị hủy ngay, chuyển người kế
  tiếp, không chờ hết hạn. (Log Q18)
- Q: Chấp nhận đúng lúc hết hạn thì sao? → A: Thao tác đến sau thời điểm hết hạn bị coi là hết hạn,
  không phải chấp nhận. (Log Q35)
- Q: Một bệnh nhân có giữ nhiều đề xuất cùng lúc được không? → A: Có, cho các slot khác nhau. (Log Q36)
- Q: Khi chấp nhận một đề xuất, các đề xuất đang treo khác của **cùng mục chờ** xử lý thế nào? → A: Hủy
  hộ ngay và chuyển các slot đó cho ứng viên kế tiếp. `[CẦN XÁC NHẬN — OQ-ARCH-01]`: quyết định do AI
  đưa ra khi không có Product Owner/Tech Lead duyệt; cần người có thẩm quyền chốt lại trước khi dùng thật.
- Q: Ai xem được audit log, mức ưu tiên có hiển thị cho bệnh nhân không? → A: Chỉ nhân viên xem audit
  log; mức ưu tiên **không bao giờ** hiển thị cho bệnh nhân. (Log Q43, Q45, Q46)
- Q: Có kiểm tra quyền sở hữu khi chấp nhận/từ chối/rút không? → A: Bắt buộc, ở tầng nghiệp vụ, vì xác
  thực demo giả mạo được. (Log Q44)
- Q: Kênh thông báo? → A: Trong ứng dụng — bệnh nhân thấy đề xuất khi mở/tải lại trang; không SMS/email,
  không thông báo đẩy (ngoài phạm vi, OQ-04).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Nhận và chấp nhận đề xuất khi có slot trống (Priority: P1) 🎯 MVP

Bệnh nhân không tìm được slot phù hợp nên ghi danh vào danh sách chờ của một chuyên khoa (tùy chọn chỉ
định bác sĩ). Khi một slot phù hợp được giải phóng, hệ thống tự chọn bệnh nhân phù hợp nhất và gửi đề
xuất trong ứng dụng; bệnh nhân chấp nhận trong 30 phút và có lịch hẹn thật.

**Why this priority**: Đây là giá trị cốt lõi — thay thế việc nhân viên gọi điện thủ công. Chỉ riêng
story này đã là một MVP dùng được.

**Independent Test**: Ghi danh một bệnh nhân, hủy một lịch hẹn cùng chuyên khoa, kiểm tra bệnh nhân
thấy đề xuất và chấp nhận được thành lịch hẹn.

**Truy vết Day 2**: US-01, US-04, US-05, US-07 · AC-01, AC-06 · BR-01, BR-03, BR-06

**Acceptance Scenarios**:

1. **Given** bệnh nhân X là ứng viên đứng đầu cho slot S vừa được giải phóng, đề xuất còn trong hạn 30
   phút và X không có lịch hẹn nào khác trùng ngày-giờ, **When** X chấp nhận, **Then** một lịch hẹn mới
   ở trạng thái "đã đặt" (chờ nhân viên xác nhận như luồng thường) được tạo cho X tại S, S chuyển sang
   "đã đặt", mục chờ của X chuyển "đã nhận". (AC-01)
2. **Given** không còn ai trong danh sách chờ phù hợp với slot S, **When** S được giải phóng, **Then**
   không có đề xuất nào được tạo và S hiển thị công khai, đặt được như bình thường. (AC-06)
3. **Given** nhân viên tạo một slot hoàn toàn mới, **When** slot đó xuất hiện, **Then** không có đề xuất
   nào được tạo. (BR-01)

---

### User Story 2 - Từ chối hoặc hết hạn thì chuyển người kế tiếp (Priority: P1)

Bệnh nhân nhận đề xuất nhưng không đi được, hoặc không phản hồi kịp. Hệ thống không để slot trống mà
chuyển ngay sang ứng viên kế tiếp; người từ chối vẫn giữ chỗ trong danh sách chờ.

**Why this priority**: Không có story này, một slot sẽ bị "kẹt" ở người đầu tiên — mất giá trị của US1.

**Independent Test**: Hai bệnh nhân cùng chờ; người đầu từ chối (hoặc để quá hạn) → người thứ hai nhận
đề xuất; người đầu vẫn ở trạng thái "đang chờ".

**Truy vết Day 2**: US-06, US-08 · AC-02, AC-04, AC-06 · BR-05

**Acceptance Scenarios**:

1. **Given** X đang có đề xuất còn hạn, **When** X từ chối, **Then** đề xuất đóng lại, mục của X trở lại
   "đang chờ" (không bị loại), ứng viên kế tiếp nhận đề xuất; không còn ai thì slot trở lại công khai. (AC-02)
2. **Given** đề xuất của X đã quá 30 phút, **When** có bất kỳ thao tác nào chạm tới đề xuất đó (X chấp
   nhận muộn, X mở xem danh sách chờ của mình), **Then** đề xuất bị coi là hết hạn — không phải chấp nhận
   —, mục của X trở lại "đang chờ", ứng viên kế tiếp nhận đề xuất. (AC-04)

---

### User Story 3 - Rút khỏi danh sách chờ (Priority: P2)

Bệnh nhân hết nhu cầu tự rút khỏi danh sách; nhân viên cũng có thể xóa mục của bất kỳ ai theo yêu cầu
qua điện thoại. Nếu đang có đề xuất treo, slot được chuyển ngay cho người kế tiếp.

**Why this priority**: Cần để danh sách không đầy người đã hết nhu cầu, nhưng hệ thống vẫn chạy được
(hết hạn sẽ tự dọn) nếu chưa có.

**Independent Test**: Bệnh nhân đang có đề xuất treo rút khỏi danh sách → đề xuất bị hủy, người kế tiếp
nhận đề xuất ngay.

**Truy vết Day 2**: US-02, US-14 · AC-03

**Acceptance Scenarios**:

1. **Given** X đang có đề xuất treo còn hạn, **When** X rút khỏi danh sách chờ, **Then** đề xuất bị hủy
   ngay, mục của X chuyển "đã rút", ứng viên kế tiếp nhận đề xuất không chờ hết hạn. (AC-03)
2. **Given** mục chờ của bệnh nhân Y, **When** nhân viên xóa mục đó, **Then** mục chuyển "đã rút". (US-14)
3. **Given** mục chờ của bệnh nhân Y, **When** bệnh nhân X (khác Y) cố xóa mục đó, **Then** bị từ chối
   vì không có quyền, mục của Y không đổi.

---

### User Story 4 - Nhân viên điều phối danh sách chờ (Priority: P2)

Nhân viên ghi danh hộ bệnh nhân gọi điện (kèm mức ưu tiên), đổi mức ưu tiên khi có đánh giá lâm sàng
mới, xem toàn bộ danh sách chờ và nhật ký thao tác.

**Why this priority**: Mức ưu tiên y tế là tiêu chí xếp hạng đầu tiên; không có story này mọi người
đều ở mức "Thường" — hệ thống vẫn chạy nhưng không phản ánh mức độ khẩn cấp.

**Independent Test**: Nhân viên ghi danh hai bệnh nhân với hai mức ưu tiên khác nhau → slot trống được
đề xuất cho người ưu tiên cao hơn dù ghi danh sau; nhật ký ghi đủ các thao tác.

**Truy vết Day 2**: US-09, US-10, US-11, US-13 · BR-02, BR-03, BR-08

**Acceptance Scenarios**:

1. **Given** nhân viên ghi danh hộ bệnh nhân với mức "Khẩn cấp", **When** lưu, **Then** mục được tạo với
   đúng mức đó; bệnh nhân tự ghi danh thì luôn là "Thường". (US-11, BR-02)
2. **Given** hai bệnh nhân cùng chờ, người ghi danh sau có mức ưu tiên cao hơn, **When** slot được giải
   phóng, **Then** người ưu tiên cao hơn nhận đề xuất. (BR-03)
3. **Given** cùng mức ưu tiên, một người chỉ định đúng bác sĩ của slot, một người "bác sĩ nào cũng được",
   **When** slot được giải phóng, **Then** người chỉ định đúng bác sĩ nhận đề xuất. (BR-03)
4. **Given** một hành động bất kỳ trên danh sách chờ (ghi danh, đổi ưu tiên, rút, tạo/chấp nhận/từ chối/
   hết hạn đề xuất), **When** nhân viên xem nhật ký, **Then** thấy đủ ai, làm gì, lúc nào. (BR-08)

---

### User Story 5 - Giữ slot riêng trong lúc chờ phản hồi (Priority: P2)

Trong 30 phút chờ phản hồi, slot thuộc về người nhận đề xuất: người khác không thấy, không đặt được, và
nhân viên không vô tình sửa được.

**Why this priority**: Bảo đảm cam kết với người nhận đề xuất; thiếu nó, US1 có thể thất bại vì người
khác đặt mất slot.

**Independent Test**: Khi một slot đang được giữ cho đề xuất: tìm slot trống không thấy nó; đặt trực
tiếp bị từ chối; nhân viên sửa slot bị từ chối.

**Truy vết Day 2**: US-15 · AC-05 · BR-07

**Acceptance Scenarios**:

1. **Given** slot S đang được giữ cho một đề xuất còn hạn, **When** bệnh nhân khác tìm hoặc đặt S, **Then**
   S không xuất hiện trong danh sách trống và việc đặt bị từ chối với thông báo "Khung giờ đã được đặt".
2. **Given** slot S đang được giữ, **When** nhân viên sửa S dưới bất kỳ hình thức nào, **Then** bị từ chối
   với thông báo "Slot đang được giữ cho một đề xuất danh sách chờ". (US-15)
3. **Given** X chấp nhận đề xuất nhưng S đã không còn trống vì lý do ngoài dự kiến, **When** X chấp nhận,
   **Then** bị từ chối "Khung giờ đã được đặt". (AC-05)

---

### User Story 6 - Bảo vệ quyền sở hữu và dữ liệu y tế (Priority: P1)

Chỉ đúng chủ đề xuất được chấp nhận/từ chối nó; bệnh nhân không bao giờ thấy mức ưu tiên y tế.

**Why this priority**: Xác thực demo giả mạo được (`HT-GAP-12`) — thiếu story này, bất kỳ ai cũng cướp
được slot của người khác hoặc đọc được dữ liệu sức khỏe nhạy cảm.

**Independent Test**: Bệnh nhân Y gửi chấp nhận/từ chối cho đề xuất của X → bị từ chối, đề xuất của X
không đổi; bệnh nhân xem danh sách chờ của mình không có thông tin ưu tiên.

**Truy vết Day 2**: AC-07, AC-08 · BR-08 · Log Q44, Q45

**Acceptance Scenarios**:

1. **Given** đề xuất đang treo cho X, **When** Y (khác X) gửi chấp nhận hoặc từ chối, **Then** bị từ chối
   vì không thuộc quyền sở hữu; đề xuất của X tiếp tục chờ bình thường. (AC-07)
2. **Given** X xem "Danh sách chờ của tôi", **When** dữ liệu trả về, **Then** không chứa mức ưu tiên y tế
   dưới bất kỳ hình thức nào. (AC-08)

---

### Edge Cases

- **Danh sách chờ trống / hết ứng viên** → slot trở lại công khai (AC-06).
- **Tất cả ứng viên lần lượt từ chối/hết hạn** → mỗi lần chuyển người kế tiếp; người cuối cùng xong thì
  slot trở lại công khai (AC-02, AC-04, AC-06).
- **Ứng viên đã có lịch hẹn đang hoạt động trùng đúng ngày-giờ** → bị bỏ qua, xét người kế tiếp (BR-03).
- **Hai yêu cầu chấp nhận cùng một đề xuất cùng lúc** → đúng một yêu cầu thành công, yêu cầu còn lại nhận
  "Đề xuất không còn hiệu lực".
- **Chấp nhận đúng lúc hết hạn** → coi là hết hạn (Log Q35).
- **Một mục chờ được đề xuất cho hai slot cùng lúc rồi chấp nhận một** → đề xuất còn lại bị hủy hộ, slot
  đó chuyển cho người kế tiếp (OQ-ARCH-01, `[CẦN XÁC NHẬN]`).
- **Ghi danh với bác sĩ không thuộc chuyên khoa đã chọn** → bị từ chối (nếu không, mục đó sẽ không bao
  giờ khớp slot nào).
- **Mức ưu tiên không hợp lệ** → bị từ chối.
- **Đổi mức ưu tiên của mục không còn "đang chờ"** → bị từ chối.
- **Một ứng viên đã từng được đề xuất cho chính slot đó** → không được đề xuất lại cho slot đó.

## Requirements *(mandatory)*

### Functional Requirements

**Ghi danh & quản lý danh sách chờ**

- **FR-001**: Bệnh nhân PHẢI ghi danh được vào danh sách chờ của một chuyên khoa, tùy chọn chỉ định một
  bác sĩ thuộc đúng chuyên khoa đó. (US-01)
- **FR-002**: Nhân viên PHẢI ghi danh hộ được một bệnh nhân, kèm mức ưu tiên y tế. (US-11)
- **FR-003**: Mức ưu tiên y tế có đúng 3 giá trị Khẩn cấp > Ưu tiên > Thường; chỉ nhân viên gán/đổi được;
  mặc định Thường. (BR-02)
- **FR-004**: Nhân viên PHẢI đổi được mức ưu tiên của một mục đang chờ. (US-09)
- **FR-005**: Bệnh nhân PHẢI tự rút được mục của mình; nhân viên PHẢI xóa được mục của bất kỳ ai; bệnh
  nhân KHÔNG xóa được mục của người khác. (US-02, US-14)
- **FR-006**: Hệ thống PHẢI từ chối ghi danh khi bác sĩ được chọn không thuộc chuyên khoa đã chọn.

**Chọn ứng viên & đề xuất (Offer Engine)**

- **FR-007**: Hệ thống PHẢI tự chọn ứng viên ngay khi một slot chuyển sang trống do hủy lịch hoặc nhân
  viên mở lại; KHÔNG kích hoạt với slot mới tạo hoặc thao tác không đổi gì. (BR-01)
- **FR-008**: Ứng viên phù hợp = đang chờ, đúng chuyên khoa, (không chỉ định bác sĩ HOẶC đúng bác sĩ của
  slot), không có lịch hẹn đang hoạt động trùng ngày-giờ, chưa từng được đề xuất slot đó. Xếp hạng theo
  thứ tự đã chốt ở Clarifications. (BR-03)
- **FR-009**: Mỗi slot có tối đa một đề xuất đang chờ tại một thời điểm. (BR-04)
- **FR-010**: Đề xuất có hạn 30 phút (giờ server/UTC) kể từ lúc tạo; hết hạn được phát hiện khi có thao
  tác chạm tới đề xuất. (BR-05)
- **FR-011**: Khi đề xuất bị từ chối, hết hạn, hủy do rút, hoặc không thành công, hệ thống PHẢI chuyển
  ngay sang ứng viên kế tiếp; hết ứng viên thì slot trở lại công khai. (US-08, AC-06)

**Phản hồi đề xuất**

- **FR-012**: Chấp nhận PHẢI tạo lịch hẹn giống hệt luồng đặt lịch thường (trạng thái "đã đặt", vẫn cần
  nhân viên xác nhận); hình thức khám mặc định "trực tiếp" (OQ-01). (BR-06)
- **FR-013**: Từ chối KHÔNG loại bệnh nhân khỏi danh sách chờ. (AC-02)
- **FR-014**: Chấp nhận một đề xuất PHẢI hủy các đề xuất đang chờ khác của cùng mục chờ và chuyển các
  slot đó cho người kế tiếp. `[CẦN XÁC NHẬN — OQ-ARCH-01]`

**Giữ slot riêng**

- **FR-015**: Slot đang giữ cho đề xuất KHÔNG hiển thị trong danh sách trống công khai, KHÔNG đặt được qua
  luồng thường, KHÔNG sửa được bởi nhân viên — vô điều kiện. (BR-07)

**Quyền & riêng tư & truy vết**

- **FR-016**: Chỉ đúng chủ đề xuất được chấp nhận/từ chối; kiểm tra ở tầng nghiệp vụ. (AC-07)
- **FR-017**: Dữ liệu trả cho bệnh nhân KHÔNG BAO GIỜ chứa mức ưu tiên y tế. (AC-08, BR-08)
- **FR-018**: Mọi hành động trên danh sách chờ PHẢI được ghi nhật ký (ai, hành động, đối tượng, lúc nào),
  lưu vô thời hạn, chỉ nhân viên xem. (BR-08)
- **FR-019**: Bệnh nhân PHẢI xem được các mục chờ của mình cùng đề xuất đang treo và thời hạn còn lại. (US-03/04)
- **FR-020**: Mọi hành vi hiện có của MedBook (16 endpoint, 14 test) PHẢI giữ nguyên. (Nguyên tắc I)

### Key Entities

- **Mục chờ (Waitlist Entry)**: một bệnh nhân chờ một chuyên khoa (tùy chọn một bác sĩ); có mức ưu tiên
  y tế, trạng thái (đang chờ / đã nhận / đã rút), thời điểm ghi danh.
- **Đề xuất (Offer)**: gắn một mục chờ với một slot cụ thể; trạng thái (đang chờ / đã nhận / từ chối /
  hết hạn / hủy), thời điểm tạo, thời điểm hết hạn.
- **Sự kiện slot được giải phóng (Slot Freed Event)**: ghi nhận một slot vừa trở nên trống, chờ Offer
  Engine xử lý.
- **Nhật ký danh sách chờ (Audit Log)**: ai làm hành động gì, trên mục nào, lúc nào, chi tiết.
- Dùng lại không đổi: **Bệnh nhân, Bác sĩ, Chuyên khoa, Slot, Lịch hẹn** của hệ thống hiện có.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% slot được giải phóng mà có ít nhất một ứng viên phù hợp đều có đề xuất được tạo ngay
  trong cùng thao tác hủy/mở lại — nhân viên không phải liên hệ thủ công cho các slot này.
- **SC-002**: Không có slot nào từng có nhiều hơn một đề xuất đang chờ, kể cả khi nhiều thao tác xảy ra
  đồng thời.
- **SC-003**: Với hai yêu cầu chấp nhận đồng thời cho cùng một đề xuất, đúng 1 thành công trong 100% lần thử.
- **SC-004**: 0 phản hồi dành cho bệnh nhân chứa mức ưu tiên y tế.
- **SC-005**: 100% hành vi hiện có giữ nguyên (14/14 test cũ xanh).
- **SC-006**: 100% thay đổi trạng thái của mục chờ và đề xuất truy được trong nhật ký.
- **SC-007**: 8/8 tiêu chí chấp nhận AC-01→AC-08 có kiểm thử tự động trỏ về và đều đạt.

## Assumptions

- Người dùng là bệnh nhân và nhân viên của hệ thống MedBook hiện có; dùng lại xác thực demo
  (`X-Demo-User-Id`), không thêm cơ chế đăng nhập mới.
- Không có tiến trình nền: hết hạn chỉ được phát hiện khi có thao tác chạm tới đề xuất (đã chốt, Log Q29).
- Thông báo chỉ trong ứng dụng; bệnh nhân thấy đề xuất khi mở/tải lại trang (OQ-04, ngoài phạm vi).
- Nhân viên ghi danh hộ chọn bệnh nhân từ danh sách tài khoản sẵn có; tra cứu theo tên/SĐT nằm ngoài
  phạm vi (OQ-02).
- Không giới hạn số mục chờ đồng thời của một bệnh nhân (OQ-03, chưa có quyết định Day 2).
- Bệnh nhân không chọn hình thức khám khi chấp nhận đề xuất — mặc định trực tiếp (OQ-01).
- Toàn bộ quyết định ở Clarifications do Product Owner đóng vai chốt trong phiên học — mức Assumption nền
  như Clarification Log Day 2, chưa phải xác nhận của bệnh viện thật.
