# Coding Log — Activity 1, Bước 2 (AI-Assisted Coding)

> Nhật ký thật của phiên code (không viết lại cho đẹp): các lỗi tự phát hiện trong lúc viết/soát lại code, cách sửa, và vì sao. Không có người review giữa chừng trong phiên này — mọi phát hiện dưới đây do tự đọc lại code đã viết trước khi coi là xong, theo đúng tinh thần Bước 4 "AI-Assisted Code Review" nhưng xảy ra sớm hơn, ngay trong lúc viết.

## Lỗi tự phát hiện #1 — Vi phạm ranh giới domain đã quyết ở Architecture Decision

**Khi viết T9/T10** (`appointmentService.js`, `slotService.js`), bản đầu tiên cho 2 service này `require("../services/waitlistService")` và tự gọi `waitlistService.processSlotFreedEvents()` ngay sau khi `commit` giao dịch của chính mình.

**Phát hiện khi đọc lại** `bai-nop/day2/act2/04-architecture-blueprint.md` §2 Interaction View, bước 4: *"Route handler (mới) | Sau khi build response xong (vẫn trong request này), gọi `waitlistService.processSlotFreedEvents()`"* — rõ ràng là **route** gọi, không phải service. Đây không phải chi tiết vụn vặt: Structural View cùng tài liệu ghi rõ lý do Option C thắng Option A ("direct synchronous service calls") một phần vì giữ `appointmentService`/`slotService` **không phụ thuộc runtime vào domain waitlist** — nếu service tự gọi sang `waitlistService`, hai service gốc lại coupling trực tiếp với tính năng mới, mất đúng lợi ích đã chọn Option C.

**Sửa:** gỡ `require("../services/waitlistService")` khỏi cả `appointmentService.js` và `slotService.js` — hai file này giờ chỉ `require("../repositories/waitlistRepository")` để ghi 1 dòng outbox (`insertSlotEvent`) trong cùng giao dịch, domain-agnostic đúng như Option C mô tả. Lệnh gọi `processSlotFreedEvents()` chuyển sang `routes/appointments.routes.js` (sau `appointmentService.cancelAppointment` thành công) và `routes/doctors.routes.js` (sau `slotService.updateSlot` thành công).

## Lỗi tự phát hiện #2 — Khóa dòng không đúng thứ tự trước khi đọc, vi phạm Constraint C-2

**Khi viết T7** (`processSlotFreedEvents`), bản đầu tiên đọc thông tin slot bằng `slotRepository.findCoreById(client, event.slotId)` — một `SELECT` thường, không khóa dòng — rồi mới quyết định có tạo offer hay không.

**Phát hiện khi đọc lại** Constraint C-2 (`04-architecture-blueprint.md` §3): *"khóa dòng slot trước khi đọc `waitlist_entries`"* — mục đích là để 2 event của cùng 1 slot (ví dụ hủy lịch rồi ngay sau đó Staff lại thao tác) không bao giờ xử lý chồng nhau. Đọc không khóa trước khi quyết định để lại khe hở race condition giống hệt HT-GAP-10 mà chính tính năng này đang vá ở nơi khác.

**Sửa:** gọi `slotRepository.findForUpdate(client, event.slotId)` (khóa dòng, trả `{id, status}`) **trước**, kiểm tra `status === 'available'`, rồi mới gọi `findCoreById` (lúc này an toàn vì khóa đã giữ trong cùng giao dịch) để lấy đủ thông tin (chuyên khoa, bác sĩ, ngày giờ) cần cho bước xếp hạng BR-03.

## Lỗi tự phát hiện #3 — Thứ tự khóa dòng không nhất quán giữa các hàm, nguy cơ deadlock

**Khi soát lại toàn bộ `waitlistService.js` sau khi viết xong T6–T8** (trước khi viết test, chủ động tự rà lại vì biết sẽ không chạy được để test bắt lỗi này): `removeEntry` khóa `waitlist_entries` trước rồi mới đọc/sửa `waitlist_offers` liên quan; nhưng `acceptOffer`/`rejectOffer`/`expireIfNeeded` lại khóa `waitlist_offers` trước (`findOfferForUpdate`) rồi mới khóa `waitlist_entries` (`findEntryForUpdate`) sau.

Đây là mẫu deadlock PostgreSQL kinh điển: giao dịch A (ví dụ `acceptOffer`) giữ khóa offer, đang chờ khóa entry; giao dịch B (`removeEntry`) giữ khóa entry, đang chờ khóa offer — nếu 2 request này chạm đúng 1 cặp entry/offer cùng lúc (ví dụ Patient bấm "Chấp nhận" và "Rút khỏi danh sách" gần như đồng thời ở 2 tab), cả hai có thể bị Postgres phát hiện deadlock và một trong hai bị abort với lỗi.

**Sửa:** thêm hàm đọc không khóa `waitlistRepository.peekOffer(client, id)` chỉ để biết `waitlist_entry_id` của offer **trước khi** quyết định thứ tự khóa; viết lại `expireIfNeeded`, `acceptOffer`, `rejectOffer` theo đúng thứ tự cố định toàn hệ thống: `peekOffer` (không khóa) → khóa `waitlist_entries` → khóa `waitlist_offers` (đọc lại bằng `findOfferForUpdate`, lúc này có khóa thật) → tiếp tục xử lý. Khớp thứ tự với `removeEntry`, loại bỏ hoàn toàn lớp deadlock này. Cũng thêm `for update` vào `findActiveOfferByEntry` (dùng trong `removeEntry`) — bản đầu đọc không khóa, để hở khả năng update "huy" đè lên một offer đang được `acceptOffer` xử lý đồng thời ở giao dịch khác (update ghi đè, không phải đọc sai — vẫn là một race condition thật).

## Quyết định tự đưa ra khi gặp Open Question chưa có team thật trả lời

**OQ-ARCH-01** (`04-architecture-blueprint.md`, Human checkpoint còn để trống ô này): phiên làm việc này không có người thật đóng vai Product Owner/Tech Lead để duyệt lại trước khi code `acceptOffer` như tài liệu yêu cầu. Quyết định đã đưa ra (hủy hộ các offer `dang_cho` khác của cùng entry khi 1 offer được accept) và lý do đưa ra được ghi đầy đủ ở `spec/waitlist-feature.md` mục 8 — **đánh dấu rõ là quyết định của AI, cần Human xác nhận lại**, không trình bày như một quyết định đã chốt chính thức.

## Không phát hiện thêm vấn đề nào khác qua rà soát thủ công

Đã đọc lại toàn bộ `waitlistRepository.js`, `waitlistService.js`, `waitlist.routes.js`, và các đoạn sửa trong `appointmentService.js`/`slotService.js`/`slotRepository.js`/`appointmentRepository.js` thêm một lượt sau khi sửa 3 lỗi trên, đối chiếu từng dòng với BR-01→BR-08 và AC-01→AC-08. Tại thời điểm viết, điều này không thay thế được cho việc chạy `npm test` thật — nhưng sau đó `npm test` đã được chạy thật và xác nhận 33/33 pass, `npm run lint` sạch (xem `5-quality-gate.md`), nghĩa là rà soát bằng mắt ở trên không bỏ lọt lỗi runtime/cú pháp nào.
