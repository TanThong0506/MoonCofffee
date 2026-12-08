import { DEFAULT_IMAGE as LOCAL_IMAGE } from '../../../../../components/imageDelivery';
import { getMembershipRank, rankLabel } from '../../../../../utils/membership';


export { resolveApiBaseUrl, resolveWsEndpoint } from '../../../../../api/serverUrls';

export const getCurrentReturnUrl = () => {
  if (typeof window === 'undefined') return '';
  const url = new URL(window.location.href);
  for (const key of ['paypalStatus', 'status', 'payment', 'cancel', 'success', 'message', 'reason', 'error', 'orderId', 'bookingId', 'token', 'PayerID']) url.searchParams.delete(key);
  url.hash = '';
  return url.toString();
};

export const unwrapApiData = (res) => {
  if (!res) return null;
  const level1 =
    res.data !== undefined &&
    (typeof res.status === 'number' ||
      res.headers !== undefined ||
      res.config !== undefined)
      ? res.data
      : res;

  if (
    level1 &&
    typeof level1 === 'object' &&
    !Array.isArray(level1) &&
    level1.data !== undefined
  ) {
    return level1.data;
  }
  return level1;
};

export const formatFullDateTime = (dateInput = new Date()) => {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

export const ITEM_STATUS_CONFIG = {
  IN_CART: {
    label: 'Chưa gửi',
    className: 'bg-[#F3ECE1] text-[#6B5E54] border border-[#E6D8C3]',
    step: 0,
  },
  AWAITING_CONFIRMATION: {
    label: 'Chờ phục vụ xác nhận',
    className: 'bg-[#F3ECE1] text-[#73503C] border border-[#E6D8C3]',
    step: 0,
  },
  PENDING: {
    label: 'Chờ pha chế',
    className: 'bg-[#FEF3C7] text-[#B45309] border border-[#FDE68A]',
    step: 1,
  },
  PREPARING: {
    label: 'Đang pha chế',
    className: 'bg-[#FFEDD5] text-[#C2410C] border border-[#FED7AA]',
    step: 2,
  },
  COMPLETED: {
    label: 'Pha xong · Chờ bưng',
    className: 'bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]',
    step: 3,
  },
  READY: { label: 'Pha xong · Chờ bưng', className: 'bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD]', step: 3 },
  SERVED: {
    label: 'Đã bưng',
    className: 'bg-[#DCFCE7] text-[#15803D] border border-[#BBF7D0]',
    step: 4,
  },
  CANCELLED: {
    label: 'Đã hủy',
    className: 'bg-red-50 text-red-600 border border-red-200',
    step: -1,
  },
};

export const PROGRESS_STAGES = [
  { step: 1, label: 'Chờ pha' },
  { step: 2, label: 'Đang pha' },
  { step: 3, label: 'Đã xong' },
  { step: 4, label: 'Phục vụ' },
];

export const DEFAULT_PRODUCT_IMAGE =
  LOCAL_IMAGE;


export const formatTimeHHMM = (dateInput = new Date()) => {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
};

export const getStoredToken = () => {
  if (typeof window === 'undefined') return null;
  return (
    localStorage.getItem('token') ||
    localStorage.getItem('access_token') ||
    localStorage.getItem('accessToken') ||
    localStorage.getItem('authToken') ||
    sessionStorage.getItem('token') ||
    null
  );
};

export const NON_CUSTOMER_ROLES = [
  'ADMIN',
  'MANAGER',
  'OWNER',
  'STAFF',
  'WAITER',
  'BARISTA',
  'CASHIER',
];

export const extractCustomerProfile = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  let target = raw;
  if (target.data && typeof target.data === 'object') target = target.data;
  if (target.result && typeof target.result === 'object') target = target.result;
  if (target.user && typeof target.user === 'object') target = target.user;
  if (target.staff && typeof target.staff === 'object') target = target.staff;
  if (target.employee && typeof target.employee === 'object')
    target = target.employee;

  const roleValue = (
    target.role ||
    target.position ||
    target.roleName ||
    target.userType ||
    ''
  );
  const role = String(roleValue?.name ?? roleValue ?? '').toUpperCase();

  const isStaffOrAdmin = NON_CUSTOMER_ROLES.some((r) => role.includes(r));

  const email = target.email || '';
  const fullName =
    target.fullName ||
    target.name ||
    target.staffName ||
    target.employeeName ||
    target.username ||
    '';
  const phone = target.phone || '';
  const avatar = target.avatar || target.avatarUrl || '';
  const rankName = rankLabel(getMembershipRank(target));
  const loyaltyPoints = Number(target.loyaltyPoints ?? 0);

  if (!email && !fullName && !phone) return null;

  if (isStaffOrAdmin) {
    return {
      isStaffAccount: true,
      fullName: fullName || 'Nhân viên',
      role,
    };
  }

  return {
    isStaffAccount: false,
    email,
    fullName: fullName || 'Thành viên',
    phone,
    avatar,
    rankName,
    loyaltyPoints,
    points: Number(target.points ?? target.loyaltyPoints ?? 0),
  };
};

export const getStoredUserFallback = () => {
  if (typeof window === 'undefined') return null;
  const candidateKeys = ['user_info', 'user', 'userInfo', 'currentUser', 'profile', 'authUser'];
  for (const key of candidateKeys) {
    try {
      const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      const extracted = extractCustomerProfile(parsed);
      if (extracted) return extracted;
    } catch {
      // Bỏ qua lỗi parse JSON
    }
  }
  return null;
};

export const buildToppingsSignature = (toppings = []) => {
  if (!Array.isArray(toppings) || toppings.length === 0) return '';
  return [...toppings]
    .filter((t) => t && t.toppingId != null)
    .map((t) => `${Number(t.toppingId)}:${Number(t.quantity) || 1}`)
    .sort()
    .join('|');
};

export const extractValidToppingsFromProduct = (product) => {
  if (!product || !Array.isArray(product.toppings)) return [];
  return product.toppings
    .filter(
      (t) =>
        t &&
        !t.deletedAt &&
        t.isVisible !== false &&
        t.isAvailable !== false
    )
    .map((t) => ({
      id: t.id,
      name: t.name,
      price: Number(t.price || 0),
      imageUrl: t.imageUrl || null,
      isAvailable: t.isAvailable !== false,
    }))
    .sort((a, b) => a.price - b.price || Number(a.id) - Number(b.id));
};

export const getLocalItemCupUnitPrice = (item) => {
  const base = Number(item?.price || 0);
  if (item?.isCombo || item?.comboId) return base;
  const toppingUnit =
    item?.toppingUnitPrice !== undefined
      ? Number(item.toppingUnitPrice || 0)
      : (item?.toppings || []).reduce(
          (s, t) => s + Number(t.price || 0) * (Number(t.quantity) || 1),
          0
        );
  return base + toppingUnit;
};
