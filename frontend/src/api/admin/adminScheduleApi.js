import axiosClient from '../axiosClient';

const adminScheduleApi = {
  // ==========================================
  // PHẦN 1: QUẢN LÝ LỊCH LÀM VIỆC & NHÂN SỰ (/admin/schedules)
  // ==========================================

  // 1. Lấy danh sách nhân viên phục vụ/pha chế/thu ngân
  getStaffList: () => {
    return axiosClient.get('/admin/schedules/staff-list');
  },

  // 2. Xem lịch làm việc theo tuần
  getWeekly: (startDate, endDate, userId = '') => {
    const params = { startDate, endDate };
    if (userId) params.userId = userId;
    return axiosClient.get('/admin/schedules', { params });
  },

  // 3. Phân công ca làm cho nhân viên
  assignSchedule: (data) => {
    return axiosClient.post('/admin/schedules', data);
  },

  // 4. Cập nhật thông tin ca làm việc (đổi nhân viên, ngày, khung ca, ghi chú)
  updateSchedule: (id, data) => {
    return axiosClient.put(`/admin/schedules/${id}`, data);
  },

  // 5. Xóa ca làm đã xếp
  deleteSchedule: (id) => {
    return axiosClient.delete(`/admin/schedules/${id}`);
  },

  // 6. Danh sách nhân viên đang hoạt động trong ca hôm nay
  getActiveNow: () => {
    return axiosClient.get('/admin/schedules/active');
  },

  // 7. Xem bảng tính lương (theo userId, tháng, năm)
  getSalary: (userId, month, year) => {
    const params = {};
    if (month) params.month = month;
    if (year) params.year = year;
    return axiosClient.get(`/admin/schedules/salary/${userId}`, { params });
  },

  // 8. Lấy danh sách đơn xin nghỉ / đổi ca chờ duyệt
  getRequests: () => {
    return axiosClient.get('/admin/schedules/requests');
  },

  // 9. Duyệt đơn xin nghỉ / đổi ca
  approveRequest: (id, requestType, adminId = null) => {
    const params = { requestType };
    if (adminId) params.adminId = adminId;
    return axiosClient.put(`/admin/schedules/requests/${id}/approve`, null, { params });
  },

  // 9.1 Từ chối đơn xin nghỉ / đổi ca (giữ nguyên ca ban đầu)
  rejectRequest: (id, adminId = null, reason = '') => {
    const params = {};
    if (adminId) params.adminId = adminId;
    if (reason) params.reason = reason;
    return axiosClient.put(`/admin/schedules/requests/${id}/reject`, null, { params });
  },

  // 10. Duyệt / từ chối lịch đăng ký (PENDING -> APPROVED / REJECTED)
  updateStatus: (id, status, adminId) => {
    const params = { status };
    if (adminId) params.adminId = adminId;
    return axiosClient.patch(`/admin/schedules/${id}/status`, null, { params });
  },

  // 11. Admin thêm / sửa thủ công giờ check-in / check-out
  updateAttendance: (scheduleId, payload) => {
    // payload dạng: { checkInStr: "07:00", checkOutStr: "12:00", note: "..." }
    return axiosClient.put(`/admin/schedules/attendance/${scheduleId}`, payload);
  },

  // 11.1 Admin xóa dữ liệu chấm công của ca làm
  deleteAttendance: (scheduleId) => {
    return axiosClient.delete(`/admin/schedules/attendance/${scheduleId}`);
  },

  // ==========================================
  // PHẦN 2: QUẢN LÝ KHUÔN MẪU CA LÀM (/admin/shifts)
  // ==========================================

  // 12. Lấy danh sách khuôn mẫu ca làm
  getShifts: () => {
    return axiosClient.get('/admin/shifts');
  },

  // 13. Tạo ca làm mới (VD: Ca Khuya)
  createShift: (data) => {
    return axiosClient.post('/admin/shifts', data);
  },

  // 14. Cập nhật giờ/giới hạn người ca làm
  updateShift: (id, data) => {
    return axiosClient.put(`/admin/shifts/${id}`, data);
  },

  // 15. Xóa khuôn mẫu ca làm
  deleteShift: (id) => {
    return axiosClient.delete(`/admin/shifts/${id}`);
  }
};

export default adminScheduleApi;