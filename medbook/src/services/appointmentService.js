const { getClient } = require("../db/pool");
const appointmentRepository = require("../repositories/appointmentRepository");
const slotRepository = require("../repositories/slotRepository");
const waitlistRepository = require("../repositories/waitlistRepository");
const { toInt, required } = require("../utils/validate");
const { httpError } = require("../errors");

async function bookAppointment({ slotId, patientId, type }) {
  const normalizedSlotId = toInt(required(slotId, "slotId"));
  const normalizedType = type === "online" ? "online" : "in_person";

  const client = await getClient();
  let appointmentId;
  try {
    await client.query("begin");
    const slot = await slotRepository.findForUpdate(client, normalizedSlotId);
    if (!slot) throw httpError(404, "Không tìm thấy khung giờ");
    if (slot.status !== "available") throw httpError(409, "Khung giờ đã được đặt");

    // BR-07 — slot đang được giữ riêng cho một waitlist offer "dang_cho" không đặt được
    // qua luồng thông thường (status vẫn "available" nên phải kiểm tra riêng ở đây).
    const activeOffer = await waitlistRepository.findActiveOfferBySlot(client, normalizedSlotId);
    if (activeOffer) throw httpError(409, "Khung giờ đã được đặt");

    await slotRepository.updateStatus(client, normalizedSlotId, "booked");
    const appointment = await appointmentRepository.create(client, {
      patientId,
      slotId: normalizedSlotId,
      type: normalizedType,
    });
    await client.query("commit");
    appointmentId = appointment.id;
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return appointmentRepository.findDetailedById(appointmentId);
}

async function listMyAppointments(patientId) {
  return appointmentRepository.listByPatient(patientId);
}

async function listAppointmentsForStaff({ date }) {
  return appointmentRepository.listForStaff({ date });
}

async function confirmAppointment(id) {
  const appointmentId = toInt(id);
  const updated = await appointmentRepository.confirmBooked(appointmentId);
  if (!updated) {
    throw httpError(409, "Chỉ xác nhận được lịch đang chờ xác nhận");
  }
  return appointmentRepository.findDetailedById(appointmentId);
}

async function cancelAppointment({ appointmentId, user }) {
  const id = toInt(appointmentId);

  const client = await getClient();
  try {
    await client.query("begin");
    const appointment = await appointmentRepository.findForUpdate(client, id);
    if (!appointment) throw httpError(404, "Không tìm thấy lịch hẹn");
    if (user.role === "patient" && appointment.patient_id !== user.patientId) {
      throw httpError(403, "Không đủ quyền");
    }
    if (appointment.status === "cancelled") {
      throw httpError(409, "Lịch hẹn đã bị hủy");
    }

    await appointmentRepository.updateStatus(client, id, "cancelled");
    await slotRepository.updateStatus(client, appointment.slot_id, "available");
    // BR-01 / Architecture Decision Option C — ghi 1 dòng outbox domain-agnostic trong
    // CÙNG giao dịch; appointmentService không gọi thẳng sang waitlistService (route
    // handler sẽ gọi waitlistService.processSlotFreedEvents() sau khi commit — xem
    // routes/appointments.routes.js).
    await waitlistRepository.insertSlotEvent(client, appointment.slot_id);
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }

  return appointmentRepository.findDetailedById(id);
}

module.exports = {
  bookAppointment,
  listMyAppointments,
  listAppointmentsForStaff,
  confirmAppointment,
  cancelAppointment,
};
