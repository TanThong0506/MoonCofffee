

export { resolveWsEndpoint } from '../../../../api/serverUrls';

export const formatTimeShort = (timeStr) => {
  if (!timeStr) return '';
  try {
    const d = new Date(timeStr);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

export { isPaidStatus } from '../../../../api/paymentStatus';

export const CASHIER_ALLOWED_ROLES = [
  'CASHIER',
  'THU_NGAN',
  'ADMIN',
  'MANAGER',
  'OWNER',
  'QUAN_LY',
  'CHU_QUAN',
];

export const APPROVER_ROLES = ['ADMIN', 'MANAGER', 'OWNER', 'QUAN_LY', 'CHU_QUAN'];

