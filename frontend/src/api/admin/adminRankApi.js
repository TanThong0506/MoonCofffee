import axiosClient from '../axiosClient';

export const adminRankApi = {
  getAll: () => axiosClient.get('/admin/ranks'),
  create: (data) => axiosClient.post('/admin/ranks', data),
  update: (id, data) => axiosClient.put(`/admin/ranks/${id}`, data),
  delete: (id) => axiosClient.delete(`/admin/ranks/${id}`),
};
