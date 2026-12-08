export class ApiError extends Error {
  constructor(message, status = 0, fields = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

export function resolveApiBase(configuredUrl, metroHost, development) {
  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, '').replace(/\/api\/v1$/i, '') + '/api/v1';
  }
  if (!development || !metroHost) return '';
  try {
    const url = new URL('http://' + metroHost);
    return 'http://' + url.hostname + ':8080/api/v1';
  } catch {
    return '';
  }
}

export function createApi(baseUrl, fetcher = globalThis.fetch) {
  return async function request(path, { token, method = 'GET', body, signal, headers = {}, raw = false, timeoutMs } = {}) {
    if (!baseUrl) throw new ApiError('Chưa có địa chỉ máy chủ. Hãy cấu hình MOON_API_URL trong Mobileapp/.env.');
    const multipart = typeof FormData !== 'undefined' && body instanceof FormData;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (signal?.aborted) cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    // Article/photo submissions also wait for the image host; don't cancel them
    // at the short timeout used for ordinary API reads and writes.
    const timer = setTimeout(cancel, timeoutMs ?? (multipart ? 60_000 : 12_000));
    try {
      const response = await fetcher(baseUrl + path, {
        method,
        headers: {
          Accept: 'application/json',
          ...(token && { Authorization: 'Bearer ' + token }),
          ...(body !== undefined && !multipart && { 'Content-Type': 'application/json' }),
          ...headers,
        },
        body: body === undefined || multipart ? body : JSON.stringify(body),
        signal: controller.signal,
      });
      const type = response.headers.get('content-type') || '';
      const isJson = type.includes('json');
      const payload = response.status === 204 ? null : isJson ? await response.json() : await response.text();
      if (!response.ok) {
        const fields = payload?.fieldErrors ?? payload?.errors ?? {};
        const message = payload?.message || (isJson ? payload?.detail : null)
          || (typeof payload?.error === 'string' ? payload.error : null)
          || (response.status === 400 && type.includes('text/plain') && typeof payload === 'string' ? payload.trim() : null);
        const fallback = response.status === 401 ? 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'
          : response.status === 403 ? 'Tài khoản của bạn không có quyền sử dụng chức năng này.'
          : response.status === 404 ? 'Không tìm thấy nội dung yêu cầu.'
          : 'Yêu cầu chưa thành công. Vui lòng thử lại.';
        throw new ApiError(message || fallback, response.status, fields);
      }
      return raw ? payload : payload?.data ?? payload;
    } catch (error) {
      if (error instanceof ApiError || signal?.aborted) throw error;
      throw new ApiError(controller.signal.aborted
        ? 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.'
        : 'Chưa kết nối được máy chủ. Kiểm tra địa chỉ máy chủ và mạng của thiết bị.');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
    }
  };
}
