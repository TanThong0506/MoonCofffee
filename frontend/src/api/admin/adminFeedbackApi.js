// src/api/adminFeedbackApi.js
import axiosClient from '../axiosClient';
import { imageMultipart } from '../imageMultipart';

export const adminFeedbackApi = {
  create: (feedback, image) => axiosClient.post('/feedbacks', image ? imageMultipart(feedback, image) : feedback),
  update: (id, feedback, image) => axiosClient.put('/feedbacks/' + id, image ? imageMultipart(feedback, image) : feedback),
  searchReviewableProducts: (q, page, signal) => axiosClient.get('/feedbacks/reviewable-products', { params: { q, page }, signal }),
  getGroups: (period, signal) => axiosClient.get('/feedbacks/groups', { params: period, signal }),
  getGroupDetails: (group, period, signal) => axiosClient.get(`/feedbacks/groups/${group.type}`, {
    params: { ...period, itemId: group.itemId }, signal,
  }),
  
  // Xóa một đánh giá
  delete: (id) => axiosClient.delete(`/feedbacks/${id}`),
};
