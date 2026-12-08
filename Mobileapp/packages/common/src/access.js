import { ApiError } from './http.js';

export const portals = {
  customer: { path: '/auth/cutomerlogin', roles: ['CUSTOMER'], label: 'khách hàng' },
  staff: { path: '/auth/stafflogin', roles: ['WAITER', 'BARISTA', 'CASHIER'], label: 'phục vụ, pha chế và thu ngân' },
  manager: { path: '/auth/managerlogin', roles: ['OWNER', 'MANAGER'], label: 'chủ quán và quản lý' },
};

export function requireRole(portal, name) {
  const role = String(name ?? '').toUpperCase().trim().replace(/^ROLE_/, '');
  if (!portal.roles.includes(role)) throw new ApiError('Ứng dụng này dành cho ' + portal.label + '.', 404);
}

export async function signIn(api, portal, email, password) {
  const session = await api(portal.path, { method: 'POST', body: { email, password } });
  requireRole(portal, session?.role);
  if (typeof session.token !== 'string' || !session.token) {
    throw new ApiError('Máy chủ chưa trả về phiên đăng nhập hợp lệ.');
  }
  return session.token;
}

export async function getProfile(api, portal, token, signal) {
  const profile = await api('/users/me', { token, signal });
  requireRole(portal, profile?.roleName);
  if (!Number.isSafeInteger(profile.id) || profile.id < 1) {
    throw new ApiError('Máy chủ chưa trả về thông tin tài khoản hợp lệ.');
  }
  return profile;
}
