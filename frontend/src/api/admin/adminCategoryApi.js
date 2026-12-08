import axiosClient from '../axiosClient';

export const adminCategoryApi = {
  // 1. Lấy danh sách tất cả danh mục
  getAll: () => {
    return axiosClient.get('/admin/categories');
  },

  // 2. Thêm danh mục mới (multipart/form-data)
  create: (categoryRequest, imageFile) => {
    const formData = new FormData();
    formData.append('request', new Blob([JSON.stringify(categoryRequest)], {
      type: 'application/json'
    }));
    if (imageFile instanceof File) {
      formData.append('imageFile', imageFile);
    }
    return axiosClient.post('/admin/categories', formData);
  },

  // 3. Sửa danh mục (PUT + multipart/form-data)
  update: (id, categoryRequest, imageFile) => {
    const formData = new FormData();
    formData.append('request', new Blob([JSON.stringify(categoryRequest)], {
      type: 'application/json'
    }));
    if (imageFile instanceof File) {
      formData.append('imageFile', imageFile);
    }
    return axiosClient.put(`/admin/categories/${id}`, formData);
  },

  // 4. Xóa danh mục
  delete: (id) => {
    return axiosClient.delete(`/admin/categories/${id}`);
  }
};