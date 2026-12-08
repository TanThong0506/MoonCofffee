import axiosClient from '../axiosClient';

export const adminNewsApi = {
  getCapabilities: () => axiosClient.get('/admin/news/capabilities'),
  applyAction: (id, request) => axiosClient.patch(`/admin/news/${id}/workflow`, request),
  // 1. Lấy tất cả bài viết
  getAll: () => {
    return axiosClient.get('/admin/news');
  },
  
  // 3. Tạo bài viết mới
  create: (newsData, imageFiles) => {
    const formData = new FormData();
    formData.append('request', new Blob([JSON.stringify(newsData)], { type: 'application/json' }));
    
    if (imageFiles && imageFiles.length > 0) {
      Array.from(imageFiles).forEach(file => {
        formData.append('imageFiles', file);
      });
    }
    // Đã bỏ config headers thủ công để interceptor tự động xử lý multipart boundary
    return axiosClient.post('/admin/news', formData);
  },

  // 4. Cập nhật bài viết
  update: (id, newsData, imageFiles) => {
    const formData = new FormData();
    formData.append('request', new Blob([JSON.stringify(newsData)], { type: 'application/json' }));
    
    if (imageFiles && imageFiles.length > 0) {
      Array.from(imageFiles).forEach(file => {
        formData.append('imageFiles', file);
      });
    }
    return axiosClient.put(`/admin/news/${id}`, formData);
  },

  // 6. Xóa bài viết
  delete: (id) => {
    return axiosClient.delete(`/admin/news/${id}`);
  }
};
