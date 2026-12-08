import axiosClient from '../axiosClient';
import {normalizeStaffId} from './staffApiUtils';
export const staffBookingApi = {
  createBooking: (data, staffId) => {
    const id = normalizeStaffId(staffId);
    return axiosClient.post('/staff/bookings', data, { params: id ? { staffId: id } : {} });
  },

  // Lấy danh sách đặt bàn (có thể lọc theo ngày / trạng thái)
  getBookings: (staffId, { date = '', status = '' } = {}) => {
    const id = normalizeStaffId(staffId);
    const params = new URLSearchParams();
    if (id) params.append('staffId', id);
    if (date) params.append('date', date);
    if (status) params.append('status', status);
    const queryString = params.toString();
    return axiosClient.get(
      `/staff/bookings${queryString ? `?${queryString}` : ''}`
    );
  },

  // Duyệt đơn đặt bàn (PENDING -> APPROVED)
  approveBooking: (bookingId, staffId) => {
    const id = normalizeStaffId(staffId);
    const query = id ? `?staffId=${id}` : '';
    return axiosClient.put(`/staff/bookings/${bookingId}/approve${query}`);
  },

  // Từ chối / Hủy đơn đặt bàn kèm lý do
  approveCancellation: (bookingId, staffId) => axiosClient.put(`/staff/bookings/${bookingId}/approve-cancel`, null, {
    params: { staffId: normalizeStaffId(staffId) || undefined },
  }),

  rejectBooking: (bookingId, reason, staffId) => {
    const id = normalizeStaffId(staffId);
    const params = new URLSearchParams();
    if (id) params.append('staffId', id);
    if (reason && String(reason).trim()) {
      params.append('reason', String(reason).trim());
    }
    const queryString = params.toString();
    return axiosClient.put(
      `/staff/bookings/${bookingId}/reject${
        queryString ? `?${queryString}` : ''
      }`
    );
  },

  // Check-in khách đặt bàn vào bàn (hỗ trợ đổi bàn trống qua overrideTableId)
  checkInBooking: (bookingId, staffId, overrideTableId = null) => {
    const id = normalizeStaffId(staffId);
    const params = new URLSearchParams();
    if (id) params.append('staffId', id);
    if (overrideTableId) params.append('overrideTableId', overrideTableId);
    const queryString = params.toString();
    return axiosClient.put(
      `/staff/bookings/${bookingId}/check-in${
        queryString ? `?${queryString}` : ''
      }`
    );
  },

};

