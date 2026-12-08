import { Navigate, Outlet, useLocation } from 'react-router-dom';
import NotFoundForbiddenPage from '../pages/NotFoundForbiddenPage';
import { readSessionRole, readSessionToken } from '../modules/auth/authSession';
import { LOGIN_PORTALS } from '../modules/auth/portalAccess';

export default function ProtectedRoute({ allowedRoles, redirectTo = LOGIN_PORTALS.CUSTOMER.path, resumeAfterLogin = false }) {
  const { pathname, search, hash } = useLocation();
  const token = readSessionToken();

  if (!token) {
    return <Navigate to={redirectTo} replace
      state={resumeAfterLogin ? { returnTo: `${pathname}${search}${hash}` } : undefined} />;
  }

  const role = readSessionRole(token);
  if (role !== 'ADMIN' && !allowedRoles.includes(role)) {
    return <NotFoundForbiddenPage
      message="Địa chỉ này không dành cho vai trò của tài khoản đang đăng nhập." />;
  }

  return <Outlet />;
}
