const labels = {
  ADMIN: 'Quản trị viên',
  SUPER_ADMIN: 'Quản trị viên cấp cao',
  OWNER: 'Chủ quán',
  MANAGER: 'Quản lý',
  BARISTA: 'Pha chế',
  CASHIER: 'Thu ngân',
  WAITER: 'Phục vụ',
  CUSTOMER: 'Khách hàng',
  USER: 'Khách hàng',
  STAFF: 'Nhân viên',
};

export function roleLabel(role) {
  const code = String(role ?? '').trim().toUpperCase().replace(/^ROLE_/, '');
  return labels[code] ?? (role || 'Chưa xác định');
}
