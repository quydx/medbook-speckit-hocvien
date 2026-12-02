const express = require("express");
const waitlistService = require("../services/waitlistService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");
const { httpError } = require("../errors");

const router = express.Router();

/**
 * US-01 (patient tự ghi danh) + US-11 (staff thêm hộ qua điện thoại).
 * Patient: patientId luôn lấy từ người đăng nhập (body.patientId bị bỏ qua).
 * Staff: phải cung cấp patientId (tra cứu bệnh nhân nằm ngoài phạm vi Day 3 — xem
 * 5-development-handoff.md "Known limitations").
 */
router.post("/waitlist/entries", demoAuth, async (req, res, next) => {
  try {
    const patientId = req.user.role === "patient" ? req.user.patientId : req.body.patientId;
    if (req.user.role === "staff" && !patientId) {
      throw httpError(400, "Thiếu patientId");
    }
    const entry = await waitlistService.addEntry({
      patientId,
      specializationId: req.body.specializationId,
      doctorId: req.body.doctorId,
      priority: req.user.role === "staff" ? req.body.priority : undefined,
      actorUserId: req.user.id,
    });
    res.status(201).json({ data: entry });
  } catch (error) {
    next(error);
  }
});

/** US-10 — staff xem toàn bộ danh sách chờ, lọc tùy chọn theo status. */
router.get("/waitlist/entries", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({ data: await waitlistService.listEntries({ status: req.query.status }) });
  } catch (error) {
    next(error);
  }
});

/** US-09 — staff gán/đổi mức ưu tiên y tế. */
router.put("/waitlist/entries/:id/priority", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({
      data: await waitlistService.updatePriority(req.params.id, req.body.priority, req.user.id),
    });
  } catch (error) {
    next(error);
  }
});

/**
 * US-02 (patient rút mục của chính mình) + US-14 (staff xóa mục của bất kỳ ai).
 * Cùng một hành động "cancel", kiểm quyền trong service — giống pattern
 * POST /api/appointments/:id/cancel (HT-API-16).
 */
router.post("/waitlist/entries/:id/cancel", demoAuth, async (req, res, next) => {
  try {
    res.json({ data: await waitlistService.removeEntry(req.params.id, req.user) });
  } catch (error) {
    next(error);
  }
});

/** US-03/US-04 — patient xem trạng thái của chính mình (không có trường priority — AC-08). */
router.get("/waitlist/my-status", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    res.json({ data: await waitlistService.myStatus(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

/** US-13 — chỉ staff xem audit log của danh sách chờ. */
router.get("/waitlist/audit-log", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({ data: await waitlistService.listAuditLog() });
  } catch (error) {
    next(error);
  }
});

/** US-05 — patient chấp nhận đề xuất (AC-01, AC-05, AC-07). */
router.post("/waitlist/offers/:id/accept", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    res.json({ data: await waitlistService.acceptOffer(req.params.id, req.user) });
  } catch (error) {
    next(error);
  }
});

/** US-06 — patient từ chối đề xuất (AC-02, AC-07). */
router.post("/waitlist/offers/:id/reject", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    res.json({ data: await waitlistService.rejectOffer(req.params.id, req.user) });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
