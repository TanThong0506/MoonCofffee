import axiosClient from '../axiosClient';

export const adminTableApi = {
  // GET /api/v1/admin/areas/{areaId}/tables - Alias lấy danh sách bàn theo Khu vực
  getByArea: (areaId) => {
    return axiosClient.get(`/admin/areas/${areaId}/tables`);
  },

  // POST /api/v1/admin/tables - Thêm Bàn mới
  // data gồm: { tableName, capacity, areaId, status } (🟢 Đã bỏ tableCode)
  create: (data) => {
    return axiosClient.post('/admin/tables', data);
  },

  // PUT /api/v1/admin/tables/{id} - Sửa thông tin Bàn
  // data gồm: { tableName, capacity, areaId, status } (🟢 Đã bỏ tableCode)
  update: (id, data) => {
    return axiosClient.put(`/admin/tables/${id}`, data);
  },

  // DELETE /api/v1/admin/tables/{id} - Xóa Bàn
  delete: (id) => {
    return axiosClient.delete(`/admin/tables/${id}`);
  }
};