export const EMPLOYEE_ROLES = ['WAITER', 'BARISTA', 'CASHIER'];
export const MANAGEMENT_ROLES = ['MANAGER', 'OWNER'];

export const LOGIN_PORTALS = {
  CUSTOMER: { path: '/cutomerlogin', label: 'khách hàng' },
  STAFF: { path: '/stafflogin', label: 'nhân viên' },
  MANAGEMENT: { path: '/managerlogin', label: 'quản lý và quản trị' },
};

export function isWorkspacePath(pathname) {
  const path = pathname.toLowerCase().replace(/\/$/, '');
  return /^\/(?:admin|manager|owner|staff)(?:\/|$)/.test(path) ||
    path === LOGIN_PORTALS.MANAGEMENT.path || path === LOGIN_PORTALS.STAFF.path;
}

export function normalizeRole(role) {
  const name = typeof role === 'object' && role
    ? role.roleName ?? role.role_name ?? role.name ?? role.authority
    : role;
  return String(name ?? '').trim().toUpperCase().replace(/^ROLE_/, '');
}

export function portalForRole(role) {
  const normalized = normalizeRole(role);
  if (normalized === 'CUSTOMER') return 'CUSTOMER';
  if (normalized === 'ADMIN' || MANAGEMENT_ROLES.includes(normalized)) return 'MANAGEMENT';
  return EMPLOYEE_ROLES.includes(normalized) ? 'STAFF' : null;
}

export function workspaceHome(role) {
  if (role === 'ADMIN') return '/admin/dashboard';
  if (MANAGEMENT_ROLES.includes(role)) return '/manager/dashboard';
  if (EMPLOYEE_ROLES.includes(role)) return '/staff/dashboard';
  return '/';
}

export function loginPathForLocation(pathname, role) {
  const portal = portalForRole(role);
  if (portal) return LOGIN_PORTALS[portal].path;
  if (/^\/(admin|manager|owner)(?:\/|$)/i.test(pathname)) return LOGIN_PORTALS.MANAGEMENT.path;
  if (/^\/staff(?:\/|$)/i.test(pathname)) return LOGIN_PORTALS.STAFF.path;
  return LOGIN_PORTALS.CUSTOMER.path;
}

export function portalMismatchMessage(portal) {
  return `Tài khoản của bạn không được phép đăng nhập ở cổng ${LOGIN_PORTALS[portal].label}. Vui lòng nhập đúng địa chỉ đăng nhập dành cho vai trò của bạn.`;
}

export function loginPortalError(error, portal) {
  const response = error?.response;
  if (response?.status === 404 && response.data?.code === 'LOGIN_PORTAL_MISMATCH') {
    return response.data.message || portalMismatchMessage(portal);
  }
  return null;
}
