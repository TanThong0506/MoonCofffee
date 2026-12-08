import axiosClient from './axiosClient';
import { LOGIN_PORTALS } from '../modules/auth/portalAccess';

export const authApi = {
  // 1. Đăng nhập
  login: (data, portal = 'CUSTOMER') => axiosClient.post('/auth' + LOGIN_PORTALS[portal].path, data),

  // 2. Gửi yêu cầu OTP đến Email
  forgotPassword: (email) => {
    // data = { email }
    return axiosClient.post('/auth/forgot-password', { email }, { params: { includeExpiry: true } });
  },

  // 3. Xác nhận OTP & Đặt lại mật khẩu mới
  resetPassword: (data) => {
    // data = { email, otpCode, newPassword }
    return axiosClient.post('/auth/reset-password', data);
  },

  verifyResetOtp: (data) => axiosClient.post('/auth/reset-password/verify-otp', data),

  completePasswordReset: (data) => axiosClient.post('/auth/reset-password/complete', data),

  // 4. Đăng ký tài khoản khách hàng (MỚI THÊM)
  register: (data) => {
    // data = { fullName, email, password, phone }
    return axiosClient.post('/auth/register', data);
  },
};
