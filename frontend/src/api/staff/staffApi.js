import { getApiErrorMessage } from '../apiErrors';
import axios from 'axios';
import { resolveApiBaseUrl } from '../serverUrls';
import { readSessionToken } from '../../modules/auth/authSession';

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: { 'Content-Type': 'application/json' }
});

// Tự động đính kèm Token vào Header trước khi gửi request
api.interceptors.request.use(
  (config) => {
    const token = readSessionToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Bắt lỗi tập trung
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    error.message = getApiErrorMessage(error);
    return Promise.reject(error);
  }
);

// --- API CHUYÊN BIỆT CHẤM CÔNG & LỊCH LÀM (STAFF ATTENDANCE) ---
export const staffApi = {
  // 1. Lấy lịch làm việc cá nhân (kèm trạng thái chấm công & cờ phân quyền)
  getMySchedule: (staffId) =>
    api.get(`/staff/attendance/my-schedule/${staffId}`),

  getMyScheduleWeek: (startDate) =>
    api.get('/staff/attendance/my-schedule', { params: { startDate } }),

  getMySwappableSchedules: () =>
    api.get('/staff/attendance/my-swappable-schedules'),

  // 3. Chấm công Check-in (Hỗ trợ truyền scheduleId để chấm đúng ca trong ngày)
  checkIn: (staffId, scheduleId = null) =>
    api.post('/staff/attendance/check-in', { staffId, scheduleId }),

  // 4. Chấm công Check-out (Hỗ trợ truyền scheduleId)
  checkOut: (staffId, scheduleId = null) =>
    api.post('/staff/attendance/check-out', { staffId, scheduleId }),

  // 5. Lấy danh sách các khuôn mẫu ca làm chuẩn
  getAvailableShifts: () =>
    api.get('/staff/attendance/shifts'),
  getShifts: () =>
    api.get('/staff/attendance/shifts'),

  // 6. Đăng ký lịch làm việc từ tuần tới trở đi
  registerWeeklySchedule: (staffId, shiftRequests) =>
    api.post(`/staff/attendance/register-week?staffId=${staffId}`, shiftRequests),
  registerWeek: (staffId, shiftRequests) =>
    api.post(`/staff/attendance/register-week?staffId=${staffId}`, shiftRequests),

  // 7. Sửa ca làm đã đăng ký (chỉ ca PENDING từ tuần tới trở đi)
  updateRegisteredShift: (scheduleId, staffId, shiftRequest) =>
    api.put(`/staff/attendance/register/${scheduleId}?staffId=${staffId}`, shiftRequest),

  // 8. Xóa ca làm đã đăng ký (chỉ ca PENDING từ tuần tới trở đi)
  deleteRegisteredShift: (scheduleId, staffId) =>
    api.delete(`/staff/attendance/register/${scheduleId}?staffId=${staffId}`),

  // 9. Gửi đơn xin nghỉ ca (Hỗ trợ cả truyền object hoặc 3 tham số rời)
  requestLeave: (arg1, staffId, reason) => {
    const payload = typeof arg1 === 'object'
      ? arg1
      : { registrationId: arg1, staffId, reason };
    return api.patch('/staff/attendance/leave', payload);
  },

  // 10. Lấy danh sách đồng nghiệp cùng vị trí để đổi ca (loại trừ chính mình và quản lý)
  getColleagues: (currentUserId = null) =>
    api.get('/staff/attendance/colleagues', {
      params: currentUserId ? { currentUserId } : {}
    }),
  getAvailableStaff: (currentUserId = null) =>
    api.get('/staff/attendance/colleagues', {
      params: currentUserId ? { currentUserId } : {}
    }),

  // 10.1 Lấy danh sách ca đã duyệt ở tương lai của đồng nghiệp để chọn đổi ca 1-1
  getSwappableSchedules: (targetUserId, requesterId = null) =>
    api.get(`/staff/attendance/colleagues/${targetUserId}/swappable-schedules`, {
      params: requesterId ? { requesterId } : {}
    }),

  // 11. Gửi yêu cầu đổi ca 1-1 với đồng nghiệp cùng vị trí
  requestSwap: (arg1, myId, targetRegistrationId, targetUserId, reason = '') => {
    const payload = typeof arg1 === 'object'
      ? arg1
      : { myRegistrationId: arg1, myId, targetRegistrationId, targetUserId, reason };
    return api.patch('/staff/attendance/swap', payload);
  },

  // 11.1 Lấy danh sách yêu cầu đổi ca đồng nghiệp gửi tới cho mình
  getIncomingSwapRequests: (staffId) =>
    api.get(`/staff/attendance/swap-requests/incoming/${staffId}`),

  // 11.2 Đồng nghiệp ĐỒNG Ý (accept = true) hoặc TỪ CHỐI (accept = false) yêu cầu đổi ca
  respondToSwap: (requesterScheduleId, targetUserId, accept, reason = '') =>
    api.patch(`/staff/attendance/swap/${requesterScheduleId}/respond`, {
      targetUserId,
      accept,
      reason
    }),

  // 11.3 Người gửi tự hủy yêu cầu đổi ca khi đồng nghiệp chưa phản hồi
  cancelSwapRequest: (requesterScheduleId, staffId) =>
    api.delete(`/staff/attendance/swap/${requesterScheduleId}`, {
      params: { staffId }
    }),

  // 12. Thống kê lương & chấm công theo Tháng / Năm
  getAttendanceSummaryByMonth: (staffId, year, month) =>
    api.get(`/staff/attendance/summary/${staffId}?year=${year}&month=${month}`),

  // 13. Thống kê lương & chấm công theo khoảng ngày (tương thích ngược)
  getAttendanceSummary: (staffId, startDate, endDate) =>
    api.get(`/staff/attendance/summary/${staffId}?startDate=${startDate}&endDate=${endDate}`)
};

export default staffApi;
