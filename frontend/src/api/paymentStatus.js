export function isPaidStatus(status) {
  const value = String(status ?? '').toUpperCase();
  return value === 'PAID' || value === 'PAID_ADVANCE';
}
