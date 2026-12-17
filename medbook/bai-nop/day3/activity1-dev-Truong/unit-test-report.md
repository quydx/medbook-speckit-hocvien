# Unit Test Report — T6 · Bệnh nhân chấp nhận đề xuất

> **Bước WB-3:** Activity 1 · Bước 3 — AI-Assisted Unit Testing
> **Ngày:** 2026-12-02 · **Nguyên tắc:** test HÀNH VI của task, không test chi tiết cài đặt; test suy từ AC (nguyên tắc VIII)
> ⚠️ **KẾT QUẢ: CHƯA CHẠY.** Máy sinh code không có Node/PostgreSQL. Cột "Kết quả" để trống cho tới khi nhóm chạy lệnh ở mục 6.

## 1. Hai loại test

| Loại | File | Phụ thuộc | Mock |
| --- | --- | --- | --- |
| **Unit thuần** — luật nghiệp vụ | `tests/waitlistRules.test.js` (13 test) | Không có | Không cần — hàm thuần |
| **Hành vi qua API** — luồng chấp nhận | `tests/waitlist.test.js` (29 test, **13 thuộc T6**) | HTTP thật + PostgreSQL thật | **Không mock**, theo quy ước dự án (`tests/api.test.js`): CSDL được xóa và nạp lại trước mỗi test. Worker không chạy; test gọi `offerEngine.runOnce()` để tạo đề xuất |

**Vì sao không mock CSDL:** các luật quan trọng nhất của T6 (khóa dòng, cập nhật có điều kiện, chỉ mục duy nhất, hạn theo giờ CSDL) **nằm ở PostgreSQL**. Mock CSDL sẽ làm các test đồng thời mất ý nghĩa.

## 2. Scenarios đã kiểm thử

### 2.1 Unit thuần (`waitlistRules.test.js`)

| # | Scenario | BR / AC | Expected behavior | Kết quả |
| --- | --- | --- | --- | :---: |
| U1 | Đề xuất `pending`, chưa hết hạn | BR-10 | `null` (phản hồi được) | ☐ |
| U2 | `pending` nhưng đã quá hạn, worker chưa chạy | BR-10, AC-07.7 | *"Đề xuất đã hết hạn"* | ☐ |
| U3 | `expired` | BR-10 | *"Đề xuất đã hết hạn"* | ☐ |
| U4 | `accepted` / `declined` / `invalidated` | BR-10, AC-07.8 | *"Đề xuất không còn hiệu lực"* | ☐ |
| U5 | `type` = `in_person`, `online` hợp lệ; `weird`, `undefined` không hợp lệ | Q-09 | `true` / `false` | ☐ |
| U6–U13 | Ưu tiên, thứ tự mời, phù hợp, loại trừ, chọn ứng viên, sát giờ | BR-02/03/04/05/11/12 | (thuộc T3, chạy cùng file) | ☐ |

### 2.2 Hành vi API của T6 (`waitlist.test.js`)

| # | Scenario | AC / BR | Test data / tiền điều kiện | Expected behavior | Kết quả |
| --- | --- | --- | --- | --- | :---: |
| A1 | Chấp nhận thành công, rồi staff xác nhận | AC-07.1, 07.2 · BR-09 | An (khẩn cấp) có đề xuất cho slot Hùng +3 ngày 09:00 | **201**; lịch `booked`, `type=online`, đúng slot và bệnh nhân; slot `booked`; đề xuất `accepted`; mục chờ `scheduled`; lịch có trong *"Lịch của tôi"*; staff xác nhận ⇒ `confirmed` | ☐ |
| A2 | Không phải chủ · sai vai trò · không tồn tại | AC-07.4/5/6 · BR-14a | Huy, staff, mã 999999 | 403 · 403 · 404 *"Không tìm thấy đề xuất"*; đề xuất của An không đổi | ☐ |
| A3 | Thiếu hoặc sai `type` | Q-09 | Body `{}`, `type: "weird"` | 400 *"Thiếu type"* · 400 *"Hình thức khám không hợp lệ"* | ☐ |
| A4 | Chấp nhận sau hạn, worker chưa chạy | AC-07.7 · BR-10c | `expires_at` đẩy về quá khứ | 409 *"Đề xuất đã hết hạn"*; slot vẫn trống; 0 lịch | ☐ |
| A5 | Chấp nhận đề xuất đã từ chối | AC-07.8 · BR-10b | An từ chối trước | 409 *"Đề xuất không còn hiệu lực"* | ☐ |
| A6 | Đề xuất cũ hết hạn và đề xuất mới cùng chấp nhận | AC-07.9 | An hết hạn, Huy được mời | An 409; Huy 201; **1** lịch hoạt động | ☐ |
| A7 | **Đồng thời:** An bấm chấp nhận hai lần | AC-07.10 · HT-BR-07 | `Promise.all` hai request | `[201, 409]`; **1** lịch | ☐ |
| A8 | **Đồng thời:** chấp nhận vs Nam đặt trực tiếp | Tình huống 1 (DC-05) · BR-17 | `Promise.all` | `[201, 409]`; **1** lịch | ☐ |
| A9 | Slot đã bị đặt trực tiếp | AC-07.11 · Q-17b | Nam đặt trước | 409 *"Khung giờ đã được đặt"*; worker vô hiệu đề xuất; mục chờ An vẫn `waiting` | ☐ |
| A10 | Mục chờ giữ hai đề xuất | SR-04 · Q-28 | Hai slot khác giờ | Chấp nhận slot 1 ⇒ đề xuất slot 2 `invalidated` ⇒ Huy được mời slot 2 | ☐ |
| A11 | Từ chối sau khi đã chấp nhận | AC-08.5 | — | 409; lịch không bị hủy | ☐ |
| A12 | Đã tự đặt lịch trùng giờ sau khi nhận đề xuất | AC-07.12 · BR-03a · CR-01 | An đặt slot BS Mai cùng ngày giờ | 409 *"Bạn đã có lịch hẹn trùng giờ"*; slot vẫn trống; 0 lịch ở slot | ☐ |
| A13 | **Đồng thời:** chấp nhận đúng lúc worker xử lý hết hạn | AC-07.7 · CR-06 | `Promise.all([accept, runOnce])` | An 409 *"Đề xuất đã hết hạn"*; 0 lịch; đúng 1 đề xuất chờ cho Huy | ☐ |

## 3. BR và AC đã bao phủ

| | Đã phủ | Chưa phủ |
| --- | --- | --- |
| AC của US-07 | **Cả 12:** 07.1 → 07.12 (07.2 trong A1; 07.3 qua A1 `type=online` và A3) | — |
| BR | BR-03a (lúc chấp nhận), BR-09, BR-10 (a–d), BR-14a, BR-17, HT-BR-07, SR-04 | BR-15 chỉ được bảo vệ gián tiếp qua 14 test cũ |

## 4. Dependency được mock

**Không có.** Lý do ở mục 1. Thay vì mock thời gian, test đẩy `expires_at` về quá khứ bằng SQL (`forceExpire`). Thay vì chờ worker, test gọi `offerEngine.runOnce()`.

## 5. Chưa kiểm thử và hạn chế

| # | Nội dung | Lý do |
| --- | --- | --- |
| 1 | **Toàn bộ test chưa được chạy** | Thiếu môi trường |
| 2 | Bệnh nhân tự đặt lịch trùng giờ **cùng lúc** với chấp nhận (hai slot khác nhau, hai khóa khác nhau) | Hiếm; CR-01 chỉ kiểm tại thời điểm chấp nhận |
| 3 | Thứ tự giữa hai giao dịch trong A13 không cố định | Test kiểm kết quả đúng với **mọi** thứ tự; A6 được đổi tên cho đúng bản chất (CR-06) |
| 4 | Deadlock khi vừa *gỡ mục chờ* vừa *chấp nhận* | Khó tái hiện, đã ghi là rủi ro |
| 5 | Giao diện (nút *Chấp nhận*, đếm ngược) | Không có test UI trong dự án |
| 6 | Coverage | Chưa đo — lệnh ở mục 6 |

## 6. Cách chạy và điền kết quả

```bash
docker compose up db -d
export DATABASE_URL="postgres://medbook:medbook@localhost:55432/medbook"
npm ci && npm run db:migrate
npm test                                                          # 14 cũ + 29 + 13 test
node --test --test-concurrency=1 --experimental-test-coverage tests/*.test.js
```

| Chỉ số | Kết quả |
| --- | --- |
| Tổng test pass / fail | ___ / ___ |
| 14 test cũ còn xanh? | ☐ |
| Coverage `offerService.js` (line / branch) | ___ / ___ |

## 7. Accept results

☑ **Chấp nhận bộ test**: phủ 12/12 AC của US-07, có 3 test đồng thời (A7, A8, A13), không mock trái quy ước dự án · ☐ **Kết quả chạy: chờ** — Quality Gate chấp nhận ngoại lệ, QA chạy đầu tiên và điền mục 6 · Người xác nhận: Nhóm [tên] · 2026-12-02
