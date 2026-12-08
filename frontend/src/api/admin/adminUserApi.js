import axiosClient from '../axiosClient';

const BASE_URL = '/staff/users';

export const adminUserApi = {
  // ==========================================
  // 1. QUẢN LÝ NGƯỜI DÙNG (/api/v1/staff/users)
  // ==========================================

  // GET /api/v1/staff/users (Lọc theo roleName, rank)
  getAllUsers: (roleName = '', rank = '') => {
    const params = {};
    if (roleName && roleName.trim()) params.roleName = roleName.trim();
    if (rank && rank.trim()) params.rank = rank.trim();

    return axiosClient.get(BASE_URL, { params });
  },

  // POST /api/v1/staff/users
  createUser: (data) => {
    return axiosClient.post(BASE_URL, data);
  },

  // PUT /api/v1/staff/users/{id}
  updateUser: (id, data) => {
    return axiosClient.put(`${BASE_URL}/${id}`, data);
  },

  // PATCH /api/v1/staff/users/{id}/status?isActive=...
  updateUserStatus: (id, isActive) => {
    return axiosClient.patch(`${BASE_URL}/${id}/status`, null, {
      params: { isActive }
    });
  },

  // PATCH /api/v1/staff/users/{id}/role?roleName=...
  updateUserRole: (id, roleName) => {
    return axiosClient.patch(`${BASE_URL}/${id}/role`, null, {
      params: { roleName }
    });
  },

  // DELETE /api/v1/staff/users/{id}
  deleteUser: (id) => {
    return axiosClient.delete(`${BASE_URL}/${id}`);
  },

};

export default adminUserApi;
