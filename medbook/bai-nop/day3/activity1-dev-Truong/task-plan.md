# Task Plan — Phân rã User Story và chọn coding task

> **Bước WB-3:** Activity 1 · Bước 0 — Chọn coding task
> **Ngày:** 2026-12-02 · **Trạng thái:** AI đề xuất — **nhóm đã quyết định** (mục 6)
> **Input:** `bai-nop/day2/requirement-context/` (UserStories, AcceptanceCriteria, BusinessRules, PrioritizedBacklog) · `bai-nop/day2/design-context/` (DC-01 → DC-05) · mã nguồn MedBook hiện có

## 1. Phạm vi MVP (từ PrioritizedBacklog.md)

Must Have: **US-01** Thêm vào danh sách chờ → **US-04** Tự động mời lần lượt → **US-06** Xem đề xuất → **US-07** Chấp nhận → **US-08** Từ chối.
Kiến trúc dùng để chia task: **Option C — Outbox + worker** (DC-03, khuyến nghị của AI, *chưa có chữ ký Architect*).

## 2. Phân rã thành coding task

| Task | User Story | Nội dung | Module bị ảnh hưởng | Thay đổi API / UI / DB | Phụ thuộc | Ước lượng |
| --- | --- | --- | --- | --- | --- | :---: |
| **T1** | nền | Bảng `waitlist_entries`, `slot_offers`, `slot_events` + 2 chỉ mục duy nhất | `src/db/migrate.js`, `seed.js` | DB: 3 bảng mới | — | S |
| **T2** | nền | Repository mục chờ, đề xuất, sự kiện | `src/repositories/` (3 file mới, 2 file mở rộng) | — | T1 | M |
| **T3** | US-04 | Luật chọn ứng viên dạng hàm thuần (BR-02/03/04/12) | `src/rules/waitlistRules.js` (mới) | — | — | S |
| **T4** | US-04 | Offer Engine + worker `setInterval`: chọn, tạo đề xuất, hết hạn | `src/services/offerEngine.js`, `src/workers/offerWorker.js`, `server.js` | — | T2, T3 | L |
| **T5** | US-04 | Điểm kích hoạt: hủy lịch / mở lại slot ghi sự kiện outbox | `appointmentService.js`, `slotService.js` (vá HT-GAP-10) | API cũ **không đổi phản hồi** | T1, T2 | M |
| **T6** | **US-07** | **Bệnh nhân chấp nhận đề xuất** | `src/services/offerService.js`, `src/routes/waitlist.routes.js`, `public/js/views/patient.js` | API mới `POST /api/offers/:id/accept`; UI nút *Chấp nhận* | T1, T2, T3 | M |
| **T7** | US-08, US-06 | Bệnh nhân xem và từ chối đề xuất | `offerService.js`, `patient.js` | API mới `GET /api/my-offers`, `POST /api/offers/:id/decline`; UI thẻ đề xuất | T1, T2 | S |
| **T8** | US-01/02/03/05 | Nhân viên quản lý danh sách chờ, theo dõi đề xuất | `waitlistService.js`, `staff.js`, `index.html` | API mới: 4 endpoint staff; UI form + danh sách | T1, T2 | M |
| **T9** | tất cả | Kiểm thử theo AC, có kiểm thử đồng thời | `tests/` | — | từng task | M |

## 3. Coding task được chọn

| | |
| --- | --- |
| **Task ID** | **T6** |
| **Task name** | Bệnh nhân chấp nhận đề xuất khung giờ |
| **Task objective** | Bệnh nhân có đề xuất còn hạn bấm *Chấp nhận* ⇒ trong **một giao dịch**: tạo lịch hẹn, slot chuyển *đã đặt*, đề xuất *đã chấp nhận*, mục chờ *đã xếp lịch*. Đề xuất hết hạn, không còn hiệu lực, của người khác, hoặc slot đã mất ⇒ từ chối rõ ràng. Hai người tranh nhau ⇒ đúng một người thành công |
| **Related User Story** | **US-07** — *Là bệnh nhân nhận được đề xuất, tôi muốn chấp nhận đề xuất, để có lịch khám sớm hơn mà không cần gọi điện cho bệnh viện* |
| **AC** | AC-07.1 → AC-07.12 |
| **BR** | BR-09, BR-10, BR-14(a), BR-15, BR-17 (+ HT-BR-07, HT-BR-08) |

**Vì sao chọn T6:**
1. Đây là lúc giá trị nghiệp vụ **thực sự xảy ra**: slot được lấp.
2. Task có nhiều luật nghiệp vụ nhất trên một luồng: quyền sở hữu, hết hạn, trạng thái, slot còn trống.
3. Task chạm đúng **rủi ro lớn nhất** của tính năng, đó là đồng thời (tình huống bắt buộc 1 và 3 của Activity 2 Buổi 2).
4. Kích thước vừa với một buổi (M), kiểm thử độc lập được qua API.

**Điều kiện để T6 chạy được:** T1, T2, T3 (dữ liệu và luật). Để có dữ liệu thử, T4 và T5 phải sinh được đề xuất. AI đã sinh code cho **toàn bộ T1–T9** trong một lượt, nhưng các bước WB-3 (context → coding → test → review → gate) được làm chi tiết cho **T6**.

## 4. Rủi ro và giả định

| Loại | Nội dung | Nguồn |
| --- | --- | --- |
| Rủi ro | **Đồng thời:** chấp nhận đề xuất vs đặt trực tiếp vs worker hết hạn vs bấm hai lần | DC-05 SR-01..07 |
| Rủi ro | **Múi giờ:** CSDL chạy UTC, giờ slot không kèm múi giờ — ảnh hưởng hạn và luật 30 phút | HT-GAP-23 |
| Rủi ro | **Trùng lịch:** hệ thống không chặn bệnh nhân đặt hai lịch trùng giờ; T6 không kiểm lại khi chấp nhận | HT-GAP-03, AC-07.12 |
| Rủi ro | Một mục chờ giữ hai đề xuất ⇒ có thể ra hai lịch | SR-04 / Q-28 |
| Giả định | Q-17 **(b) không giữ chỗ**: slot có thể bị đặt trực tiếp khi đề xuất đang chờ | DC-03 §5 |
| Giả định | Q-09: `type` **bắt buộc** khi chấp nhận, lịch tạo ở trạng thái *đã đặt (chờ xác nhận)* | DC-04 §4 |
| Giả định | X = 15 phút, `APP_TIMEZONE=Asia/Ho_Chi_Minh` | BusinessRules Q-12 |

## 5. Chiến lược Unit Test cho T6

- **Unit test thuần (không CSDL, không mock):** luật `responseBlocker` (BR-10) và `isValidAppointmentType` (Q-09), trong `tests/waitlistRules.test.js`.
- **Test hành vi qua API + CSDL thật** (theo khuôn `tests/api.test.js` của dự án, không mock): AC-07.1, 07.4–07.11, SR-04, trong `tests/waitlist.test.js`.
- **Bắt buộc có test đồng thời:** hai lần chấp nhận cùng lúc; chấp nhận vs đặt trực tiếp (nguyên tắc VIII).
- Không test chi tiết cài đặt như thứ tự câu SQL; chỉ test kết quả quan sát được: mã HTTP, trạng thái slot / lịch / đề xuất / mục chờ.

## 6. Team decision

| Nội dung | Quyết định của nhóm |
| --- | --- |
| Task được chọn | ☑ **T6 — Bệnh nhân chấp nhận đề xuất (US-07)** |
| Phạm vi đã thống nhất | Toàn bộ AC-07.1 → AC-07.12 của US-07. Task nền T1–T5, T7–T9 do AI sinh cùng lượt được **giữ lại** (cần để T6 chạy đầu–cuối), nhưng pipeline WB-3 chỉ đánh giá chi tiết T6 |
| Kiến trúc | ☑ **Option C** — Outbox + worker (chốt khuyến nghị DC-03: tin cậy hơn B, không vi phạm nguyên tắc III, không thêm dependency) |
| Q-17 giữ chỗ | ☑ **(b) Không giữ chỗ** — không đổi hợp đồng đặt lịch cũ; chấp nhận rủi ro người ưu tiên cao có thể mất slot vào người đặt trực tiếp |
| Q-09 hình thức khám | ☑ Bệnh nhân **chọn khi chấp nhận**, `type` bắt buộc; lịch tạo ở *đã đặt (chờ xác nhận)* như đặt thường |
| Q-15 / Q-16 trùng giờ | ☑ Chấp nhận đề xuất **bị từ chối** nếu bệnh nhân đã có lịch trùng giờ (CR-01); luồng đặt trực tiếp cũ **giữ nguyên** |
| Ưu tiên nếu thiếu thời gian | T6 → T7 (xem / từ chối) → T8 (quản lý danh sách chờ) |
| Người phê duyệt · ngày | Nhóm [tên Tech Lead] · 2026-12-02 |
