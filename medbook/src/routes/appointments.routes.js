const express = require("express");
const appointmentService = require("../services/appointmentService");
const waitlistService = require("../services/waitlistService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");

const router = express.Router();

router.post("/appointments", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    // T7b (AC-04, BR-07b) — đóng offer quá hạn của slot trước khi đặt; nếu còn ứng viên
    // kế tiếp thì slot được giữ cho người đó và lượt đặt này vẫn nhận 409 (Q-2).
    await waitlistService.expireOverdueOfferForSlot(req.body.slotId);
    const appointment = await appointmentService.bookAppointment({
      slotId: req.body.slotId,
      patientId: req.user.patientId,
      type: req.body.type,
    });
    res.status(201).json({ data: appointment });
  } catch (error) {
    next(error);
  }
});

router.get("/my-appointments", demoAuth, requireRole("patient"), async (req, res, next) => {
  try {
    res.json({ data: await appointmentService.listMyAppointments(req.user.patientId) });
  } catch (error) {
    next(error);
  }
});

router.get("/appointments", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({ data: await appointmentService.listAppointmentsForStaff({ date: req.query.date }) });
  } catch (error) {
    next(error);
  }
});

router.post("/appointments/:id/confirm", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({ data: await appointmentService.confirmAppointment(req.params.id) });
  } catch (error) {
    next(error);
  }
});

router.post("/appointments/:id/cancel", demoAuth, async (req, res, next) => {
  try {
    const appointment = await appointmentService.cancelAppointment({
      appointmentId: req.params.id,
      user: req.user,
    });
    // Architecture Decision Option C — route gọi Offer Engine sau commit của service,
    // NGOÀI giao dịch của cancelAppointment (US-07/US-08; appointmentService không
    // biết gì về domain waitlist, chỉ ghi outbox).
    await waitlistService.processSlotFreedEvents();
    res.json({ data: appointment });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
