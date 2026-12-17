# Test Analysis Report — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 2 · **Bước 3 — AI-Assisted Test Analysis**
> **Ngày:** 2026-12-09 · **Vai AI:** QA Lead · **Vai Human:** nhóm QA (xác nhận defect, mức độ, hướng xử lý)
> **Input:**
> - QA Artifacts: test-execution-report.md
> - Business Context: spec §2 (BR-03, 04, 05, 07, 08), AC-04/06, Log Q2/Q19/Q21/Q41
> - Development Package: development-handoff.md (K1–K6), review-report.md (CR-03, CR-04)
> - Source code: `src/services/waitlistService.js`, `src/services/appointmentService.js`, `src/routes/*.js`, `src/db/pool.js`

## 0. Prompt đã dùng

> Bạn là một QA Lead chịu trách nhiệm phân tích kết quả kiểm thử của feature. Dựa trên Test Execution Report, Business Context và Development Package, hãy phân tích kết quả kiểm thử. Nếu phát hiện defects, hãy: phân loại mức độ ảnh hưởng (Critical, High, Medium hoặc Low) · xác định BR hoặc AC bị ảnh hưởng · đề xuất nguyên nhân có thể xảy ra · đề xuất hướng xử lý và Regression Tests cần thực hiện sau khi sửa. Nếu không phát hiện defects, tóm tắt các bằng chứng cho thấy feature đáp ứng phạm vi kiểm thử. **Không đưa ra kết luận Release Readiness ở bước này.**

## 1. Test Execution Summary

| Hạng mục | Kết quả |
| --- | --- |
| Hồi quy của Dev (`npm test`) | 43/43 pass (trước và sau QA) · lint sạch |
| API Testing | 7/7 pass |
| Integration Testing | 9/9 pass (2 lần chạy) |
| E2E mức API, TTL thật | 1/1 pass (65,3 giây, không chỉnh DB) |
| Thử tải K1 | **2/730 vòng** hành vi sai (DEF-01); 0 lần phá bất biến dữ liệu; 0 lỗi 5xx |
| Hiệu năng K2 | 25 đề xuất quá hạn: ~0,3 giây · 100 đề xuất: ~1,1 giây ở `GET` đầu tiên |
| Phân loại phát hiện | **1 defect** (DEF-01) · **4 hành vi bất thường / quan sát** (OBS-01 → OBS-04) |

**Bằng chứng feature đáp ứng phạm vi** (ở luồng tuần tự và tải vừa):
- AC-04 và AC-06 đúng ở **cả** hai cách: giả lập quá hạn (16 kịch bản) và hết hạn **thật** (E2E-01).
- Hợp đồng 4 endpoint không đổi: shape, 401/403/404/400 (QA-API-01 → 06).
- Không có side-effect khi request bị từ chối quyền (QA-API-01, 02).
- BR-03 đúng sau khi hết hạn: chọn người kế tiếp, bỏ qua người trùng giờ, đúng bác sĩ (QA-INT-01 → 03).
- BR-04, BR-08 đúng dưới song song nhiều slot (QA-INT-06): mỗi đề xuất đóng đúng 1 lần, không deadlock.
- Điểm chạm theo slot chỉ đóng đề xuất **của slot đó** (E2E-01 bước 6).

## 2. Defects Identified

### DEF-01 — Đặt trực tiếp có thể lấy mất slot của ứng viên kế tiếp khi đề xuất vừa hết hạn

| Mục | Nội dung |
| --- | --- |
| Tóm tắt | X (Nhi) có đề xuất quá hạn trên slot S, Y (Nam) đang chờ kế tiếp. Nhiều request đồng thời chạm S. Có lúc một `POST /api/appointments` của người ngoài hàng chờ **thành công (201)**; Y không được mời |
| Tái hiện | `node tests/qa/k1-race-stress.js 12 150`: 1/150 (và 1/40 ở lần chạy khác). Mức 5, 10, 14, 20, 30 request: 0 lần |
| Tần suất | 2/730 vòng (~0,3%); khoảng 1% ở mức 12 request đồng thời |
| Kết quả thực tế | Slot S có 1 lịch của người đặt thẳng; đề xuất của X `het_han`; Y vẫn `dang_cho` nhưng **không** có đề xuất |
| Kết quả mong đợi | AC-04: "slot S … quay lại được giữ cho ứng viên kế tiếp", nên lượt đặt thẳng phải nhận 409 (Q-2 ở development-context) |
| Dữ liệu | **Toàn vẹn**: không cấp phát đôi, tổng (đề xuất `dang_cho` + lịch hoạt động) ≤ 1 trong cả 730 vòng |
| Liên hệ Dev Package | Chính là rủi ro **K1 / CR-03** mà Dev đã ghi TECH DEBT. Dev đo 0/40 vòng; QA **tái hiện được** khi vượt kích thước pool |

### Hành vi bất thường / quan sát (không phải defect theo spec)

| ID | Mô tả | Đánh giá sơ bộ |
| --- | --- | --- |
| OBS-01 | Chính ứng viên kế tiếp (Nam) đặt thẳng slot đang giữ cho mình thì nhận 409 **"Khung giờ đã được đặt"** (QA-INT-05) | **Đúng spec**: spec §5 ghi rõ "dùng lại đúng thông báo 'Khung giờ đã được đặt'" cho slot đang giữ (BR-07b). Thông báo gây hiểu nhầm với chính người được giữ → khoảng trống của spec, không phải lỗi code |
| OBS-02 | `GET` danh sách đầu tiên chậm tuyến tính: ~11–12 ms mỗi đề xuất quá hạn (100 đề xuất: ~1,1 giây; bình thường ~5 ms) | Chưa có SLA (Log Q41, OQ-QA-01) → không đánh giá đạt / không đạt; chỉ ước lượng tác động (mục 3) |
| OBS-03 | Màn staff `GET /slots` hiện slot đang giữ là `available`, không có dấu hiệu giữ; màn staff không đóng đề xuất quá hạn | Hạn chế đã biết (Q-3, K3), ngoài phạm vi T7b |
| OBS-04 | **Request bị từ chối 400 vẫn chạy lazy-check.** Đã kiểm chứng ở Bước 3: `PUT /slots/2 { status: "xyz" }` → 400, nhưng đề xuất quá hạn của Nhi đã bị đóng và slot chuyển cho Nam (N6 trong test-execution-report) | Đúng với BR-05, vì đề xuất đã thật sự quá hạn nên đóng lúc nào cũng đúng. Side-effect trên request lỗi là thiết kế "lazy-check chạy trước service" (coding-log §5). Mức tác động thấp |

## 3. Impact Assessment

| ID | AI đề xuất mức | BR / AC bị ảnh hưởng | Tác động nghiệp vụ |
| --- | :---: | --- | --- |
| **DEF-01** | **High** | **AC-04** (Then: slot giữ cho ứng viên kế tiếp) · BR-07b · gián tiếp BR-03 (thứ tự ưu tiên y tế bị bỏ qua) | Một bệnh nhân hàng chờ, có thể là mức **khẩn cấp**, mất lượt vào tay người đặt thẳng. Đây đúng là vấn đề "điều phối không công bằng" mà feature sinh ra để xử lý. Slot **vẫn được lấp** (mục tiêu sử dụng slot không bị ảnh hưởng). Bệnh nhân bị mất lượt vẫn ở `dang_cho` và sẽ được mời ở slot sau |
| OBS-01 | Low | BR-07b (thông điệp) | Người được giữ slot có thể tưởng mình mất slot và bỏ qua thẻ đề xuất → đề xuất hết hạn oan. Tác động phụ thuộc UI: thẻ đề xuất có hiển thị trong "Danh sách chờ của tôi" |
| OBS-02 | Low | NFR-4 (không hồi quy hiệu năng đọc danh sách) | Thực tế số đề xuất quá hạn đồng thời ≤ số slot đang được giữ; với quy mô demo (12 slot) thì < 0,2 giây. Chỉ request đầu tiên chịu, các request sau ~3 ms. Kéo dài khi quy mô lớn: 1 000 đề xuất ≈ 11 giây (ngoại suy tuyến tính, **chưa đo**) |
| OBS-03 | Low | US-15 (trải nghiệm staff) | Staff thấy slot "available" nhưng không sửa được (409) mà không rõ lý do. Thông báo 409 có nêu "đang được giữ cho một đề xuất danh sách chờ" nên vẫn hiểu được |
| OBS-04 | Low | BR-05 | Không sai nghiệp vụ. Chỉ là request lỗi vẫn ghi DB; có audit đầy đủ |

## 4. Possible Root Causes

### DEF-01

**Nguyên nhân trực tiếp: hai giao dịch nối tiếp.** Trong `waitlistService.expireIfNeeded`:
- giao dịch 1 đổi đề xuất sang `het_han` và ghi outbox, rồi **commit**;
- sau đó `processSlotFreedEvents` mới mở giao dịch 2: khóa slot, rồi mời người kế tiếp (`waitlistService.js:186-219`, `:385-417`).

Giữa hai giao dịch, slot ở trạng thái `available` và **không có đề xuất `dang_cho` nào**. `bookAppointment` chỉ chặn khi có đề xuất `dang_cho` (`appointmentService.js:22-23`), nên lượt đặt chen vào đúng khoảng này sẽ thành công.

**Vì sao chỉ lộ ra ở khoảng 12 request (giả thuyết, cần Dev xác nhận).** `pg.Pool` mặc định có **10** kết nối (QA đã đo `options.max = 10`). Diễn biến dự kiến:
1. Ở 12 request, request "thắng" quyền đóng đề xuất commit giao dịch 1, trả kết nối, rồi gọi `getClient()` để mở giao dịch 2. Lúc này nó phải **xếp hàng chờ pool**.
2. Trong lúc đó, các request đặt lịch đang chờ khóa entry được giải phóng: thấy `het_han`, bỏ qua, chuyển sang `bookAppointment` bằng kết nối **đang có sẵn**, và có thể khóa slot trước giao dịch 2.
3. Ở 5–10 request, pool không cạn nên giao dịch 2 gần như luôn thắng.
4. Ở 20–30 request, các request đặt lịch phải chờ pool **trước** khi tới được bước chạm, nên thứ tự lại có lợi cho giao dịch 2.

**Nguồn gốc thiết kế.** Mẫu "commit rồi mới mời" là của kiến trúc Option C và dùng chung cho hủy lịch, từ chối, rút khỏi hàng chờ. Vì vậy cùng khe này có thể tồn tại ở các luồng đó (N7, chưa test, ngoài phạm vi). T7b **không tạo** khe mới nhưng **thêm một đường đi** vào khe: lazy-check chạy ngay trước lượt đặt thẳng.

### OBS-01
Spec §5 chủ động dùng chung thông báo 409 cho "đã đặt" và "đang giữ" để không đổi hợp đồng cũ (Constitution I). Không có nhánh riêng cho "người gọi chính là người đang được giữ".

### OBS-02
`expireOfferIds` gọi tuần tự `expireIfNeeded` cho từng đề xuất. Mỗi lần gồm 1 giao dịch đóng, rồi `processSlotFreedEvents` (1 giao dịch mỗi event, cộng 1 vòng rỗng cuối), tức 3–4 lượt khứ hồi giao dịch. Quét toàn cục, không lọc theo bác sĩ hay ngày (CR-04).

### OBS-04
Lazy-check được đặt ở route, **trước** lời gọi service chính (coding-log §5 #2, để giữ thứ tự khóa entry → offer). Vì vậy nó chạy trước bước validate của `slotService` / `appointmentService`.

## 5. Regression Testing Recommendations

| Khi sửa | Regression bắt buộc |
| --- | --- |
| **DEF-01** (mọi phương án) | (1) `k1-race-stress.js` ở mức 10, 12, 14, 20, mỗi mức **≥ 1 000 vòng**, yêu cầu **0** lần người đặt thẳng thắng khi còn ứng viên. (2) Thêm biến thể stress cho luồng **hủy lịch**, **từ chối**, **rút khỏi hàng chờ** (N7), vì cùng mẫu commit-rồi-mời. (3) QA-INT-06 (song song nhiều slot, không deadlock) và **một test deadlock mới** nếu thứ tự khóa thay đổi. (4) Toàn bộ `npm test` (43) + `tests/qa` (16) + E2E-01 |
| OBS-01 (nếu PO chọn đổi thông điệp) | QA-API-06, QA-INT-05 cập nhật thông điệp mới; `tests/api.test.js` "patient cannot book an already booked slot" phải giữ nguyên thông điệp cũ cho slot đã đặt thật (Constitution I) |
| OBS-02 (nếu giới hạn hoặc lọc quét) | QA-INT-08 với n = 25, 100, 500; QA-INT-01 (chuỗi nhiều bước vẫn đúng khi quét bị giới hạn); TC-01, TC-02 của Dev |
| Mọi thay đổi ở 4 route | QA-API-01 → 07 (hợp đồng, quyền, không side-effect khi 401/403) |

**Hướng xử lý đề xuất cho DEF-01** (để Dev và Architect chọn):
- **(a)** Gộp "đóng đề xuất + mời người kế tiếp" vào **một** giao dịch, khóa slot trước. Phải đổi thứ tự khóa của luồng hết hạn sang **slot → entry → offer** và rà lại xung đột với `acceptOffer` (entry → offer → slot) theo Constitution V.
- **(b)** Giữ hai giao dịch, nhưng ở giao dịch 1 **khóa luôn dòng slot** (`for update`) trước khi commit. Giao dịch 2 do chính request đó mở ngay sau, nhưng vẫn có thể bị chen; không triệt để.
- **(c)** Coi "slot có event outbox chưa xử lý" là đang giữ (BR-07b mở rộng). Đây là **luật mới**, cần PO duyệt (Constitution VI).

AI nghiêng về **(a)**. Đây chỉ là gợi ý; Human quyết định ở mục 7.

## 6. Open Issues

| # | Vấn đề | Cần ai |
| --- | --- | --- |
| OI-1 | Xác nhận giả thuyết pool cho DEF-01 (ví dụ chạy stress với `max: 20` để xem điểm xuất hiện có dịch chuyển không) | Dev |
| OI-2 | Ngưỡng hiệu năng cho `GET` danh sách (OQ-QA-01) | PO / Medical Staff |
| OI-3 | Thông điệp 409 cho chính người được giữ slot (OBS-01) | PO |
| OI-4 | Cùng khe đua ở hủy lịch, từ chối, rút khỏi hàng chờ (N7) | Architect: phạm vi ngoài T7b |
| OI-5 | Chạy lại toàn bộ QA trên môi trường gần production hơn (Linux, Node 20 LTS theo constitution) | DevOps |

## 7. Human Decision

| Việc của nhóm (WB-3) | Quyết định |
| --- | --- |
| Review kết quả phân tích | ✅ Đồng ý với phân tích nguyên nhân DEF-01. Đã xem lại code `expireIfNeeded` và `bookAppointment` |
| Xác nhận defects | ☑ **DEF-01 là defect thật** (vi phạm AC-04). ☐ OBS-01 → không phải defect, chuyển **PO** (OI-3). ☐ OBS-02, OBS-03, OBS-04 → không phải defect, ghi nhận |
| Xác nhận mức độ ảnh hưởng | **DEF-01: hạ từ High (AI) xuống Medium.** Lý do: (1) chỉ xảy ra khi tải vượt pool, khoảng 0,3% các vòng thử tải; (2) không hỏng dữ liệu, không cấp phát đôi; (3) slot vẫn được lấp; người mất lượt vẫn ở hàng chờ cho slot sau; (4) khe đã có sẵn trong kiến trúc Option C mà nhóm Dev và Architect đã chấp nhận. Đồng ý OBS-01 → 04: Low |
| Xác nhận nguyên nhân / hướng xử lý | Nguyên nhân: **xác nhận** phần "hai giao dịch nối tiếp". Phần "pool 10" là **giả thuyết**, chuyển Dev (OI-1). Hướng xử lý: chọn **(a)** nhưng **không sửa trong đợt này**, vì cần thiết kế lại thứ tự khóa; đưa vào backlog kèm regression ở mục 5 |
| Feature có đủ điều kiện chuyển sang bước đánh giá cuối không? | ✅ **Có.** Không có defect Critical hay High sau khi Human đánh giá; DEF-01 (Medium) có bằng chứng, nguyên nhân và hướng xử lý rõ |
| Người quyết định · ngày | Nhóm QA (QA Lead) · 2026-12-09 |
