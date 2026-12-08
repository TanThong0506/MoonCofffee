const readable = (value) => typeof value === 'string' && value.trim() && !/^\s*</.test(value) ? value.trim() : '';

export function getApiErrorMessage(error, fallback = 'Đã xảy ra lỗi. Vui lòng thử lại.') {
  if (typeof error === 'string') return readable(error) || fallback;
  let data = error?.response?.data;
  if (typeof data === 'string' && /^\s*["{[]/.test(data)) {
    try { data = JSON.parse(data); } catch { /* Backend also sends plain text. */ }
  }
  const message = readable(data) || readable(data?.message) || readable(data?.error?.message)
    || readable(data?.detail) || readable(data?.error) || readable(data?.data?.message);
  if (message) return message;
  if (error?.response?.status === 403) return 'Tài khoản của bạn không thể sử dụng chức năng này.';
  if (error?.isAxiosError) return fallback;
  return readable(error?.message) || fallback;
}
