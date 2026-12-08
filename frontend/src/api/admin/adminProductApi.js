import axiosClient from '../axiosClient';

function productForm(data, imageFile, sizeImageFiles, creating) {
  const form = new FormData();
  const files = [];
  const sizes = (data.sizes ?? []).map((size, index) => {
    const file = sizeImageFiles[index];
    if (!file) return size;
    const imageUploadIndex = files.length;
    files.push(file);
    return { ...size, imageUploadIndex };
  });
  const request = {
    name: data.name,
    categoryIds: data.categoryIds,
    toppingIds: data.toppingIds ?? [],
    description: data.description ?? '',
    price: Number(data.price),
    stockQuantity: data.stockQuantity == null && !creating ? undefined : Number(data.stockQuantity || 0),
    isAvailable: data.isAvailable ?? true,
    sizes,
  };
  form.append('request', new Blob([JSON.stringify(request)], { type: 'application/json' }));
  if (imageFile) form.append('imageFile', imageFile);
  for (const file of files) form.append('sizeImageFiles', file);
  return form;
}

export const adminProductApi = {
  getAll: () => axiosClient.get('/admin/products'),
  getRankingCatalog: (signal) => axiosClient.get('/admin/products/ranking-catalog', { signal }),
  getTrash: () => axiosClient.get('/admin/products/trash'),
  updateStock: (id, stockQuantity, expectedStockQuantity) =>
    axiosClient.patch(`/admin/products/${id}/stock`, { stockQuantity, expectedStockQuantity }),
  create: (data, image, sizeImages = []) =>
    axiosClient.post('/admin/products', productForm(data, image, sizeImages, true)),
  update: (id, data, image, sizeImages = []) =>
    axiosClient.put(`/admin/products/${id}`, productForm(data, image, sizeImages, false)),

  // Cập nhật nhanh danh sách topping được phép gọi kèm sản phẩm
  updateToppings: (id, toppingIds = []) =>
    axiosClient.patch(`/admin/products/${id}/toppings`, { toppingIds }),

  softDelete: (id) => axiosClient.delete(`/admin/products/${id}`),
  restore: (id) => axiosClient.patch(`/admin/products/${id}/restore`),
  hardDelete: (id) => axiosClient.delete(`/admin/products/${id}/permanent`),
};

// ==========================================
// API QUẢN LÝ TOPPING (AdminToppingController)
// ==========================================
export const adminToppingApi = {
  getAll: () => axiosClient.get('/admin/toppings'),
  getTrash: () => axiosClient.get('/admin/toppings/trash'),
  create: (toppingData, imageFile) => {
    const formData = new FormData();
    formData.append(
      'request',
      new Blob(
        [
          JSON.stringify({
            name: toppingData.name,
            price: Number(toppingData.price || 0),
            imageUrl: toppingData.imageUrl || '',
            isAvailable: toppingData.isAvailable ?? true,
            isVisible: toppingData.isVisible ?? true,
          }),
        ],
        { type: 'application/json' }
      )
    );

    if (imageFile) {
      formData.append('imageFile', imageFile);
    }

    return axiosClient.post('/admin/toppings', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  update: (id, toppingData, imageFile) => {
    const formData = new FormData();
    formData.append(
      'request',
      new Blob(
        [
          JSON.stringify({
            name: toppingData.name,
            price: Number(toppingData.price || 0),
            imageUrl: toppingData.imageUrl || '',
            isAvailable: toppingData.isAvailable ?? true,
            isVisible: toppingData.isVisible ?? true,
          }),
        ],
        { type: 'application/json' }
      )
    );

    if (imageFile) {
      formData.append('imageFile', imageFile);
    }

    return axiosClient.put(`/admin/toppings/${id}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  toggleAvailability: (id) =>
    axiosClient.patch(`/admin/toppings/${id}/toggle-availability`),
  softDelete: (id) => axiosClient.delete(`/admin/toppings/${id}`),
  restore: (id) => axiosClient.patch(`/admin/toppings/${id}/restore`),
  hardDelete: (id) => axiosClient.delete(`/admin/toppings/${id}/permanent`),
};
