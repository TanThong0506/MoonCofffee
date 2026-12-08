import axiosClient from '../axiosClient';

export const publicAreasApi = {
  // 1. Lấy danh sách tất cả khu vực (kèm danh sách bàn bên trong)
  getAllAreas: (config) => {
    return axiosClient.get('/public/areas', config);
  },

  // Giữ thêm alias `getAll` nếu nơi khác trong dự án đang dùng
  getAll: () => {
    return axiosClient.get('/public/areas');
  },

};
