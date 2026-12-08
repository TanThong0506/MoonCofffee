import axiosClient from '../axiosClient';

function newsMultipart(data, files) {
  const form = new FormData();
  for (const field of ['title', 'summary', 'content']) form.append(field, data[field] || '');
  if (data.isPublished != null) form.append('isPublished', String(data.isPublished));
  if (data.replaceImages != null) form.append('replaceImages', String(data.replaceImages));
  data.imageUrls?.forEach((url) => form.append('imageUrls', url));
  data.imageFilePositions?.forEach((position) => form.append('imageFilePositions', String(position)));
  Array.from(files || []).forEach((file) => form.append('imageFiles', file));
  return form;
}

export const staffNewsApi = {
  // Không lặp lại /api/v1 nữa vì axiosClient đã có sẵn rồi
  getAllNews: () => axiosClient.get('/staff/news'),
  getCapabilities: () => axiosClient.get('/staff/news/capabilities'),
  applyAction: (id, request) => axiosClient.patch(`/staff/news/${id}/workflow`, request),
  deleteNews: (id) => axiosClient.delete(`/staff/news/${id}`),

  createNews: (data, files) => axiosClient.post('/staff/news', newsMultipart(data, files)),
  updateNews: (id, data, files) => axiosClient.put(`/staff/news/${id}`, newsMultipart(data, files)),
};
