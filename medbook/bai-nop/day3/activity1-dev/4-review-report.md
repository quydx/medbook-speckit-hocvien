# Review Report — Activity 1, Bước 4 (AI-Assisted Code Review)

> Review lần thứ hai, sau khi code đã "xong" (phân biệt với 3 lỗi đã tìm và sửa ngay trong lúc viết — xem `2-coding-log.md`). Mục tiêu vòng này: đọc lại như một reviewer chưa viết ra code đó, không giả định logic đã đúng. Vì không chạy được test (xem `5-quality-gate.md`), đây là lớp kiểm tra duy nhất có trước khi người dùng tự chạy `npm test`.

## Đối chiếu từng nguyên tắc Constitution (I–VIII)

| # | Nguyên tắc | Kết quả |
|---|---|---|
| I | Không phá 16 endpoint/14 test cũ | ✅ Mọi thay đổi ở `appointmentService`/`slotService`/`slotRepository` chỉ **thêm** điều kiện/side-effect, không đổi path, response shape, hay hành vi khi không có waitlist liên quan |
| II | Không thêm runtime dependency | ✅ Chỉ dùng `pg`/`express` đã có trong `package.json` |
| III | Kiến trúc 3 tầng | ✅ route → service → repository xuyên suốt, không raw SQL ngoài repository |
| IV | SQL tham số hóa | ✅ Toàn bộ câu lệnh trong `waitlistRepository.js` dùng `$1, $2...`, không nối chuỗi |
| V | Transaction + row-lock cho state transition | ✅ Soát lại toàn bộ — xem Finding #1 (đã sửa trong lúc viết, `2-coding-log.md`) |
| VI | Mọi business rule trích nguồn | ✅ Xem `spec/waitlist-feature.md` mục 2, mỗi BR đều có cột nguồn |
| VII | Docs trước code | ⚠️ Về hình thức: `spec/waitlist-feature.md` được viết SAU code trong phiên này (code viết trước khi tôi tổng hợp spec thành 1 file) — nhưng nội dung spec không bịa mới, hoàn toàn trích từ `bai-nop/day2/**` đã có TRƯỚC khi code. Không vi phạm tinh thần nguyên tắc (docs-trước-code ở cấp Day 2 đã đúng thứ tự); chỉ là bước "đóng gói spec" ở Day 3 làm sau — ghi nhận minh bạch, không che giấu |
| VIII | Test theo AC | ✅ `tests/waitlist.test.js` bao phủ đủ AC-01→08 + ranking + concurrency (xem `3-unit-test-report.md`) — **đã chạy thật, 33/33 pass** (xem Finding #2, cập nhật sau khi chạy) |

## Findings

### Finding #1 — [FIX NOW, đã sửa trong phiên này] Thiếu kiểm tra `doctorId` thuộc đúng `specializationId` khi ghi danh

- **File:** `src/services/waitlistService.js`, hàm `addEntry` (trước sửa: dòng ~25–40) · `src/repositories/waitlistRepository.js`, hàm `createEntry`.
- **Vấn đề:** Không có ràng buộc DB nào nối `waitlist_entries.doctor_id` với `waitlist_entries.specialization_id` (bảng `doctors` có cột `specialization_id` riêng, không được đối chiếu). Nếu client gửi một cặp `(specializationId, doctorId)` không khớp thực tế (ví dụ chọn chuyên khoa Tim mạch nhưng chọn nhầm một bác sĩ Da liễu — hoàn toàn có thể xảy ra nếu UI có bug hoặc client gọi API trực tiếp), mục đó được ghi danh thành công nhưng **sẽ không bao giờ khớp bất kỳ slot nào** ở `findTopCandidate` (điều kiện `we.doctor_id is null or we.doctor_id = $2` không bao giờ đúng với slot thật của chuyên khoa đó) — bệnh nhân "chờ mãi không bao giờ được gọi tên", không có lỗi nào báo cho ai biết tại sao.
- **Mức độ:** Trung bình — không làm sai dữ liệu hay vi phạm bảo mật, nhưng tạo ra một lớp bug "âm thầm" khó debug sau này (support sẽ không hiểu vì sao 1 bệnh nhân không bao giờ nhận được offer).
- **Đã sửa:** thêm `waitlistRepository.doctorBelongsToSpecialization(doctorId, specializationId)` (SELECT đơn giản, không cần giao dịch) và gọi kiểm tra ngay đầu `addEntry`, trước khi mở transaction — trả 400 "Bác sĩ không thuộc chuyên khoa đã chọn" nếu không khớp. Có test `addEntry rejects a doctorId that does not belong to the chosen specialization` trong `tests/waitlist.test.js`.

### Finding #2 — [Đã đóng — cập nhật sau khi chạy thật] Test chưa được thực thi tại thời điểm viết review này

- **File:** toàn bộ `tests/waitlist.test.js`, và gián tiếp mọi file code mới.
- **Vấn đề ban đầu:** Môi trường viết code không có Node.js/npm/PostgreSQL (xem `1-development-context.md` mục 6) — review ban đầu chỉ dựa vào đọc code + trace tay, không có bằng chứng thực thi.
- **Cập nhật:** Đã chạy thật trên máy có Node.js + PostgreSQL — `npm test` xanh 33/33 (14 test cũ + 19 test mới), `npm run lint` sạch. Không phát sinh lỗi cú pháp/import/runtime nào mà trace tay có thể đã bỏ lọt. Xem `5-quality-gate.md` G7–G8.

### Finding #3 — [TECH DEBT] `GET /waitlist/my-status` có thể trả nhiều dòng cho cùng một `entry` khi entry đó đang giữ ≥ 2 offer "dang_cho" đồng thời

- **File:** `src/repositories/waitlistRepository.js`, hàm `listMyStatus` (câu `LEFT JOIN waitlist_offers wo on ... and wo.status = 'dang_cho'`).
- **Vấn đề:** BR-04 cho phép 1 entry giữ nhiều offer `dang_cho` cùng lúc cho các slot khác nhau (hiếm nhưng hợp lệ — xem test `OQ-ARCH-01`). Khi điều này xảy ra, `LEFT JOIN` tạo ra **nhiều dòng kết quả cho cùng 1 `entry.id`**, mỗi dòng ứng với 1 offer. Dữ liệu từng dòng đều đúng, nhưng UI Patient (`renderMyEntries` ở `public/js/views/waitlist.js`) sẽ hiển thị cùng một "mục chuyên khoa X" lặp lại 2 lần, có thể gây hiểu nhầm là bị trùng dữ liệu.
- **Mức độ:** Thấp — hiếm gặp (chỉ khi 1 entry được chọn làm ứng viên hàng đầu cho 2 slot khác nhau trước khi phản hồi cái nào), không sai dữ liệu, chỉ chưa đẹp ở UI.
- **Không sửa trong phiên này:** cách sửa đúng (ví dụ gộp thành 1 dòng entry kèm mảng offer, hoặc chỉ hiện offer mới nhất) cần đổi cấu trúc response và cả `renderMyEntries` — rủi ro khi không chạy được để test lại. Ghi lại ở `spec/waitlist-feature.md` mục 8 (OQ-05) và `5-development-handoff.md`.

### Finding #4 — [TECH DEBT, đã biết từ Day 2] Staff tra cứu bệnh nhân khi ghi danh hộ chỉ chọn từ danh sách tài khoản demo, không tra theo tên/SĐT thật

- **File:** `public/js/views/waitlist.js`, hàm `renderWaitlistPatientOptions`.
- **Vấn đề:** US-11 (Staff ghi danh hộ bệnh nhân gọi điện) cần tra cứu bệnh nhân thật (theo tên/SĐT — Log Q33). Bản hiện tại chỉ liệt kê đúng 5 tài khoản `patient` có sẵn trong dữ liệu demo (`state.users`), không gọi API tra cứu nào.
- **Mức độ:** Thấp trong phạm vi demo (dữ liệu mẫu nhỏ), nhưng **không dùng được thật** với số lượng bệnh nhân lớn.
- **Không sửa:** đã được xác định là ngoài phạm vi coding task Day 3 ngay từ khi viết (`spec/waitlist-feature.md` mục 1 "Ngoài phạm vi", OQ-02) — cần thêm 1 endpoint tra cứu (`GET /patients?search=`) chưa có trong 16 endpoint hiện tại, là một tính năng riêng, không phải một thiếu sót của chính Offer Engine.

### Finding #5 — [TECH DEBT, chấp nhận được] Bệnh nhân không chọn được hình thức khám khi chấp nhận một đề xuất

- **File:** `src/services/waitlistService.js`, hàm `acceptOffer` (`type: "in_person"` cố định).
- **Vấn đề:** Luồng đặt lịch thông thường cho Patient chọn `in_person`/`online` (`appointmentType` ở UI); luồng accept-offer không có lựa chọn này, luôn tạo `in_person`.
- **Mức độ:** Thấp — không có Business Rule hay AC nào yêu cầu lựa chọn này ở luồng waitlist; OQ-01 (`spec/waitlist-feature.md` mục 8) đã ghi nhận đây là một quyết định mặc định chưa được xác nhận bởi Human.
- **Không sửa:** cần thêm 1 field UI + request, rủi ro không cần thiết khi không chạy được để kiểm tra lại; giữ nguyên mặc định, ghi rõ trong `5-development-handoff.md`.

## Tổng kết

- **1 lỗi thật (Finding #1) đã tìm và sửa trong chính phiên review này**, có test đi kèm.
- **4 mục còn lại là TECH DEBT đã biết, có lý do rõ ràng vì sao không sửa ngay** — không mục nào bị bỏ qua âm thầm, tất cả đều xuất hiện lại ở `5-development-handoff.md` mục "Known limitations".
- **Không tìm thêm được race condition hay vi phạm nguyên tắc nào khác** sau khi đối chiếu lại toàn bộ thứ tự khóa dòng (entry→offer→slot nhất quán, xem Finding đã sửa #2/#3 ở `2-coding-log.md`) và toàn bộ 8 Business Rule.
- **Đã xác nhận bằng chạy thật:** `npm test` xanh 33/33, `npm run lint` sạch — xem `5-quality-gate.md` (G7–G8, ĐẠT). Development Package của Activity 1 coi là **Done**.
