# Requirement Traceability Review — Dynamic Appointment Rescheduling & Waiting List Management

> **Vai trò:** Software Architecture Reviewer.
> **Activity 2 — Bước 5.2.** Input: Requirement Context (`01-07`) + Design Context (`08-12`).

---

## 1. Requirement Traceability Matrix

| Requirement | Component | Status | Notes |
|---|---|:---:|---|
| US-01 — Patient đăng ký waitlist | `waitlistService` + `waitlist_entries` | **Một phần** | Chung endpoint `POST /api/waitlist` với US-11 nhưng Blueprint chưa phân biệt rõ validate riêng cho từng actor |
| US-02 — Patient tự rút | `waitlistService` | Có | Case đơn giản (không có offer treo) nằm trong state transition chung; case có offer treo có AC-03 riêng |
| US-03 — Patient xem trạng thái | `waitlistService`, `GET /api/waitlist/my-status` | Có | AC-08 hỗ trợ (không lộ priority) |
| US-04 — Patient nhận đề xuất | `waitlistService`, cùng endpoint `my-status` | Có | AC-01, AC-03, AC-04 |
| US-05 — Patient chấp nhận | `waitlistService.acceptOffer` | Có | AC-01, AC-07 |
| US-06 — Patient từ chối | `waitlistService.rejectOffer` | Có | AC-02 |
| US-07 — Tự động chọn người phù hợp | `waitlistService.processSlotFreedEvents` + Extend `appointmentService`/`slotService` | Có | AC-01→AC-06 |
| US-08 — Tự chuyển người kế tiếp | `processSlotFreedEvents` (tái kích hoạt qua outbox) | Có | AC-02, AC-04 |
| US-09 — Gán/đổi mức ưu tiên *(Should, Human hạ từ Must)* | `waitlistService`, `PUT /api/waitlist/:id/priority` | **Một phần** | Chưa có AC riêng (xem §3) |
| US-10 — Staff xem toàn bộ danh sách | `waitlistService`, `GET /api/waitlist` | **Một phần** | Chưa có AC riêng (xem §3) |
| US-11 — Staff thêm hộ qua điện thoại | `waitlistService`, chung `POST /api/waitlist` | **Một phần** | **Thiếu Business Rule:** hành vi khi tên+số điện thoại không khớp bệnh nhân nào (xem §3, OQ-ARCH-02 mới) |
| US-13 — Audit log | `waitlistService.recordAudit`, `waitlist_audit_log`, `GET /api/waitlist/audit-log` | **Một phần** | Chưa có AC riêng (xem §3) |
| US-14 — Staff xóa mục bất kỳ | `waitlistService` | **Một phần** | Blueprint chưa ghi rõ: nhánh xóa do Staff gọi phải **bỏ qua** kiểm tra quyền sở hữu AC-07 (chỉ cần `requireRole('staff')`) — cần làm rõ trong code để không vô tình áp AC-07 sai chỗ |
| US-15 — Chặn sửa slot đang giữ | Extend `slotService.updateSlot` | Có | AC-05 |
| AC-01→AC-08 | (đã map theo US tương ứng ở trên) | Có | Không có AC nào thiếu component chịu trách nhiệm |
| BR-waitlist-match/hold/trigger/ownership/privacy/data (Log Q21,Q29,Q9/Q20,Q44,Q45,Q40) | Theo Structural View §1 | Có | Không có Business Rule nào bị bỏ sót component |

**Component không phục vụ requirement nào:** Không có. `waitlist_slot_events` (outbox) không map trực tiếp tới 1 US nào nhưng là hạ tầng bắt buộc để US-07/US-08 hoạt động theo Architecture Decision — không tính là dư thừa.

---

## 2. Tổng hợp

### Missing Requirements
Không có requirement nào hoàn toàn chưa có component chịu trách nhiệm — mọi US/AC đạt tối thiểu "Một phần".

### Missing Acceptance Criteria
- US-02 (rút, trường hợp **không** có offer treo) — chưa có AC riêng, hiện chỉ suy ra từ state transition.
- US-09 (gán/đổi mức ưu tiên) — chưa có AC.
- US-10 (Staff xem toàn bộ danh sách) — chưa có AC (rủi ro thấp, chỉ là màn hình đọc).
- US-13 (audit log — nội dung, quyền xem) — chưa có AC, trong khi đây liên quan trực tiếp tới rủi ro Fairness đã nêu (R-32).
- US-14 (Staff xóa mục bất kỳ, **không** áp dụng kiểm tra quyền sở hữu) — chưa có AC minh họa rõ sự khác biệt với US-02/US-05/US-06.

### Missing Business Rules
- **[Mới phát hiện] OQ-ARCH-02:** Log Q33 chỉ xác nhận **cách** xác thực khi Staff thêm hộ bệnh nhân (đối chiếu tên + số điện thoại trong `patients`), nhưng **không** xác nhận hành vi khi **không tìm thấy** bệnh nhân khớp — tạo mới hồ sơ `patients`, hay từ chối yêu cầu? Đây là một Business Rule còn thiếu, không thể tự suy diễn.

### Unused Components
Không có.

### Open Questions (tổng hợp từ toàn bộ Activity 2)
| Mã | Nội dung | Nguồn |
|---|---|---|
| OQ-ARCH-01 | Nhiều offer treo đồng thời cho 1 entry — có cần tự hủy các offer khác khi 1 được accept? | `08`, `11`, `12` |
| OQ-ARCH-02 *(mới)* | Staff thêm hộ bệnh nhân (US-11) không tìm thấy khớp tên+phone — tạo mới hay từ chối? | `13` (phát hiện ở bước Traceability) |
| FAIL-1 lazy sweep | Endpoint đọc nào nên tự xử lý outbox event tồn đọng nếu process crash giữa đường? | `12` |
| BIZ-2 | Mốc tính đồng hồ 30 phút: từ lúc tạo offer hay từ lúc bệnh nhân xem lần đầu? | `12` |

### Improvement Suggestions
1. Viết AC riêng cho US-02 (happy-path), US-09, US-10, US-13, US-14 trước khi code — tránh mơ hồ dù mức ưu tiên MVP là Should/thấp rủi ro (Nguyên tắc VIII).
2. Khi vá HT-GAP-10 (bọc `updateSlot` trong giao dịch), viết test hồi quy cho **toàn bộ** các nhánh của endpoint này, không chỉ nhánh liên quan waitlist — giảm rủi ro CONC-2 đã nêu ở `12`.
3. Thống nhất bảng mã lỗi mới (409 "Đề xuất đã hết hạn", 409 "Slot đang được giữ cho một đề xuất danh sách chờ", …) vào tài liệu kiểu `05-api.md` — giữ tính nhất quán tài liệu trước khi code (Nguyên tắc VII).
4. Trả lời OQ-ARCH-02 cùng lúc với OQ-ARCH-01 ở Requirement Clarification Log trước khi bắt đầu code `waitlistService`.

---

## Human checkpoint

- [ ] Mọi Requirement đều có ít nhất một component hỗ trợ — **đạt** (bảng §1, không dòng nào "Chưa có").
- [ ] Mọi Acceptance Criteria đều truy vết được tới thiết kế — **đạt** cho AC-01→08; **5 US (US-02 happy-path, 09, 10, 13, 14) thiếu AC riêng** — xem Improvement #1.
- [ ] Không có Business Rule quan trọng bị bỏ sót — **1 Business Rule mới thiếu (OQ-ARCH-02)**, đã ghi nhận, chưa tự quyết.
- [x] Không có component hoặc API dư thừa.
- [ ] Các khoảng trống đã được xác nhận hoặc lên kế hoạch xử lý — **4 Open Question (OQ-ARCH-01, OQ-ARCH-02, FAIL-1, BIZ-2) cần đưa lại vào Requirement Clarification Log trước khi chuyển sang code.**
