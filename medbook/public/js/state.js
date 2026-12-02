export const state = {
  user: null,
  users: [],
  specializations: [],
  doctors: [],
  selectedDoctorId: null,
};

export const labels = {
  patient: "Bệnh nhân",
  staff: "Nhân viên",
  booked: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  cancelled: "Đã hủy",
  in_person: "Khám trực tiếp",
  online: "Tư vấn online",
  available: "Còn trống",
  // Danh sách chờ (waiting list) — xem spec/waitlist-feature.md.
  dang_cho: "Đang chờ",
  da_nhan: "Đã nhận slot",
  da_rut: "Đã rút",
  tu_choi: "Đã từ chối",
  het_han: "Đã hết hạn",
  huy: "Đã hủy",
  khan_cap: "Khẩn cấp",
  uu_tien: "Ưu tiên",
  thuong: "Thường",
};
