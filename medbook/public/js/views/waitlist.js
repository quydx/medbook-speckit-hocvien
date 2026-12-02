import { state, labels } from "../state.js";
import { api, el, escapeHtml, toast, updateMetric } from "../api.js";
import { empty } from "../ui.js";

/* ═══════════════════════════════════════════════════════════════════
   Danh sách chờ (Dynamic Appointment Rescheduling & Waiting List
   Management) — spec/waitlist-feature.md.

   UI tối thiểu cho Day 3 Activity 1 Bước 3.4: Patient đăng ký/xem đề
   xuất kèm đếm ngược; Staff thêm bệnh nhân/đổi mức ưu tiên/xem hàng chờ.
   ═══════════════════════════════════════════════════════════════════ */

let lastMyEntries = [];
let countdownTimer = null;

function rowHtml({ stateClass = "", timeLabel, body }) {
  return `
    <li class="rail-row ${stateClass}">
      <span class="rail-time"><b>${escapeHtml(timeLabel)}</b></span>
      <span class="rail-card">${body}</span>
    </li>
  `;
}

function entryStateClass(status) {
  if (status === "da_nhan") return "is-done";
  if (status === "da_rut") return "is-off";
  return "is-pending";
}

/** Hiển thị hạn tuyệt đối (BIZ-2 — tránh lệch nếu patient mở app muộn) + phút còn lại. */
function minutesLeftLabel(expiresAt) {
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return "Đã hết hạn";
  return `còn ${Math.max(1, Math.ceil(diffMs / 60000))} phút`;
}

function formatClock(iso) {
  const date = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/* ─────────────────────────────  Bệnh nhân  ───────────────────────────── */

export function renderWaitlistSpecializationOptions() {
  const select = el("waitlistSpecialization");
  if (!select) return;
  select.innerHTML = state.specializations
    .map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`)
    .join("");
}

export function renderWaitlistDoctorOptions() {
  const select = el("waitlistDoctor");
  if (!select) return;
  const specializationId = Number(el("waitlistSpecialization").value) || null;
  const doctors = specializationId
    ? state.doctors.filter((doctor) => doctor.specializationId === specializationId)
    : state.doctors;
  select.innerHTML = [
    '<option value="">Bất kỳ bác sĩ nào trong chuyên khoa</option>',
    ...doctors.map((doctor) => `<option value="${escapeHtml(doctor.id)}">${escapeHtml(doctor.name)}</option>`),
  ].join("");
}

export async function registerWaitlistEntry(event) {
  event.preventDefault();
  await api("/api/waitlist/entries", {
    method: "POST",
    body: JSON.stringify({
      specializationId: Number(el("waitlistSpecialization").value),
      doctorId: el("waitlistDoctor").value ? Number(el("waitlistDoctor").value) : null,
    }),
  });
  toast("Đã vào danh sách chờ");
  await loadMyWaitlist();
}

export async function cancelMyWaitlistEntry(id) {
  await api(`/api/waitlist/entries/${id}/cancel`, { method: "POST", body: "{}" });
  toast("Đã rút khỏi danh sách chờ");
  await loadMyWaitlist();
}

export async function acceptWaitlistOffer(offerId) {
  await api(`/api/waitlist/offers/${offerId}/accept`, { method: "POST", body: "{}" });
  toast("Đã nhận slot — xem ở Lịch của tôi");
  window.dispatchEvent(new CustomEvent("medbook:reload"));
  await loadMyWaitlist();
}

export async function rejectWaitlistOffer(offerId) {
  await api(`/api/waitlist/offers/${offerId}/reject`, { method: "POST", body: "{}" });
  toast("Đã từ chối đề xuất");
  await loadMyWaitlist();
}

function renderMyEntries() {
  const node = el("waitlistEntries");
  if (!node) return;

  if (!lastMyEntries.length) {
    node.innerHTML = empty("Bạn chưa đăng ký danh sách chờ nào.");
    return;
  }

  node.innerHTML = `<ol class="rail">${lastMyEntries
    .map((entry) => {
      const hasOffer = entry.offerStatus === "dang_cho";
      const chip = hasOffer
        ? '<span class="chip chip--pending">Có đề xuất mới</span>'
        : `<span class="chip ${entry.status === "da_nhan" ? "chip--done" : entry.status === "da_rut" ? "chip--off" : "chip--open"}">${escapeHtml(labels[entry.status] || entry.status)}</span>`;

      const offerBody = hasOffer
        ? `
          <p class="field-note">
            Slot ${escapeHtml(entry.slotDate)} ${escapeHtml(entry.slotStartTime)}–${escapeHtml(entry.slotEndTime)}
            · ${escapeHtml(entry.slotDoctorName)} · Phòng ${escapeHtml(entry.slotRoom)}<br />
            Hạn phản hồi: <b>${escapeHtml(formatClock(entry.offerExpiresAt))}</b>
            (<span data-countdown="${escapeHtml(entry.offerId)}">${escapeHtml(minutesLeftLabel(entry.offerExpiresAt))}</span>)
          </p>
          <span class="rail-actions">
            <button class="btn btn--primary btn--sm" data-accept-offer="${escapeHtml(entry.offerId)}">Chấp nhận</button>
            <button class="btn btn--danger btn--sm" data-reject-offer="${escapeHtml(entry.offerId)}">Từ chối</button>
          </span>
        `
        : entry.status === "dang_cho"
          ? `<span class="rail-actions"><button class="btn btn--quiet btn--sm" data-withdraw="${escapeHtml(entry.id)}">Rút khỏi danh sách</button></span>`
          : "";

      return rowHtml({
        stateClass: entryStateClass(entry.status),
        timeLabel: entry.createdAt.slice(5, 10),
        body: `
          <span class="rail-main">
            <span class="rail-title">${escapeHtml(entry.specialization)}${entry.doctorName ? ` · ${escapeHtml(entry.doctorName)}` : ""}</span>
            <span class="rail-meta">${chip}</span>
          </span>
          ${offerBody}
        `,
      });
    })
    .join("")}</ol>`;

  node.querySelectorAll("[data-withdraw]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await cancelMyWaitlistEntry(Number(button.dataset.withdraw));
      } catch (error) {
        toast(error.message);
      }
    });
  });
  node.querySelectorAll("[data-accept-offer]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await acceptWaitlistOffer(Number(button.dataset.acceptOffer));
      } catch (error) {
        toast(error.message);
      }
    });
  });
  node.querySelectorAll("[data-reject-offer]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await rejectWaitlistOffer(Number(button.dataset.rejectOffer));
      } catch (error) {
        toast(error.message);
      }
    });
  });
}

/** Đếm ngược chỉ vẽ lại chữ, không gọi lại API — AC-04 hết hạn thật vẫn do server quyết định. */
function tickCountdown() {
  document.querySelectorAll("[data-countdown]").forEach((span) => {
    const entry = lastMyEntries.find((item) => String(item.offerId) === span.dataset.countdown);
    if (entry) span.textContent = minutesLeftLabel(entry.offerExpiresAt);
  });
}

export async function loadMyWaitlist() {
  if (state.user.role !== "patient") return;
  lastMyEntries = await api("/api/waitlist/my-status");
  renderMyEntries();

  window.clearInterval(countdownTimer);
  countdownTimer = window.setInterval(tickCountdown, 15000);
}

/* ─────────────────────────────  Nhân viên  ───────────────────────────── */

export function renderStaffWaitlistSpecializationOptions() {
  const select = el("staffWaitlistSpecialization");
  if (!select) return;
  select.innerHTML = state.specializations
    .map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`)
    .join("");
}

/**
 * Chọn bệnh nhân từ danh sách tài khoản demo đã có (state.users) — tra cứu bệnh nhân
 * theo tên/số điện thoại (Log Q33) nằm ngoài phạm vi coding task Day 3, xem
 * 5-development-handoff.md "Known limitations".
 */
export function renderWaitlistPatientOptions() {
  const select = el("waitlistPatient");
  if (!select) return;
  const patients = state.users.filter((user) => user.role === "patient");
  select.innerHTML = patients
    .map((patient) => `<option value="${escapeHtml(patient.patientId)}">${escapeHtml(patient.name)}</option>`)
    .join("");
}

export async function addPatientToWaitlist(event) {
  event.preventDefault();
  await api("/api/waitlist/entries", {
    method: "POST",
    body: JSON.stringify({
      patientId: Number(el("waitlistPatient").value),
      specializationId: Number(el("staffWaitlistSpecialization").value),
      priority: el("staffWaitlistPriority").value,
    }),
  });
  toast("Đã thêm vào danh sách chờ");
  await loadStaffWaitlist();
}

export async function changeWaitlistPriority(id, priority) {
  await api(`/api/waitlist/entries/${id}/priority`, {
    method: "PUT",
    body: JSON.stringify({ priority }),
  });
  toast("Đã đổi mức ưu tiên");
  await loadStaffWaitlist();
}

export async function removeStaffWaitlistEntry(id) {
  await api(`/api/waitlist/entries/${id}/cancel`, { method: "POST", body: "{}" });
  toast("Đã xóa mục danh sách chờ");
  await loadStaffWaitlist();
}

function priorityChip(priority) {
  const variant = priority === "khan_cap" ? "chip--busy" : priority === "uu_tien" ? "chip--pending" : "chip--open";
  return `<span class="chip ${variant}">${escapeHtml(labels[priority] || priority)}</span>`;
}

export async function loadStaffWaitlist() {
  if (state.user.role !== "staff") return;

  const entries = await api("/api/waitlist/entries?status=dang_cho");
  updateMetric("waitlistMetric", entries.length);

  const node = el("staffWaitlistEntries");
  if (!entries.length) {
    node.innerHTML = empty("Danh sách chờ trống.");
    return;
  }

  node.innerHTML = `<ol class="rail">${entries
    .map((entry) =>
      rowHtml({
        stateClass: "is-pending",
        timeLabel: entry.createdAt.slice(5, 10),
        body: `
          <span class="rail-main">
            <span class="rail-title">${escapeHtml(entry.patientName)} · ${escapeHtml(entry.specialization)}${entry.doctorName ? ` · ${escapeHtml(entry.doctorName)}` : ""}</span>
            <span class="rail-meta">${priorityChip(entry.priority)}</span>
          </span>
          <span class="rail-actions">
            <select aria-label="Mức ưu tiên" data-priority-select="${escapeHtml(entry.id)}">
              <option value="thuong" ${entry.priority === "thuong" ? "selected" : ""}>Thường</option>
              <option value="uu_tien" ${entry.priority === "uu_tien" ? "selected" : ""}>Ưu tiên</option>
              <option value="khan_cap" ${entry.priority === "khan_cap" ? "selected" : ""}>Khẩn cấp</option>
            </select>
            <button class="btn btn--danger btn--sm" data-remove-entry="${escapeHtml(entry.id)}">Xóa</button>
          </span>
        `,
      }),
    )
    .join("")}</ol>`;

  node.querySelectorAll("[data-priority-select]").forEach((select) => {
    select.addEventListener("change", async () => {
      try {
        await changeWaitlistPriority(Number(select.dataset.prioritySelect), select.value);
      } catch (error) {
        toast(error.message);
      }
    });
  });
  node.querySelectorAll("[data-remove-entry]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        await removeStaffWaitlistEntry(Number(button.dataset.removeEntry));
      } catch (error) {
        toast(error.message);
      }
    });
  });
}
