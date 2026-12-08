import axiosClient from '../axiosClient';

export const publicNewsApi = {
  // Lấy danh sách tin tức công khai cho khách hàng
  getAll: (page = 0, size = 10) => {
    return axiosClient.get(`/public/news?page=${page}&size=${size}`);
  },

  // Lấy chi tiết 1 bài viết theo ID (/api/v1/public/news/{id})
  getById: (id) => {
    return axiosClient.get(`/public/news/${id}`);
  }
};