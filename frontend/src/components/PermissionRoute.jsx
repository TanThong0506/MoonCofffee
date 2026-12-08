import { useEffect, useState } from 'react';
import { Outlet, useOutletContext } from 'react-router-dom';
import { userApi } from '../api/userApi';
import { readSessionRole, readSessionToken } from '../modules/auth/authSession';
import LoadingState from './LoadingState';
import PermissionDenied from './PermissionDenied';

export default function PermissionRoute({ required, customerOnly = false, children }) {
  const context = useOutletContext();
  const token = readSessionToken();
  const role = readSessionRole(token);
  const needsCheck = Boolean(token) && role !== 'ADMIN' && (!customerOnly || role === 'CUSTOMER');
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (!needsCheck) return;
    let active = true;
    let sequence = 0;
    const refresh = async () => {
      const requestId = ++sequence;
      try {
        const response = await userApi.getProfile();
        if (active && requestId === sequence) {
          setProfile({ token, permissions: response?.permissions ?? [] });
        }
      } catch {
        if (active && requestId === sequence) setProfile({ token, unavailable: true });
      }
    };
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('profileUpdated', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('profileUpdated', refresh);
    };
  }, [token, needsCheck]);

  if (!needsCheck) return children ?? <Outlet context={context} />;
  if (profile?.token !== token) return <LoadingState tone="workspace" message="Đang kiểm tra quyền…" />;
  if (profile.unavailable) return <PermissionDenied message="Không thể kiểm tra quyền truy cập. Vui lòng thử lại." />;
  if (!required.some((code) => profile.permissions.includes(code))) return <PermissionDenied />;
  return children ?? <Outlet context={{ ...context, featurePermissions: profile.permissions }} />;
}
