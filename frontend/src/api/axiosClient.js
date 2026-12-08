import axios from 'axios';
import { resolveApiBaseUrl } from './serverUrls';
import { getApiErrorMessage } from './apiErrors';
import { clearSession, readSessionRole, readSessionToken } from '../modules/auth/authSession';
import { LOGIN_PORTALS, loginPathForLocation } from '../modules/auth/portalAccess';

const isPublicAuthRequest = (url = '') => url.startsWith('/auth/');

const axiosClient = axios.create({
  baseURL: resolveApiBaseUrl(),
  headers: {
    'Content-Type': 'application/json',
  },
});

axiosClient.interceptors.request.use(
  (config) => {
    const token = readSessionToken();

    if (isPublicAuthRequest(config.url)) {
      config.headers.delete('Authorization');
    } else if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

axiosClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    error.message = getApiErrorMessage(error, error.message);
    const isAuthRequest = isPublicAuthRequest(error.config?.url);

    const pathname = window.location.pathname;
    const isOnLoginPage = Object.values(LOGIN_PORTALS).some(({ path }) => pathname === path);

    // Chỉ xóa session và đá về trang đăng nhập khi TOKEN HẾT HẠN ở các trang bên trong (không phải lúc đang bấm nút đăng nhập)
    const requestHeaders = error.config?.headers;
    const requestAuth = requestHeaders?.get?.('Authorization') ?? requestHeaders?.Authorization;
    const activeToken = readSessionToken();
    const activeAuth = activeToken ? `Bearer ${activeToken}` : undefined;
    if (error.response?.status === 401 && !error.config?.skipSessionRedirect && !isAuthRequest && !isOnLoginPage && activeToken && requestAuth === activeAuth) {
      const loginPath = loginPathForLocation(pathname, readSessionRole(activeToken));
      clearSession();
      window.location.assign(loginPath);
    }

    return Promise.reject(error);
  }
);

export default axiosClient;
