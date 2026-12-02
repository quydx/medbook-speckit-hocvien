# Definition of Done — Requirement Package sẵn sàng cho Architecture Blueprint

> **Vai trò:** Senior Business Analyst & Software Architect.
> **Ngày:** 2026-11-25. **Phạm vi:** Xác nhận 7 tiêu chí hoàn tất cho Requirement Package của tính năng Dynamic Appointment Rescheduling and Waiting List Management, dựa trên việc giải quyết toàn bộ `05-requirement-review-report.md` (33/33 vấn đề, qua Log Q20–Q47).

---

| # | Tiêu chí | Đạt? | Bằng chứng |
|---|---|:---:|---|
| 1 | Không còn yêu cầu mơ hồ hoặc mâu thuẫn | ✅ | 3 Conflict (R-01, R-02, R-03) và 4 Ambiguous (R-10, R-11, R-12, R-13) đều Resolved qua Log Q20, Q21, Q27–Q30; `01-business-problem-canvas.md` đã đồng bộ lại với Log, không còn "[Cần xác nhận]" nào mâu thuẫn với quyết định đã có |
| 2 | Assumptions và Open Questions đã được xử lý hoặc ghi nhận rõ ràng | ✅ | Toàn bộ Assumption từng treo ở `03-user-story-backlog.md` (US-01, US-02, US-11, US-12, US-13) đã được đánh dấu ✅ kèm nguồn Log tương ứng (Q18, Q32–Q34, Q40). 1 điểm duy nhất còn mở thật sự — mục tiêu định lượng bằng số liệu cụ thể — được **ghi nhận rõ ràng** ở Canvas mục 4, không chặn thiết kế |
| 3 | User Stories và Acceptance Criteria nhất quán | ✅ | US-12 bị bỏ (giữ mã) và được phản ánh khớp ở cả `03` (backlog) và tham chiếu trong `04` (AC). Thêm US-14, US-15 cho các quyết định mới (Q25, Q26). AC-06 khôi phục lại trường hợp "hết ứng viên" bị rớt (R-09); AC-07, AC-08 bổ sung cho yêu cầu an ninh/riêng tư mới xác nhận (Q44, Q45). Mọi US/AC đều trích dẫn đúng mã Log làm nguồn (Nguyên tắc VI) |
| 4 | Các yêu cầu phi chức năng quan trọng đã được xem xét | ✅ | Performance (Q41), Reliability (Q42), Security — quyền xem audit log (Q43) đã có quyết định rõ, dù ở mức định tính (không SLA số liệu) — phù hợp vì case study không cung cấp KPI kỹ thuật. Đã liên kết với rủi ro kế thừa đã biết của hệ thống (`HT-GAP-15`, `HT-GAP-23`, `HT-GAP-01/02`) để tránh lặp lại |
| 5 | Các rủi ro về Security, Privacy và Fairness đã được đánh giá | ✅ | Security (R-30 → Log Q44 → AC-07): bắt buộc kiểm tra quyền sở hữu ở service, chống giả mạo `HT-GAP-12`. Privacy (R-31 → Log Q45 → AC-08): mức ưu tiên y tế không hiển thị cho Patient dưới bất kỳ hình thức. Fairness (R-32, R-33 → Log Q46, Q47): ghi log việc gán/đổi ưu tiên để kiểm tra công bằng; tiêu chí ưu tiên bác sĩ cụ thể được xác nhận là chủ ý, không phải lỗi thiên vị |
| 6 | Requirement phù hợp với hệ thống và API/Service hiện có | ✅ | Q21, Q39, Q40 xác nhận: không đổi `slots.status`/CHECK constraint hiện có, không sửa bảng `patients`, chỉ thêm bảng/endpoint mới — nằm trong ranh giới Nguyên tắc I, II, V (`10-nguyen-tac-va-rang-buoc.md`). Cơ chế "tự động" chạy đồng bộ (Q29), tương thích với việc hệ thống không có tác vụ nền |
| 7 | Requirement Package sẵn sàng cho bước thiết kế kiến trúc | ✅ | 6 tiêu chí trên đều đạt; 47/47 câu hỏi trong Log ở trạng thái Answered; 33/33 vấn đề review ở trạng thái Resolved (`05-requirement-review-report.md` §11) |

---

## Điểm còn mở — không chặn thiết kế, cần theo dõi

1. **Mục tiêu/Success Criteria định lượng** (Canvas mục Business Goal, Expected Value, Success Criteria): chỉ có tiêu chí định tính; chưa có % cải thiện hay SLA cụ thể. Nên bổ sung trước khi đo ROI sau triển khai, nhưng không cần cho thiết kế kiến trúc.
2. Mọi quyết định trong Log (Q1–Q47) do **Product Owner đóng vai các stakeholder** (Medical Staff, Trưởng khoa, Ban lãnh đạo bệnh viện, Software Architect) phê duyệt trong phiên làm việc này — **chưa phải xác nhận thật**. Trước khi triển khai ngoài phạm vi học tập, cần đối chiếu lại với stakeholder thật, đặc biệt các quyết định y tế/chuyên môn (Q1, Q2, Q7, Q11, Q28, Q47) và quyết định kiến trúc (Q21, Q29, Q39, Q40, Q42).

## Danh sách file trong Requirement Package

| File | Nội dung |
|---|---|
| `01-business-problem-canvas.md` | Business Context + Business Problem Canvas (đã đồng bộ với Log) |
| `02-requirement-clarification-log.md` | 47 câu hỏi Q1–Q47, toàn bộ Answered |
| `03-user-story-backlog.md` | 14 User Story hoạt động (US-01→11, 13→15) + US-12 đã bỏ |
| `04-acceptance-criteria.md` | 8 Acceptance Criteria (AC-01→08), Given–When–Then |
| `05-requirement-review-report.md` | 33 vấn đề review, tất cả Resolved |
| `06-definition-of-done.md` | File này — xác nhận sẵn sàng cho Architecture Blueprint |
| `07-prioritized-backlog.md` | Ưu tiên MoSCoW cho 14 User Story, kèm 1 điều chỉnh của Human (US-09: Must → Should) |

> **Kết luận:** Requirement Package đạt đủ 7/7 tiêu chí Definition of Done. Có thể chuyển sang bước **Architecture Blueprint** (sản phẩm còn lại của Day 2 theo `README.md`).
