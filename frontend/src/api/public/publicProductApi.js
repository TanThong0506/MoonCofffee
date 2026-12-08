import axiosClient from '../axiosClient';

export const publicProductApi = {
  getMenuCategories: () => axiosClient.get('/public/products/categories'),

  // Lấy toàn bộ Menu
  getAllProducts: (includeCombos = false) => {
    return axiosClient.get('/public/products', {
      params: { includeCombos }
    });
  },

  // Lấy danh sách Combo ưu đãi đang mở bán
  getActiveCombos: () => {
    return axiosClient.get('/public/products/combos');
  },

  // Xem chi tiết sản phẩm theo slug hoặc ID từ liên kết cũ.
  getProductByReference: (reference) => {
    return axiosClient.get(`/public/products/${encodeURIComponent(reference)}`);
  },

  // Lấy sản phẩm mới nhất
  getLatestProducts: () => {
    return axiosClient.get('/public/products/latest');
  },

  // Lấy sản phẩm bán chạy
  getBestSellers: (limit = 6) => {
    return axiosClient.get('/public/products/best-sellers', {
      params: { limit }
    });
  },

  // Lấy Top 5 sản phẩm có điểm đánh giá trung bình cao nhất
  getTopRatedProducts: (limit = 5) => {
    return axiosClient.get('/public/products/top-rated', {
      params: { limit }
    });
  }
};
