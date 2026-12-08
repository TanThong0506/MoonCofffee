import { normalizeRole, portalForRole } from './portalAccess';

const sessionKeys = ['token', 'access_token', 'accessToken'];
const profileKeys = ['user_info', 'user', 'userInfo'];

export const readSessionToken = () =>
  sessionKeys.map((key) => localStorage.getItem(key)).find(Boolean);

function tokenClaims(token) {
  try {
    const value = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value), (char) => char.charCodeAt(0))));
  } catch {
    return {};
  }
}

function roleFrom(value) {
  const roles = [value?.role, value?.roleName, value?.role_name, value?.position, value?.userType,
    ...[value?.roles, value?.authorities].flat()];
  return roles.map(normalizeRole).find(portalForRole);
}

function unwrapProfile(value) {
  return ['data', 'result', 'user', 'userInfo', 'staff', 'employee']
    .reduce((profile, key) => profile?.[key] ?? profile, value);
}

export function readSessionRole(token = readSessionToken()) {
  if (!token) return null;
  const claimedRole = roleFrom(tokenClaims(token));
  if (claimedRole) return claimedRole;
  for (const key of profileKeys) {
    try {
      const storedRole = roleFrom(unwrapProfile(JSON.parse(localStorage.getItem(key))));
      if (storedRole) return storedRole;
    } catch { /* Try the next stored profile. */ }
  }
  return null;
}

export function readLoginSession(response) {
  const payload = response?.data ?? response;
  const session = payload?.result ?? payload;
  const token = session?.token ?? session?.accessToken ?? session?.data?.token;
  if (!token) return null;

  const claims = tokenClaims(token);
  const { token: _token, accessToken: _accessToken, ...profile } = unwrapProfile(session);
  const role = roleFrom(claims) ?? roleFrom(session) ?? roleFrom(profile);
  return {
    token, role,
    profile: {
      ...profile, role, roleName: role,
      id: profile.id ?? profile.userId ?? claims.userId ?? claims.id,
      email: profile.email ?? claims.sub,
      permissions: profile.permissions ?? session.permissions ?? claims.permissions ?? [],
    },
  };
}

export function saveLoginSession({ token, profile }) {
  localStorage.setItem('token', token);
  localStorage.setItem('access_token', token);
  localStorage.removeItem('accessToken');
  const info = JSON.stringify(profile);
  profileKeys.forEach((key) => localStorage.setItem(key, info));
}

export function clearSession() {
  for (const key of [...sessionKeys, ...profileKeys]) {
    localStorage.removeItem(key);
  }
  window.dispatchEvent(new Event('authChange'));
}
