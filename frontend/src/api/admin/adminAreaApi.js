import axiosClient from '../axiosClient';

export const adminAreaApi = {
  // GET /api/v1/admin/areas - Lấy danh sách tất cả Khu vực
  getAll: () => {
    return axiosClient.get('/admin/areas');
  },

  // GET /api/v1/admin/areas/{areaId}/tables - Lấy danh sách Bàn theo Khu vực
  getTablesByArea: (areaId) => {
    return axiosClient.get(`/admin/areas/${areaId}/tables`);
  },

  // POST /api/v1/admin/areas - Thêm Khu vực mới (Gửi FormData chứa: name, areaCode, description, image)
  create: (formData) => {
    return axiosClient.post('/admin/areas', formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // PUT /api/v1/admin/areas/{id} - Cập nhật Khu vực (Gửi FormData)
  update: (id, formData) => {
    return axiosClient.put(`/admin/areas/${id}`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  // DELETE /api/v1/admin/areas/{id} - Xóa Khu vực
  delete: (id) => {
    return axiosClient.delete(`/admin/areas/${id}`);
  }
};