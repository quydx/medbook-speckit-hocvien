const express = require("express");
const doctorRepository = require("../repositories/doctorRepository");
const slotRepository = require("../repositories/slotRepository");
const slotService = require("../services/slotService");
const waitlistService = require("../services/waitlistService");
const { demoAuth } = require("../middleware/demoAuth");
const { requireRole } = require("../middleware/requireRole");
const { toInt } = require("../utils/validate");

const router = express.Router();

router.get("/specializations", demoAuth, async (req, res, next) => {
  try {
    res.json({ data: await doctorRepository.listSpecializations() });
  } catch (error) {
    next(error);
  }
});

router.get("/doctors", demoAuth, async (req, res, next) => {
  try {
    res.json({
      data: await doctorRepository.searchDoctors({
        specializationId: toInt(req.query.specializationId),
        q: String(req.query.q || "").trim(),
      }),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/doctors/:id/slots", demoAuth, async (req, res, next) => {
  try {
    // T7b (AC-04, BR-07a) — lazy-check: đóng offer quá hạn trước khi liệt kê slot công khai.
    await waitlistService.expireOverdueOffers();
    res.json({
      data: await slotRepository.listAvailableByDoctor(toInt(req.params.id), req.query.date),
    });
  } catch (error) {
    next(error);
  }
});

router.get("/slots/available", demoAuth, async (req, res, next) => {
  try {
    await waitlistService.expireOverdueOffers(); // T7b (AC-04, BR-07a)
    res.json({ data: await slotRepository.listAvailable() });
  } catch (error) {
    next(error);
  }
});

router.get("/slots", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.json({ data: await slotService.listManageableSlots({ date: req.query.date }) });
  } catch (error) {
    next(error);
  }
});

router.post("/slots", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    res.status(201).json({ data: await slotService.createSlot(req.body) });
  } catch (error) {
    next(error);
  }
});

router.put("/slots/:id", demoAuth, requireRole("staff"), async (req, res, next) => {
  try {
    // T7b (AC-04, BR-07c) — offer quá hạn không còn được coi là "đang giữ" slot này.
    await waitlistService.expireOverdueOfferForSlot(req.params.id);
    const slot = await slotService.updateSlot({ id: req.params.id, ...req.body });
    // Architecture Decision Option C — route gọi Offer Engine sau commit, giống luồng
    // hủy lịch (xem appointments.routes.js); vô hại khi PUT không mở lại slot nào.
    await waitlistService.processSlotFreedEvents();
    res.json({ data: slot });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
