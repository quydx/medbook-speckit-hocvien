# QA Assessment — T7b: Lazy-expiry tại các điểm chạm slot

> **Activity:** WB-3 · Activity 2 · **Bước 4 — QA Assessment**
> **Ngày:** 2026-12-09 · **Vai AI:** QA Lead (tổng hợp bằng chứng) · **Vai Human:** nhóm QA (quyết định chất lượng cuối cùng)
> **Input:** qa-context.md · test-execution-report.md · test-analysis-report.md · `bai-nop/day3/activity1-development/development-handoff.md`

## 0. Prompt đã dùng

> Bạn là một QA Lead chịu trách nhiệm đánh giá kết quả Quality Assurance của feature. Dựa trên QA Context, Test Execution Report, Test Analysis Report và Development Handoff, hãy tổng hợp kết quả kiểm thử và đánh giá chất lượng của feature. Đối với từng Business Rule hoặc Acceptance Criteria đã được kiểm thử, chỉ rõ: đã được xác minh hay chưa · bằng chứng kiểm thử liên quan · rủi ro hoặc hạn chế còn tồn tại. Cuối cùng, đưa ra một trong các khuyến nghị: **Ready for Next Stage** / **Ready with Known Risks** / **Not Ready**. Giải thích rõ căn cứ và các vấn đề cần xử lý tiếp theo.

## 1. QA Summary

| Hạng mục | Kết quả |
| --- | --- |
| Đối tượng | Coding task **T7b** (US-08 · AC-04, AC-06 · BR-05, BR-07), bàn giao "PASS – Ready for QA" ngày 2026-12-08 |
| Điều kiện tiếp nhận của Dev | ✅ Đạt: `npm test` 43/43, lint sạch (qa-context §1) |
| Kiểm thử đã thực hiện | 7 API + 9 Integration + 1 E2E (TTL thật) + thử tải 730 vòng |
| Kết quả | **17/17 kịch bản pass**; hồi quy 43/43 |
| Phát hiện | **1 defect Medium** (DEF-01, vi phạm AC-04 hiếm khi tải cao) · **4 quan sát Low** (OBS-01 → 04) · **0 Critical, 0 High** |
| Sự cố hệ thống | 0 lỗi 5xx · 0 deadlock · 0 lần phá bất biến dữ liệu · 0 lộ `priority` · 0 thay đổi hợp đồng API |

## 2. Test Coverage Summary

| Loại kiểm thử | Phạm vi đã phủ | Số kịch bản | Kết quả |
| --- | --- | :---: | :---: |
| **API Testing** | Hợp đồng 4 endpoint (shape, 400/401/403/404), lọc ngày, `type`, phản hồi muộn | 7 | 7/7 |
| **Integration Testing** | Chuỗi nhiều bước, BR-03 sau khi hết hạn, audit và riêng tư, song song nhiều slot, đồng thời K1, hiệu năng K2, ranh giới màn staff | 9 | 9/9 |
| **End-to-End** (mức API, server thật) | Hành trình 2 vai trò, 9 bước, hết hạn **thật** 1 phút, không chỉnh DB | 1 | 1/1 |
| **Thử tải** | K1 ở 7 mức đồng thời (5 → 30), 730 vòng | — | DEF-01: 2/730 |
| Hồi quy (Dev) | 14 hợp đồng cũ + 19 feature + 10 T7b | 43 | 43/43 |

**Điểm chạm đã phủ:** `GET /doctors/:id/slots` ✅ · `GET /slots/available` ✅ · `POST /appointments` ✅ · `PUT /slots/:id` ✅. Mỗi điểm chạm đều được kiểm ở các trường hợp: quá hạn có ứng viên kế tiếp, quá hạn hết ứng viên, còn hạn, sai quyền.

## 3. Acceptance Criteria Verification

| BR / AC | Đã xác minh? | Bằng chứng | Rủi ro / hạn chế còn lại |
| --- | :---: | --- | --- |
| **AC-04** Timeout → đóng đề xuất, mục chờ về `dang_cho`, slot giữ cho người kế tiếp | ⚠️ **Xác minh có điều kiện** | Tuần tự và tải vừa: QA-API-07, QA-INT-01, QA-INT-04, E2E-01 bước 6, 8; TC-02, TC-04 của Dev | **DEF-01**: khi tải khoảng 12 request đồng thời, ~1% vòng người đặt thẳng lấy mất slot của người kế tiếp |
| **AC-06** Hết ứng viên → slot công khai và đặt được | ✅ Đã xác minh | QA-API-04, 05, QA-INT-01, 02, 03, E2E-01 bước 7 | — |
| **BR-05** Lazy-check, 30 phút, không cron | ✅ Đã xác minh | E2E-01: TTL cấu hình 1 phút, hết hạn theo đồng hồ thật; không có tiến trình nền (đọc code) | TTL 30 phút mặc định chưa chạy thật (N2), logic giống nhau. OBS-04: request lỗi 400 vẫn chạy lazy-check (không sai nghiệp vụ) |
| **BR-07a** Ẩn slot chỉ khi đề xuất còn hạn | ✅ | QA-API-03, 04, QA-INT-01, E2E-01 bước 4, 7 | OBS-02: `GET` đầu tiên chậm khi nhiều đề xuất quá hạn (100 → ~1,1 giây) |
| **BR-07b** Chặn đặt chỉ khi đề xuất còn hạn | ⚠️ Có điều kiện | QA-API-05, QA-INT-05, E2E-01 bước 4, 6, 7 | DEF-01 (khe đua); OBS-01 (thông điệp 409 với chính người được giữ) |
| **BR-07c** Chặn staff sửa chỉ khi đề xuất còn hạn | ✅ | E2E-01 bước 4; QA-INT-06; TC-05, TC-06 của Dev | OBS-03: màn staff không hiển thị trạng thái giữ |
| **BR-03** Người kế tiếp đúng thứ hạng, bỏ qua người trùng giờ, đúng bác sĩ | ✅ | QA-INT-01, 02, 03, E2E-01 bước 6 | Bị vượt qua trong DEF-01 |
| **BR-04** ≤ 1 đề xuất `dang_cho` mỗi slot | ✅ | QA-INT-06, 07, thử tải 730 vòng | — |
| **BR-08** Đúng 1 audit `offer_expired`, `actor = null`; chỉ staff xem | ✅ | QA-INT-04, 06, E2E-01 bước 6–7 | — |
| **AC-05 / US-15** (hồi quy) | ✅ | E2E-01 bước 4; TC-06 | — |
| **AC-07** (không side-effect khi sai quyền) | ✅ | QA-API-01, 02 | — |
| **AC-08** (không lộ ưu tiên) | ✅ | QA-INT-04, E2E-01 bước 8 | — |
| **HT-BR-05** (không cấp phát đôi) | ✅ | QA-INT-07, thử tải 730 vòng: 0 vi phạm | — |
| Constitution I (hợp đồng cũ) | ✅ | QA-API-01, 03, 06; 43/43 hồi quy | — |

**Tổng hợp:** 12/14 mục **đã xác minh đầy đủ**; 2/14 (AC-04, BR-07b) **xác minh có điều kiện** do cùng một defect DEF-01.

## 4. Remaining Risks

| # | Rủi ro | Mức | Khả năng | Hệ quả | Giảm thiểu hiện có |
| --- | --- | :---: | :---: | --- | --- |
| RR-1 | **DEF-01**: người đặt thẳng lấy mất slot của ứng viên kế tiếp | Medium | Hiếm (~0,3% vòng thử tải, chỉ khi tải cao) | Một bệnh nhân hàng chờ (có thể khẩn cấp) mất lượt | Dữ liệu luôn toàn vẹn; người mất lượt vẫn ở hàng chờ; có audit để truy vết |
| RR-2 | OBS-02: `GET` danh sách đầu tiên chậm khi nhiều đề xuất quá hạn dồn lại | Low | Thấp ở quy mô hiện tại | Một người dùng chờ ~1 giây (100 đề xuất) | Chỉ request đầu tiên chịu |
| RR-3 | OBS-01: thông điệp 409 gây hiểu nhầm cho người được giữ | Low | Trung bình (khi người được giữ đặt thẳng) | Có thể bỏ lỡ đề xuất của mình | Thẻ đề xuất vẫn hiện trong "Danh sách chờ của tôi" |
| RR-4 | OBS-03: staff không thấy trạng thái giữ | Low | Thường xuyên | Thắc mắc khi `PUT` bị 409 | Thông báo 409 có nói rõ lý do |
| RR-5 | Chưa test UI, nhiều instance, lỗi DB thật, TTL 30 phút thật, khe đua ở luồng hủy / từ chối / rút (N1–N7) | Low → Medium | — | Rủi ro chưa lường | Ghi trong test-execution-report §6 |
| RR-6 | Môi trường QA (Windows, Node 26) khác constitution (Node 20) | Low | — | Khác biệt hành vi pool / timer | OI-5 |

## 5. Recommendations

| Ưu tiên | Hành động | Ai | Khi nào |
| :---: | --- | --- | --- |
| 1 | Sửa **DEF-01** theo phương án (a): gộp đóng đề xuất và mời người kế tiếp vào một giao dịch, rà lại thứ tự khóa. Kèm regression ở test-analysis §5 (stress ≥ 1 000 vòng mỗi mức, **0** lần mất lượt) | Dev + Architect | Sprint kế tiếp, **trước khi đưa feature vào giờ cao điểm** |
| 2 | Xác nhận giả thuyết pool của DEF-01 (OI-1) | Dev | Cùng lúc với 1 |
| 3 | PO quyết thông điệp 409 cho người được giữ (OBS-01) và ngưỡng hiệu năng `GET` (OQ-QA-01) | PO | Trước sprint kế tiếp |
| 4 | Theo dõi audit `offer_expired` sau release: đối chiếu số slot mà "người kế tiếp không được mời dù còn hàng chờ" để đo DEF-01 trong thực tế | Vận hành | Ngay sau release |
| 5 | Mở rộng stress cho luồng hủy lịch, từ chối, rút khỏi hàng chờ (N7) | QA | Sprint kế tiếp |
| 6 | Đưa `tests/qa/` vào CI (chạy riêng, không chặn `npm test`) | QA + DevOps | Khi có CI |

## 6. QA Assessment — khuyến nghị của AI

**🟡 Ready with Known Risks**

**Căn cứ:**
1. **Chức năng cốt lõi đã đúng.** 17/17 kịch bản pass, gồm cả E2E hết hạn **thật**. Khoảng trống "slot bị giữ vô thời hạn" mà T7b sinh ra để sửa đã được xử lý: AC-06 đầy đủ, AC-04 đúng ở mọi luồng tuần tự và tải vừa.
2. **Không có Critical hay High**, không hồi quy (43/43), không đổi hợp đồng API, không lỗi 5xx, deadlock hay cấp phát đôi.
3. **Có một defect Medium (DEF-01)** làm AC-04 chỉ "xác minh có điều kiện". Vì vậy **không** khuyến nghị "Ready for Next Stage". Tuy nhiên DEF-01 hiếm, không hỏng dữ liệu, đã có nguyên nhân và hướng sửa rõ. So với trước T7b (slot bị giữ vĩnh viễn), hệ thống tốt hơn hẳn. Vì vậy cũng **không** "Not Ready".

**Điều kiện kèm theo:** RR-1 được ghi nhận chính thức trong release note; hành động 1–4 ở mục 5 có người phụ trách.

## 7. Human Decision

| Việc của nhóm (WB-3) | Kết quả |
| --- | --- |
| Review QA Assessment | ✅ Nhóm đối chiếu từng dòng ở mục 3 với test-execution-report; đúng |
| Đánh giá rủi ro còn lại | RR-1 chấp nhận được cho giai đoạn tiếp theo vì: hiếm, không hỏng dữ liệu, có audit để phát hiện. **Không** chấp nhận nếu bệnh viện vận hành giờ cao điểm trước khi sửa DEF-01 (khuyến nghị 1) |
| Xác nhận mức đáp ứng AC | AC-06, AC-05, AC-07, AC-08: **đạt** · AC-04: **đạt có điều kiện** (DEF-01) |
| **Quyết định cuối cùng** | ☐ Ready for Next Stage · ☑ **Ready with Known Risks** · ☐ Not Ready |
| Đồng ý với AI? | **Đồng ý.** Nhóm bổ sung điều kiện: DEF-01 phải được sửa và vượt qua regression stress **trước khi bật tính năng hàng chờ cho giờ cao điểm** |
| Người quyết định · ngày | Nhóm QA (QA Lead) · 2026-12-09 |

## 8. QA Package

| File | Nội dung |
| --- | --- |
| [qa-context.md](qa-context.md) | Bước 1: phạm vi, rủi ro, chiến lược, chọn loại kiểm thử |
| [test-execution-report.md](test-execution-report.md) | Bước 2: 17 kịch bản, kết quả, thử tải, defect, AC đã xác minh, phần chưa test |
| [test-analysis-report.md](test-analysis-report.md) | Bước 3: DEF-01 + 4 quan sát, mức độ, nguyên nhân, regression |
| qa-assessment.md | Bước 4: file này |
| [presentation.md](presentation.md) | Deliverables: dàn ý trình bày 5 phút |
| Test source | `tests/qa/t7b-api-integration.test.js`, `tests/qa/e2e-real-ttl.test.js`, `tests/qa/k1-race-stress.js` |
