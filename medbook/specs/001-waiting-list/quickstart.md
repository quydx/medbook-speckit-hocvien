# Quickstart: Kiểm chứng tính năng Waiting List

**Feature**: [spec.md](./spec.md) · **Contracts**: [contracts/waitlist-api.md](./contracts/waitlist-api.md)

## 1. Chuẩn bị

```bash
cd medbook
# DB riêng cho bài tập — test sẽ XÓA dữ liệu, đừng trỏ vào DB có dữ liệu thật
docker compose up db -d                       # hoặc PostgreSQL cài sẵn
export DATABASE_URL="postgres://medbook:medbook@localhost:55432/medbook"
npm ci && npm run db:migrate && npm run db:seed
```

Tùy chọn: `export WAITLIST_OFFER_TTL_MINUTES=30` (mặc định 30).

## 2. Kiểm chứng tự động

```bash
npm test        # kỳ vọng: 33/33 pass — 14 test cũ (tests/api.test.js) + 19 test mới (tests/waitlist.test.js)
npm run lint    # kỳ vọng: sạch
```

| Kịch bản | Test trong `tests/waitlist.test.js` |
|---|---|
| Happy path — hủy lịch → đề xuất → chấp nhận | `AC-01: …` |
| Từ chối → người kế tiếp | `AC-02: …` |
| Rút khi đang có đề xuất | `AC-03: …` |
| Hết hạn (chấp nhận muộn; xem my-status) | 2 test `AC-04: …` |
| Giữ slot riêng — staff không sửa, không đặt được | `AC-05/BR-07: …` |
| Hết ứng viên → slot công khai | `AC-06: …` |
| Giả mạo quyền sở hữu | `AC-07: …` |
| Không lộ mức ưu tiên | `AC-08: …` |
| Xếp hạng (ưu tiên, đúng bác sĩ, trùng lịch) | 3 test `BR-03: …` |
| Hủy hộ đề xuất cùng mục chờ | `OQ-ARCH-01: …` |
| Hai lần chấp nhận đồng thời → đúng 1 thành công | `concurrency: …` |

## 3. Kiểm chứng thủ công trên giao diện

```bash
npm start       # http://localhost:4300 — mật khẩu mọi tài khoản demo: demo123
```

1. Đăng nhập nhân viên `mai.staff@medbook.local` → thêm `an@medbook.local` vào danh sách chờ một chuyên
   khoa, mức **Khẩn cấp**.
2. Đăng nhập `linh@medbook.local` → đặt một slot cùng chuyên khoa rồi **hủy** lịch đó.
3. Đăng nhập `an@medbook.local` → mục "Danh sách chờ của tôi" hiện **thẻ đề xuất có đếm ngược**, không
   hiện mức ưu tiên.
4. Bấm **Chấp nhận** → lịch mới xuất hiện ở "Lịch của tôi" với trạng thái "đã đặt".
5. Trong lúc đề xuất còn treo (lặp lại bước 1–3 không chấp nhận): đăng nhập `linh@` → slot đó **không**
   có trong danh sách trống; đăng nhập nhân viên sửa slot đó → bị từ chối "Slot đang được giữ…".

**Kỳ vọng:** cả 5 bước đúng như mô tả. Kết quả bước này chưa được ghi nhận (gate G9 ở
`bai-nop/day3/activity1-dev/5-quality-gate.md`).
