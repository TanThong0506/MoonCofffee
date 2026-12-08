// src/api/userApi.js
import axiosClient from './axiosClient';
import { imageMultipart } from './imageMultipart';

export const userApi = {
  // 1. Xem thông tin cá nhân
  getProfile: () => {
    return axiosClient.get('/users/me'); // <-- Sửa ở đây
  },

  // 3. Cập nhật thông tin
  updateProfile: (data, avatarFile) => {
    return axiosClient.put('/users/profile', avatarFile ? imageMultipart(data, avatarFile, 'avatarFile') : data);
  },
};