# Development Context — Activity 1, Bước 1 (Xây dựng Development Context)

> Tóm tắt các quy ước bắt buộc phải tuân theo khi viết code cho tính năng này, rút ra từ việc đọc toàn bộ codebase hiện có trước khi code (không đoán, không bịa quy ước mới).

## 1. Kiến trúc & lớp

3 tầng cố định: `routes/*.routes.js` → `services/*Service.js` → `repositories/*Repository.js`. Route chỉ: xác thực (`demoAuth`) → phân quyền (`requireRole`) → gọi service trong `try/catch(next)` → trả `{ data }`. Không raw SQL trong route hay service — chỉ trong repository.

## 2. Giao dịch & khóa dòng

Mọi state transition (hủy lịch, sửa slot, ghi danh/accept/reject hàng chờ...) theo đúng mẫu `appointmentService.js` hiện có:
```js
const client = await getClient();
try {
  await client.query("begin");
  const row = await repo.findForUpdate(client, id); // khóa dòng trước
  // kiểm tra điều kiện, throw httpError nếu vi phạm
  // ghi thay đổi
  await client.query("commit");
} catch (e) {
  await client.query("rollback");
  throw e;
} finally {
  client.release();
}
```
**Quy ước mới cho tính năng này** (không có trong code cũ, cần giữ nhất quán xuyên suốt `waitlistService.js`): khi một giao dịch chạm tới cả `waitlist_entries` và `waitlist_offers`, luôn khóa **entry trước, offer sau** — áp dụng cho `removeEntry`, `expireIfNeeded`, `acceptOffer`, `rejectOffer`. Lý do: tránh deadlock giữa hai thao tác khóa theo thứ tự ngược nhau cùng lúc (xem `2-coding-log.md` mục "Lỗi tự phát hiện #2").

## 3. Lỗi & response shape

`httpError(status, message)` từ `src/errors.js`, message tiếng Việt, tái dùng đúng nguyên văn các thông báo đã có khi đúng ngữ cảnh (ví dụ "Khung giờ đã được đặt" cho mọi trường hợp slot không đặt được, dù nguyên nhân là đã `booked` hay đang giữ riêng cho hàng chờ — Patient không cần phân biệt). Response luôn `{ data: ... }` hoặc `{ error: "..." }`, không đổi shape.

## 4. Quy ước đặt tên & SQL

- SQL alias camelCase trong câu `select` (`as "patientId"`), khớp field JSON trả ra — không map thủ công ở tầng service.
- Mỗi repository dùng mẫu `xxxSelect(where)` để tái dùng câu `select` dài giữa nhiều hàm đọc (theo đúng `slotRepository.js`/`appointmentRepository.js` hiện có).
- Toàn bộ câu lệnh tham số hóa (`$1, $2...`), không nối chuỗi giá trị vào SQL.
- Trạng thái dùng tiếng Việt không dấu gạch dưới snake_case (`dang_cho`, `da_nhan`, `tu_choi`, `het_han`, `huy`, `da_rut`) — khớp quy ước `appointments.status`/`slots.status` hiện có.

## 5. Auth & phân quyền

`X-Demo-User-Id` header → `demoAuth` nạp `req.user = { id, role, patientId }`. `requireRole("staff")`/`requireRole("patient")` chặn ở route. **Quyền sở hữu** (một Patient chỉ accept/reject/rút đúng offer/entry của chính mình — AC-07) kiểm tra ở **service**, không ở middleware, vì middleware không biết entry/offer thuộc về ai.

## 6. Giới hạn môi trường của phiên làm việc này

Máy chạy phiên này **không có Node.js, npm, Docker, hay PostgreSQL** (đã kiểm tra `which`/`where`/`Get-Command` và các đường dẫn cài đặt thường gặp — không tìm thấy). Toàn bộ code dưới đây được viết đúng theo các quy ước trên và tự rà soát lại bằng đọc code (không chạy được), theo lựa chọn đã chọn ở đầu Day 3: viết đầy đủ code + docs, flag rõ phần chưa chạy được, người dùng tự chạy `npm test`/`npm run lint` khi có công cụ. Chi tiết ở `5-quality-gate.md`.

## 7. Dữ liệu mẫu liên quan (từ `src/db/seed.js`, dùng trong test/manual check)

- Chuyên khoa 1 = Tim mạch, có 2 bác sĩ: doctor 1 (Hùng), doctor 4 (Tuấn).
- `appointments` #1 (patient 1/An, slot 2, doctor 1, `booked`), #2 (patient 2/Linh, slot 7, doctor 4, `confirmed`, online) — dùng để mô phỏng "hủy lịch → slot giải phóng" trong test.
- `users` 1–8: 1(An/patient,pid1), 2(Mai/staff), 3(Linh/patient,pid2), 4(Huy/patient,pid3), 5(Nhi/patient,pid4), 6(Nam/patient,pid5), 7(Khánh/staff), 8(Lan/staff).
