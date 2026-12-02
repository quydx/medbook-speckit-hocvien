# Development Handoff — T6 · Bệnh nhân chấp nhận đề xuất

> **Bước WB-3:** Activity 1 · Bước 5 — Development Quality Gate
> **Ngày:** 2026-12-02 · **Vai AI:** Technical Lead
> **Input:** [task-plan.md](task-plan.md) · [development-context.md](development-context.md) · source code + [coding-log.md](coding-log.md) · test + [unit-test-report.md](unit-test-report.md) · [review-report.md](review-report.md)
> **Tài liệu QA cần đọc đầu tiên.**

## 1. Coding task đã thực hiện

**T6 — Bệnh nhân chấp nhận đề xuất (US-07)**, kiến trúc Option C (Outbox + worker). Các task nền T1–T5, T7–T9 được sinh cùng lượt để T6 chạy được từ đầu đến cuối.

## 2. Thành phần chính đã thay đổi

| Lớp | File |
| --- | --- |
| Route | `src/routes/waitlist.routes.js` (**mới**, 7 endpoint) · `server.js` (gắn route, bật worker) |
| Service | `offerService.js`, `waitlistService.js`, `offerEngine.js` (**mới**) · `appointmentService.js`, `slotService.js` (mở rộng) |
| Luật / cấu hình | `src/rules/waitlistRules.js`, `src/config.js` (**mới**) · `src/errors.js` (thêm `mapDatabaseError`) |
| Repository | `offerRepository.js`, `waitlistRepository.js`, `slotEventRepository.js` (**mới**) · `slotRepository.js`, `appointmentRepository.js` (mở rộng) |
| Worker | `src/workers/offerWorker.js` (**mới**) |
| CSDL | `migrate.js`: `waitlist_entries`, `slot_offers`, `slot_events` · `seed.js`: reset bảng mới |
| UI | `index.html`, `main.js`, `ui.js`, `state.js`, `views/patient.js`, `views/staff.js`, `styles.css` |
| Test | `tests/waitlist.test.js` (27), `tests/waitlistRules.test.js` (13) · `package.json`: chạy test tuần tự |
| Cấu hình repo | `.eslintrc.json`, `.gitignore` (repo Buổi 3 thiếu) |

## 3. Business Rules và Acceptance Criteria đã hiện thực (T6)

**BR:** BR-03(a) lúc chấp nhận, BR-09, BR-10 (a–d), BR-14(a), BR-15, BR-17 theo Q-17(b), HT-BR-07, SR-04.
**AC:** đủ **12/12** của US-07 (07.1 → 07.12). AC-07.12 được bổ sung sau review (CR-01); AC-07.2 dùng lại luồng xác nhận cũ.

## 4. Kết quả Unit Tests

**CHƯA CHẠY.** Đã viết 13 unit test thuần + 13 test hành vi cho T6 (trong tổng 29). Máy sinh code không có Node/PostgreSQL nên không có số pass/fail hay coverage. Chi tiết: unit-test-report.md.

## 5. Kết quả Code Review

Review xong: **0 Critical · 2 Major · 6 Minor**. Human đã quyết định: **Accept và đã sửa** CR-01, CR-04, CR-06, CR-07 · **TECH DEBT** CR-02, CR-08 · **Reject** CR-03, CR-05.

## 6. Đánh giá theo tiêu chí Quality Gate (AI)

| # | Tiêu chí | Đạt? | Bằng chứng |
| :---: | --- | :---: | --- |
| 1 | Coding task được thực hiện đúng phạm vi | ✅ Đạt | T6 khớp chiến lược trong development-context §10. Code dư ra (T1–T5, T7–T9) là task nền, đã ghi rõ trong task-plan và coding-log |
| 2 | BR và AC liên quan đã được hiện thực | ✅ Đạt | 12/12 AC của US-07; BR-03a, 09, 10, 14a, 17 |
| 3 | Unit Tests đã được thực thi và đạt yêu cầu | ❌ **Chưa đạt** | Test đã viết nhưng **chưa chạy lần nào** |
| 4 | Code Review đã hoàn thành | ✅ Đạt | 8/8 issue có Human Decision; 4 issue Accept đã sửa |
| 5 | Không còn Critical Issue chưa xử lý | ✅ Đạt | Review không phát hiện Critical. Lưu ý: chưa có bằng chứng chạy |
| 6 | Hạn chế, giả định, rủi ro đã được ghi nhận | ✅ Đạt | development-context §9, review-report §6, mục 8 bên dưới |

## 7. Kết luận của AI

**Đề xuất: ❌ FAIL — Not Ready for QA.**
Lý do chính: **tiêu chí 3 không có bằng chứng**. Theo nguyên tắc *không kết luận PASS khi chưa có bằng chứng*, không thể bàn giao code chưa từng chạy cho QA.

**Việc cần làm để chuyển sang PASS:**
1. Chạy `npm ci && npm run db:migrate && npm test && npm run lint` trên máy có Node ≥ 20.10 và PostgreSQL. Ghi kết quả vào unit-test-report §6.
2. Sửa test nào fail, tìm nguyên nhân gốc, **không xóa hay làm yếu test**.
3. ~~Human Decision cho CR-01 → CR-08 và sửa các issue Accept~~ — ✅ xong.
4. ~~Chốt giả định A1–A7~~ — ✅ xong.

**Chỉ còn bước 1–2.** Nhóm chấp nhận chuyển hai bước này sang đầu Activity 2 (mục 9).

## 8. Thông tin cho QA

**Cách chạy:**
```bash
docker compose up db -d
export DATABASE_URL="postgres://medbook:medbook@localhost:55432/medbook"
npm ci && npm run db:migrate && npm run db:seed && npm start     # http://localhost:4300
```

**Tạo nhanh tình huống "slot trống → có đề xuất":** đăng nhập `mai.staff@medbook.local` → *Danh sách chờ*: thêm Nguyễn Minh An, Tim mạch, **Khẩn cấp** → *Lịch làm việc*: thêm slot BS. Hùng **ngày mai** → đăng nhập `linh@medbook.local`, đặt rồi hủy slot đó → trong khoảng 5 giây, `an@medbook.local` thấy thẻ đề xuất có đếm ngược → *Chấp nhận*.
**Muốn thử hết hạn nhanh:** chạy server với `OFFER_TTL_MINUTES=1`.

**Vùng rủi ro cần test kỹ:**

| # | Vùng | Vì sao |
| :---: | --- | --- |
| 1 | Hai người tranh một slot (chấp nhận vs đặt trực tiếp; bấm hai lần) | Nguy cơ hai lịch trên một slot |
| 2 | Chấp nhận đúng lúc hết hạn | Ranh giới giữa worker và request |
| 3 | Luật 30 phút và múi giờ | Máy chủ chạy UTC (HT-GAP-23) |
| 4 | Một mục chờ có hai đề xuất | SR-04 |
| 5 | Khởi động lại server khi đang có đề xuất | Seed ghi đè dữ liệu mẫu (HT-GAP-01) — **không** sửa trong task này |

**Known Issues và TECH DEBT:** CR-02, CR-08 (TECH DEBT) · Q-17(b): người ưu tiên cao có thể mất slot vào người đặt trực tiếp · thêm mục chờ khi đang có slot trống phù hợp sẽ **không** mời ngay (Q-31) · bảng `slot_events` chưa được dọn · chưa sửa HT-GAP-07 và HT-GAP-01.

## 9. Quyết định cuối cùng của Human

| Nội dung | |
| --- | --- |
| Quyết định | ☑ **PASS – Ready for QA** (có ngoại lệ) · ☐ FAIL – Return to Development |
| Người quyết định · ngày | Nhóm [tên Tech Lead] · 2026-12-02 |
| Lý do — khác đề xuất của AI | 5/6 tiêu chí đạt: đúng phạm vi, 12/12 AC đã hiện thực, review xong với 4 fix, không còn Critical, rủi ro đã ghi nhận. Tiêu chí còn thiếu chỉ là **bằng chứng chạy test**, không phải lỗi đã biết trong code. Môi trường dev của nhóm thiếu Node/PostgreSQL; môi trường QA có đủ để chạy |
| Ngoại lệ được chấp nhận | **Tiêu chí 3 (unit test đã chạy và đạt): chưa có bằng chứng.** Bộ test (13 unit + 29 API) được bàn giao cùng code |
| Điều kiện kèm theo | QA chạy `npm test && npm run lint` **đầu tiên** khi nhận bàn giao và ghi kết quả vào unit-test-report §6. Có test fail ⇒ trả về Development trước khi kiểm thử tiếp |
| Rủi ro ghi nhận | Q-17(b) không giữ chỗ · TECH DEBT CR-02, CR-08 · test chưa chạy |

## 10. Development Package

| File | Nội dung |
| --- | --- |
| [task-plan.md](task-plan.md) | Phân rã US, chọn task T6 |
| [development-context.md](development-context.md) | Ngữ cảnh cho T6 |
| [coding-log.md](coding-log.md) | Đã sinh gì, đổi gì, giả định |
| [unit-test-report.md](unit-test-report.md) | Scenario, độ phủ AC/BR, kết quả (chưa chạy) |
| [review-report.md](review-report.md) | 8 issue, chờ Human Decision |
| [api-specification.md](api-specification.md) | 7 endpoint mới và thay đổi hành vi của endpoint cũ |
| development-handoff.md | File này |
