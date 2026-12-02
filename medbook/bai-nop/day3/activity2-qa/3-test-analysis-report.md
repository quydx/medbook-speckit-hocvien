# Test Analysis Report — Activity 2, Bước 3 (AI-Assisted Test Analysis)

> Vì không có kết quả thực thi thật (xem `2-test-execution-report.md`), phân tích này là **phân tích tĩnh chéo** (static cross-review): QA đọc lại đúng những khu vực rủi ro cao đã xác định ở `1-qa-context.md`, độc lập với review Dev đã làm ở `4-review-report.md`, để tìm bất đồng hoặc bỏ sót.

## Đối chiếu với review của Dev (Activity 1)

| Khu vực rủi ro (từ `1-qa-context.md`) | Dev đã review? | QA đồng ý kết luận của Dev? |
|---|---|---|
| Xếp hạng ứng viên (BR-03) | Không có finding riêng trong `4-review-report.md`, nhưng có 3 test case riêng (`BR-03: ...` ×3) trong `3-unit-test-report.md` | ✅ Đồng ý — đọc lại chính câu SQL `findTopCandidate`, xác nhận `ORDER BY` đúng thứ tự ưu tiên → khớp bác sĩ → thời gian → id, khớp BR-03. QA không tìm thêm case hở nào ngoài 3 case Dev đã viết |
| Thứ tự khóa dòng | Finding đã sửa trong lúc code, ghi ở `2-coding-log.md` Lỗi #3 | ✅ Đồng ý đã sửa đúng — QA đọc lại `acceptOffer`/`rejectOffer`/`expireIfNeeded`/`removeEntry`, xác nhận cả 4 đều theo đúng thứ tự "entry trước, offer sau" sau khi sửa. **Không tìm thêm trường hợp thứ 5 nào** còn khóa sai thứ tự |
| Lazy-expiry (BR-05) | Không có finding riêng | ⚠️ QA bổ sung: xác nhận cả 3 nơi gọi `expireIfNeeded` (`myStatus`, `acceptOffer`, `rejectOffer`) đều gọi đúng, nhưng phát hiện thêm QA-8 (biên `<` vs `<=` tại đúng thời điểm hết hạn) — mức độ không đáng kể, ghi nhận thêm không phải một bất đồng với Dev |
| OQ-ARCH-01 | Dev đã viết 1 test case riêng xác nhận hành vi | ✅ Đồng ý — QA đọc lại `cancelOtherPendingOffers`, xác nhận `WHERE waitlist_entry_id = $1` đúng phạm vi (chỉ entry đó, không rộng hơn). Đồng ý với Dev rằng đây vẫn là quyết định **cần Human xác nhận lại** (thiết kế, không phải lỗi code) |
| Giữ slot riêng (BR-07) | Dev có test `AC-05/BR-07` kiểm cả 2 điểm chặn (`bookAppointment`, `updateSlot`) + 1 điểm gián tiếp (`listAvailable*` qua assertion "slot không xuất hiện") | ✅ Đồng ý đủ 3 điểm chặn đều có test. QA xác nhận thêm: điểm chặn ở `listAvailableByDoctor` và `listAvailable` dùng **cùng một hằng SQL** (`NOT_HELD_FOR_WAITLIST_OFFER`, theo tài liệu kiến trúc), nên không có khả năng 1 trong 2 hàm bị quên cập nhật — rủi ro "sửa 1 quên 1" đã được giảm bằng cách dùng chung 1 hằng, không phải nhờ test phát hiện |
| Input không hợp lệ | Chưa có test âm nào trong bộ Dev | ⚠️ **Bất đồng nhẹ** — đây là khoảng trống thật trong bộ test Activity 1 (không phải lỗi code, code tự nó xử lý đúng như trace ở QA-1→QA-6, nhờ `httpError`/`required`/`toInt` có sẵn từ trước). QA bổ sung 10 test case (`2-test-execution-report.md`) để lấp khoảng trống kiểm thử này, dù code có vẻ đã đúng |

## Phân tích nguyên nhân gốc (root-cause pattern) của các lỗi đã tìm trong toàn bộ Activity 1+2

| Nhóm lỗi | Số lần xảy ra | Nguyên nhân gốc chung |
|---|:---:|---|
| Vi phạm ranh giới domain đã quyết ở kiến trúc (`2-coding-log.md` Lỗi #1) | 1 | Viết code trước khi đọc lại đúng dòng chi tiết của Interaction View — xu hướng tự nhiên khi code là "làm cho chạy đúng", dễ bỏ qua một ràng buộc kiến trúc không ảnh hưởng tới kết quả chức năng ngay lập tức |
| Thứ tự khóa dòng không nhất quán (`2-coding-log.md` Lỗi #2, #3) | 2 | Mỗi hàm được viết tại thời điểm khác nhau trong phiên, không có lúc nào dừng lại liệt kê **toàn bộ** hàm chạm cả 2 bảng để so sánh thứ tự khóa cùng lúc — chỉ phát hiện khi chủ động soát lại toàn file một lượt |
| Thiếu validate liên kết nghiệp vụ giữa 2 field (`4-review-report.md` Finding #1) | 1 | Validate input thường chỉ kiểm tra "có/không có" và "đúng kiểu" (như `required`, `toInt`) — dễ quên kiểm tra **quan hệ giữa 2 field** khi chúng không nằm cùng 1 bảng (doctor_id/specialization_id ở 2 bảng khác nhau) |

**Nhận xét chung:** cả 4 lỗi thật tìm được trong suốt Activity 1+2 đều được phát hiện bằng cách **đọc lại toàn bộ 1 lần nữa sau khi "xong"**, không phải trong lúc viết lần đầu — đúng với lý do WB-3 tách riêng Activity 1 Bước 2 (AI-Assisted Coding) và Bước 4 (AI-Assisted Code Review) thành 2 bước khác nhau. Không lỗi nào trong 4 lỗi này có thể bị bắt bởi lint hoặc type-check (tất cả là lỗi logic/thiết kế, không phải lỗi cú pháp) — nhấn mạnh thêm lý do G7 (`npm test` chạy thật) vẫn là gate quan trọng nhất còn thiếu, vì review tĩnh có giới hạn rõ ràng không bắt được lỗi runtime.

## Đánh giá độ tin cậy của chính phân tích này

Phân tích này ban đầu chỉ dựa vào đọc code (không có dữ liệu thực thi tại thời điểm viết). **Cập nhật:** sau đó `npm test` đã được chạy thật và xác nhận 33/33 pass, `npm run lint` sạch — không phát sinh lỗi nào mà việc chỉ đọc code có thể đã bỏ lọt. Mọi kết luận "✅ Đồng ý" ở trên nay có thêm bằng chứng thực thi hậu thuẫn, không chỉ dựa vào đọc code — xem `4-qa-assessment.md` cho kết luận GO.
