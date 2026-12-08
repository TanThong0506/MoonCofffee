import axiosClient from '../axiosClient';
import { imageMultipart } from '../imageMultipart';

const feedbackBody = (payload) => imageMultipart({
  orderDetailId: payload.orderDetailId ? Number(payload.orderDetailId) : null,
  orderItemId: payload.orderItemId ? Number(payload.orderItemId) : null,
  customerId: payload.customerId ? Number(payload.customerId) : null,
  rating: Number(payload.rating),
  content: payload.content?.trim(),
  removeImage: payload.removeImage || false,
}, payload.imageFile);

const customerFeedbackApi = {
  deleteFeedback: (id) => axiosClient.delete('/customer/feedback/' + Number(id)),
  createFeedback: (payload) => axiosClient.post('/customer/feedback', feedbackBody(payload)),
  updateFeedback: (id, payload) => axiosClient.put(`/customer/feedback/${Number(id)}`, feedbackBody(payload)),

  // 3. Kiểm tra 1 đơn hàng có đủ điều kiện đánh giá hay không
  checkEligibility: (orderDetailId, customerId = null) => {
    const params = { orderDetailId: Number(orderDetailId) };
    if (customerId) params.customerId = Number(customerId);
    return axiosClient.get('/customer/feedback/check-eligibility', { params });
  },

  // 5. Lấy toàn bộ lịch sử đánh giá của khách hàng đang đăng nhập
  getMyFeedbacks: (customerId = null) => {
    const params = customerId ? { customerId: Number(customerId) } : {};
    return axiosClient.get('/customer/feedback/my-feedbacks', { params });
  },

  // 6. Lấy chi tiết đánh giá của 1 đơn hàng cụ thể (Dùng khi bấm "Xem ngay" / "Sửa")
  getFeedbackByOrder: (orderDetailId) => {
    return axiosClient.get(`/customer/feedback/order/${Number(orderDetailId)}`);
  },

  // 7. Xem thống kê sao và danh sách đánh giá của 1 sản phẩm
  getFeedbacksByProduct: (productId) => {
    return axiosClient.get(`/customer/feedback/product/${Number(productId)}`);
  },
};

export default customerFeedbackApi;
