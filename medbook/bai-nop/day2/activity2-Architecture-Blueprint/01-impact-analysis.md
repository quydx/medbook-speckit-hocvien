# Impact Analysis — Dynamic Appointment Rescheduling & Waiting List Management

> **Vai trò:** Software Architect.
> **Activity 2 — Bước 1.** Input: Requirement Context (Activity 1) + Current System Context (`medbook/context/boi-canh-chung/`, `medbook/doc/adr/`, source code `src/**`).
> **Quy ước:** Không đề xuất phương án kiến trúc ở bước này. Không thiết kế lại toàn bộ hệ thống. Nội dung chưa đủ căn cứ đánh dấu **[Cần xác nhận]**.

---

## 1. Task-specific Context (được chọn lọc từ Requirement Context + Current System Context)

### 1.1 User Stories & Acceptance Criteria liên quan
Toàn bộ 14 US hoạt động (US-01→US-11, US-13→US-15, xem `03-user-story-backlog.md`) và 8 AC (`04-acceptance-criteria.md`) đều liên quan — đây là một tính năng mới hoàn toàn, không có US nào nằm ngoài phạm vi phân tích tác động.

### 1.2 Business Rules liên quan (từ Log đã Answered)
| Rule | Nội dung | Nguồn |
|---|---|---|
| BR-waitlist-match | Lazy-check, chạy đồng bộ trong giao dịch hủy lịch/mở slot, không cần tác vụ nền | Log Q29 |
| BR-waitlist-hold | Không đổi `slots.status`; "giữ riêng" là điều kiện lọc ở tầng service | Log Q21 |
| BR-waitlist-trigger | Chỉ slot **vừa giải phóng** (hủy lịch hoặc Staff mở lại) kích hoạt; không áp dụng slot mới tạo | Log Q9, Q20 |
| BR-waitlist-ownership | Bắt buộc kiểm tra quyền sở hữu đề xuất ở tầng service trước accept/reject/withdraw | Log Q44 |
| BR-waitlist-privacy | Mức ưu tiên y tế không hiển thị cho Patient dưới bất kỳ hình thức | Log Q45 |
| BR-waitlist-data | Dữ liệu waitlist nằm ở bảng mới, không sửa `patients` | Log Q40 |

### 1.3 Existing Modules/Services liên quan
`appointmentService.js` (HT-CMP-14, đặc biệt `cancelAppointment`) · `slotService.js` (HT-CMP-13, đặc biệt `updateSlot` nhánh mở lại) · `appointmentRepository.js` (HT-CMP-18) · `slotRepository.js` (HT-CMP-17) · `middleware/demoAuth.js`, `requireRole.js` (HT-CMP-07, 08).

### 1.4 Existing APIs & Database Entities liên quan
`POST /api/appointments` (HT-API-12) · `POST /api/appointments/:id/cancel` (HT-API-16, = flow **F-2**) · `PUT /api/slots/:id` (HT-API-11, = flow **F-4**) · `GET /api/slots/available` (HT-API-08) · bảng `slots` (HT-ENT-05), `appointments` (HT-ENT-06), `patients` (HT-ENT-01).

### 1.5 Technical / Security / Privacy Constraints liên quan
- **Nguyên tắc I–VIII** (`10-nguyen-tac-va-rang-buoc.md`): không phá 16 endpoint/14 test hiện có; không thêm runtime dependency ngoài `express`/`pg`; giữ phân lớp route→service→repository; chỉ SQL tham số hóa; thay đổi trạng thái slot phải trong giao dịch có khóa dòng; mọi Business Rule mới cần mã + nguồn quyết định; docs trước code; test theo AC.
- **Quy ước hiện có** (`06-thanh-phan-va-luong.md` §4): *"Service không gọi service khác"* — đây không phải một ADR bắt buộc, chỉ là quan sát về code hiện tại, nhưng là điểm cần cân nhắc khi Extend `appointmentService`/`slotService`.
- **HT-GAP-10**: `slotService.updateSlot` kiểm tra rồi ghi **không** nằm trong giao dịch — khe hở có thật, độc lập với tính năng mới nhưng **chắn đường** nếu ta cần gắn thêm logic waitlist vào đúng chỗ slot được mở lại.
- **HT-GAP-12**: xác thực demo giả mạo được bằng header — là lý do AC-07/BR-waitlist-ownership bắt buộc kiểm tra quyền sở hữu ở tầng service, không thể tin `X-Demo-User-Id` một cách đơn thuần.
- **HT-GAP-23**: lệch múi giờ UTC vs giờ máy người dùng — ảnh hưởng đến việc tính "slot từ hôm nay" khi liệt kê waitlist entries theo `specialization`/`doctor`, không ảnh hưởng trực tiếp cơ chế 30 phút (đã chốt theo giờ server — Log Q30).

### 1.6 Open Questions / Assumptions cần lưu ý khi thiết kế
- **[Cần xác nhận] OQ-ARCH-01:** Một waitlist entry có thể đang "đang chờ" nhiều đề xuất (offer) treo cùng lúc cho các slot khác nhau (Log Q36 cho phép). Nếu bệnh nhân chấp nhận một đề xuất, **các đề xuất treo khác của cùng entry đó có cần tự động hủy không?** AC hiện có (04) chỉ mô tả 1 đề xuất tại một thời điểm, không có AC cho trường hợp này.
- Mọi quyết định Business Rule ở trên đến từ Product Owner đóng vai stakeholder (Activity 1) — chưa phải xác nhận thật từ Medical Staff/bác sĩ.

---

## 2. Impact Analysis Matrix

| Requirement | Module/Component Impact | Loại thay đổi | API/Data liên quan | Mức độ |
|---|---|---|---|---|
| US-01, US-11 (ghi danh vào waitlist) | **WaitlistService** (mới) · **WaitlistRepository** (mới) | New | Bảng mới `waitlist_entries`; endpoint mới `POST /api/waitlist` | Medium |
| US-02 (tự rút) / US-14 (Staff xóa) | WaitlistService, WaitlistRepository | New | `waitlist_entries.status` | Low |
| US-03 (xem trạng thái của mình) | WaitlistService | New | `GET /api/waitlist/my-status` — **không** trả trường priority (Log Q45) | Low |
| US-07 (tự động chọn người phù hợp), US-08 (tự chuyển người kế tiếp) — AC-01→AC-06 | **appointmentService.cancelAppointment** (F-2) · **slotService.updateSlot** nhánh mở lại (F-4) · **WaitlistService** (mới, thuật toán xếp hạng) | Extend (2 service hiện có) + New (service mới) | `POST /api/appointments/:id/cancel`, `PUT /api/slots/:id`; bảng mới `waitlist_offers` | **High** — chạm vào 2 luồng giao dịch đang có test (F-2, F-4) |
| US-04, US-05, US-06 (nhận/chấp nhận/từ chối đề xuất) — AC-01, AC-02, AC-07 | **WaitlistService** (mới) · tái dùng logic tạo appointment của `appointmentService.bookAppointment` | New (endpoint) + Reuse (logic tạo lịch hẹn, HT-BR-05→08) | Endpoint mới `POST /api/waitlist/offers/:id/accept`, `.../reject`; ghi vào `appointments`, `slots` qua pattern giao dịch hiện có | Medium |
| US-04 Exception (rút khi đang có đề xuất treo) — AC-03 | WaitlistService | New | `waitlist_offers.status` | Low |
| Timeout 30 phút — AC-04 | WaitlistService (lazy-check, Log Q29) | New | `waitlist_offers.expires_at` | Medium — cần đúng ngay cả khi không ai gọi API đúng lúc hết hạn (lazy-check) |
| Conflict — slot bị Staff chặn trong lúc giữ riêng — AC-05 | **slotService.updateSlot** | Extend | `PUT /api/slots/:id` — cần chặn sửa slot đang giữ riêng cho đề xuất (US-15, Log Q26) | Medium |
| `GET /api/slots/available`, `POST /api/appointments` khi slot đang bị giữ riêng (Log Q21) | **slotRepository.listAvailable**, **appointmentService.bookAppointment** | Extend | Cần loại slot đang có `waitlist_offers.status = 'dang_cho'` khỏi kết quả và chặn đặt lịch thường | **High** — chạm vào 2 endpoint public đã có test (HT-API-08, HT-API-12) |
| US-09 (gán mức ưu tiên — MVP hạ xuống Should, Log Q24/Q32) | WaitlistService | New | `waitlist_entries.priority`; endpoint mới `PUT /api/waitlist/:id/priority` | Low |
| US-10 (Staff xem toàn bộ danh sách) | WaitlistService, WaitlistRepository | New | `GET /api/waitlist` (staff) | Low |
| US-13 (audit log) | **WaitlistAuditService** (mới, hoặc tích hợp trong WaitlistService) | New | Bảng mới `waitlist_audit_log`; endpoint mới `GET /api/waitlist/audit-log` (staff) | Low |
| AC-07 (chống giả mạo quyền sở hữu) | WaitlistService | New | Mọi endpoint accept/reject/withdraw phải so khớp `patientId` với `req.user` (middleware hiện có `demoAuth` chỉ xác thực, không xác thực quyền sở hữu — bổ sung ở service) | Medium — lỗ hổng bảo mật nếu bỏ sót (xem `05-requirement-review-report.md` R-30) |
| AC-08 (không lộ priority cho Patient) | WaitlistRepository / tầng serialize response | New | `GET /api/waitlist/my-status` phải loại trường `priority` trước khi trả về | Low |

**Thành phần hiện có được Reuse hoàn toàn, không Extend:** `demoAuth.js`, `requireRole.js` (middleware xác thực/phân quyền tái dùng y nguyên) · pattern giao dịch "khóa dòng → kiểm tra → ghi" (`appointmentService.js:14-33`) · pattern SQL tham số hóa và alias camelCase (`slotSelect`, `appointmentSelect`) · logic tạo appointment `booked` khi chấp nhận đề xuất (HT-BR-05→08 áp dụng lại y nguyên, không viết lại).

**Business Flow & Integration Point bị ảnh hưởng nhiều nhất:** **F-2 (hủy lịch)** và **F-4 (mở lại slot)** — đây là 2 "điểm nối" duy nhất nơi logic waitlist phải được gọi tới; cả hai đều đã có test tích hợp (HT-CMP-27), nên mọi thay đổi ở đây có rủi ro regression cao nhất trong toàn bộ tính năng.

**Dependency / constraint / risk cần lưu ý:**
- F-4 (`slotService.updateSlot`) hiện **không** chạy trong giao dịch (HT-GAP-10) — gắn logic waitlist vào đây yêu cầu quyết định: vá luôn khe hở này (an toàn hơn nhưng tăng phạm vi thay đổi) hay giữ nguyên và chấp nhận rủi ro đã biết (xem Bước 2, các phương án sẽ xử lý khác nhau).
- Quy ước "service không gọi service khác" sẽ bị phá nếu `appointmentService`/`slotService` gọi trực tiếp một `waitlistService` mới — không vi phạm Nguyên tắc nào đã ghi nhận, nhưng là một lựa chọn kiến trúc cần cân nhắc ở Bước 2.
- OQ-ARCH-01 (đề xuất treo song song) **[Cần xác nhận]** — ảnh hưởng tới thiết kế `waitlist_offers` (có cần ràng buộc "tối đa 1 offer đang chờ / entry" hay không).

---

## Human checkpoint (tự rà soát trước khi sang Bước 2)

- [x] Task-specific Context đủ cho Impact Analysis — dựa trên toàn bộ US/AC/Log đã Answered + 06/05/04/07 của Current System Context.
- [x] Không bỏ sót Requirement quan trọng — 14/14 US hoạt động đều xuất hiện trong ma trận.
- [x] Module/API/data bị ảnh hưởng chính xác theo code thật (`06-thanh-phan-va-luong.md`, `05-api.md`).
- [x] Phân loại Reuse/Extend/New hợp lý — chỉ 2 service hiện có bị Extend (đúng 2 điểm nối F-2/F-4), còn lại là New.
- [ ] **OQ-ARCH-01 cần được làm rõ trước khi hoàn thiện Data/State View ở Bước 4** (giữ nguyên là Open Question, chưa tự quyết).
