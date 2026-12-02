# Tóm tắt thay đổi — Day 3 (2026-12-02)

Hôm nay có 3 việc lớn: làm tính năng danh sách chờ kèm bài nộp WB-3, sinh bộ file Spec-Kit, rồi sửa lỗi
test và đưa hết lên GitHub. Phần tự động đã đạt (33/33 test, lint sạch); còn bước thử tay giao diện (G9)
và 3 câu hỏi nghiệp vụ.

## 1. Tính năng danh sách chờ (code)

- **Kiến trúc C:** khi một slot được giải phóng, hệ thống ghi một sự kiện vào bảng `waitlist_slot_events`
  (outbox). Ngay sau khi giao dịch lưu xong, nó gọi hàm chọn người kế tiếp; không có tiến trình chạy nền.
- **Thời hạn đề xuất:** 30 phút. Hệ thống chỉ kiểm tra hết hạn khi có thao tác chạm tới đề xuất đó, không
  có tác vụ quét định kỳ.
- **Thứ tự chọn ứng viên:** mức ưu tiên (`khan_cap` / `uu_tien` / `thuong`) → đúng bác sĩ yêu cầu → ghi
  danh sớm hơn. Bỏ qua người đã có lịch trùng giờ.
- **Giữ slot:** trong lúc có đề xuất chờ phản hồi, người khác không đặt được slot đó và nhân viên không sửa
  được nó.
- **Riêng tư:** bệnh nhân không bao giờ thấy mức ưu tiên của mình; chỉ chủ đề xuất mới chấp nhận hoặc từ
  chối được.
- **File mới:** `src/services/waitlistService.js`, `src/repositories/waitlistRepository.js`,
  `src/routes/waitlist.routes.js`, `public/js/views/waitlist.js`, `tests/waitlist.test.js` (19 test).
  Một số file cũ được sửa để nối vào luồng này: migrate, seed, xử lý slot và lịch hẹn.

## 2. Bài nộp Day 3 (WB-3)

- **Activity 1 (`activity1-dev/`):** đổi tên file có số bước ở đầu, từ `0-task-plan.md` đến
  `5-quality-gate.md`. Tiêu đề trong file được sửa cho khớp số bước.
- **Activity 2 (`activity2-qa/`):** làm tương tự, từ `1-qa-context.md` đến `4-qa-assessment.md`.
- Các chỗ nhắc tới tên file cũ đều được cập nhật: trong tài liệu, trong comment của code, trong slides,
  file PDF slides (xuất lại) và bộ slide artifact.

## 3. Spec-Kit

- Cài Spec-Kit v0.16.2 và chạy `specify init`. Lệnh này tạo thư mục `.specify/` và 10 skill `speckit-*`
  trong `.claude/skills/`.
- **Nguyên tắc dự án:** `.specify/memory/constitution.md`, gồm 8 nguyên tắc I–VIII.
- **Hồ sơ tính năng `specs/001-waiting-list/`:**
  - `spec.md`: 6 user story và mục làm rõ yêu cầu (Clarifications)
  - `plan.md`, `research.md`, `data-model.md`, `contracts/waitlist-api.md`, `quickstart.md`
  - 2 checklist
  - `tasks.md`: 61 task
- Nội dung bám theo code đã viết, không theo đáp án ví dụ trong file hướng dẫn.

## 4. Kiểm tra code chạy được

Môi trường: Node v26.14.0, Docker 29.10.1, PostgreSQL 16 chạy trong container ở cổng 55432.

- Lần chạy đầu chỉ 24/33 test qua và lint báo 1 lỗi.
- **Sửa thứ nhất:** Node 26 chạy hai file test song song trên cùng một DB, nên chúng xóa dữ liệu của nhau.
  Đã thêm `--test-concurrency=1` vào script `test` trong `package.json` để các file chạy lần lượt.
- **Sửa thứ hai:** xóa biến `slotId` không dùng trong `rejectOffer`, đó là lỗi lint.
- **Kết quả:** 33/33 test qua, lint sạch. Server khởi động bình thường trên cổng 4300.

## 5. Git

- Đổi remote sang `https://github.com/quydx/medbook-speckit-hocvien.git`.
- `3744b4e`: commit toàn bộ code, bài nộp và Spec-Kit (141 file).
- `7c305c3`: commit 2 sửa lỗi test và lint ở mục 4.
- Cả hai đã push lên `main`.

## Còn mở

- **G9 / T060:** thử tay giao diện theo 5 bước trong `specs/001-waiting-list/quickstart.md` §3.
- **3 quyết định nghiệp vụ (CHK012, CHK013, CHK019):** cần chốt trước khi chạy `/speckit-implement` vòng
  sau.
  - Một slot có thể bị giữ tối đa bao lâu khi đề xuất đã quá hạn mà không ai mở app?
  - Khi bệnh nhân chấp nhận một đề xuất, có tiếp tục tự hủy các đề xuất khác của họ như hiện tại không?
  - Nhân viên có cần được báo khi bệnh nhân chấp nhận, từ chối, hay khi đề xuất hết hạn không?
- **9 test case của QA:** mới thiết kế trên giấy, chưa viết thành code test.
- **File tạm đã lên GitHub:** `unpacked_wb3/`, `wb3_extracted.txt` và hai bản `WB-2 1.docx`. Có thể gỡ nếu
  không muốn giữ trên repo.
