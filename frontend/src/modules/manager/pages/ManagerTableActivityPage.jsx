import QuantityInput from '../../../components/QuantityInput';
import { cartStockError } from '../../../utils/catalogStock';
import { formatVND as formatMoneyVnd } from '../../../utils/money';
import TablePlan from '../../../components/TablePlan';
import LoadingState from '../../../components/LoadingState';
import StaffInvoiceDialog from '../../staff/pages/shared/StaffInvoiceDialog';
import { isPaidStatus } from '../../../api/paymentStatus';
import { StaffVoucherPicker } from '../../../components/VoucherPickerButton';
import { getApiErrorMessage as extractErrorMessage } from '../../../api/apiErrors';
import { useActionDialog } from '../../../components/ActionDialog';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_IMAGE as LOCAL_IMAGE } from '../../../components/imageDelivery';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import AreaSessionBills from '../../staff/pages/shared/AreaSessionBills';
import {
  waiterApi,
  cashierApi,
  baristaApi,
  staffActivityApi,
  staffBookingApi,
} from '../../../api/staff/staffModulesApi';
import { publicOrderApi } from '../../../api/public/publicOrderApi';
import { publicProductApi } from '../../../api/public/publicProductApi';
import { staffApi } from '../../../api/staff/staffApi';
import BookingCalendar from '../../staff/pages/shared/BookingCalendar';
import { getBookingDay } from '../../staff/pages/shared/bookingCalendarDates';
import StaffPayPalQrModal from '../../staff/pages/shared/StaffPayPalQrModal';
import { useStaffPayment } from '../../staff/pages/shared/useStaffPayment';
import PaidTakeawayOrders from '../../staff/pages/shared/PaidTakeawayOrders';
import { createStaffStompClient } from '../../staff/pages/shared/staffSocket';
import {
  Map as MapIcon,
  Coffee,
  CheckCircle,
  XCircle,
  Calendar,
  
  Bell,
  Plus,
  ShoppingBag,
  ChefHat,
  Receipt,
  RefreshCw,
  Trash2,
  UserCheck,
  Tag,
  Printer,
  X,
  CheckCheck,
  Utensils,
  TrendingUp,
  Search,
  Lock,
  Wifi,
  WifiOff,
  CalendarClock,
  Square,
  CheckSquare,
  Sparkles,
  Clock,
  Users,
  ShieldCheck,
  Phone,
  Mail,
  Crown,
  Briefcase,
} from 'lucide-react';

const DEFAULT_PRODUCT_IMAGE =
  LOCAL_IMAGE;

const normalizeRoleCode = (raw) => {
  const upper = String(raw || '').toUpperCase().replace(/^ROLE_/, '').trim();
  if (upper.includes('OWNER') || upper.includes('CHU_QUAN')) return 'OWNER';
  if (upper.includes('ADMIN')) return 'ADMIN';
  if (upper.includes('MANAGER') || upper.includes('QUAN_LY')) return 'MANAGER';
  if (upper.includes('CASHIER') || upper.includes('THU_NGAN')) return 'CASHIER';
  if (upper.includes('BARISTA') || upper.includes('BARTENDER') || upper.includes('PHA_CHE')) {
    return 'BARISTA';
  }
  if (upper.includes('WAITER') || upper.includes('STAFF') || upper.includes('PHUC_VU')) {
    return 'WAITER';
  }
  return 'MANAGER';
};

const ROLE_UI_META = {
  OWNER: {
    label: 'Chủ quán',
    icon: Crown,
    badgeCls: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  },
  ADMIN: {
    label: 'Quản trị viên',
    icon: ShieldCheck,
    badgeCls: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  },
  MANAGER: {
    label: 'Quản lý',
    icon: Briefcase,
    badgeCls: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  },
  CASHIER: {
    label: 'Thu ngân',
    icon: Receipt,
    badgeCls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  BARISTA: {
    label: 'Pha chế',
    icon: ChefHat,
    badgeCls: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  WAITER: {
    label: 'Phục vụ',
    icon: Utensils,
    badgeCls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
};

const getFallbackStoredUser = () => {
  try {
    const raw = localStorage.getItem('user_info') || localStorage.getItem('user');
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

const getLocalYYYYMMDD = (dateStr) => {
  const d = dateStr ? new Date(dateStr) : new Date();
  if (Number.isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const unwrap = (res) => res?.data?.data ?? res?.data ?? res?.result ?? res;

const extractArray = (res) => {
  const data = unwrap(res);
  return Array.isArray(data) ? data : [];
};


const formatVND = (val) => formatMoneyVnd(Number(val || 0));

const formatTime = (dateStr) => {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const formatDateTime = (dateStr) => {
  if (!dateStr) return '--';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
    2,
    '0'
  )}/${d.getFullYear()} ${formatTime(dateStr)}`;
};


const UNSERVED_STATUSES = ['PENDING', 'PREPARING', 'COMPLETED'];

const getProductSizes = (item) => {
  if (!item) return [];
  const raw = item.sizes || item.productSizes || item.variants || [];
  return Array.isArray(raw) ? raw : [];
};

const normalizeProductItem = (item) => {
  const sizes = getProductSizes(item).map((sz, idx) => ({
    ...sz,
    id: sz.id ?? idx,
    sizeName: sz.sizeName || sz.name || 'Tiêu chuẩn',
    price: Number(sz.price ?? item.price ?? 0),
    isAvailable: sz.isAvailable ?? true,
  }));
  const firstAvailSize = sizes.find((s) => s.isAvailable !== false) || sizes[0];
  return {
    ...item,
    id: item.id ?? item.productId,
    name: item.name || item.productName || 'Sản phẩm',
    price: Number(firstAvailSize?.price ?? item.price ?? 0),
    imageUrl: item.imageUrl || firstAvailSize?.imageUrl || '',
    sizes,
  };
};

const normalizeComboItem = (combo) => {
  const id = combo.comboId ?? combo.id;
  const price = Number(combo.price ?? combo.comboPrice ?? 0);
  const originalPrice = Number(combo.originalPrice ?? 0);
  const comboItems = Array.isArray(combo.comboItems)
    ? combo.comboItems
    : Array.isArray(combo.items)
    ? combo.items
    : [];
  return {
    ...combo,
    id,
    comboId: id,
    name: combo.name || 'Combo ưu đãi',
    price,
    originalPrice,
    discountPercent: Number(combo.discountPercent || 0),
    imageUrl: combo.imageUrl || '',
    comboItems,
  };
};

const TABLE_STATUS_LABEL = {
  EMPTY: {
    text: 'BÀN TRỐNG',
    shortText: 'Bàn trống',
    dot: 'bg-emerald-400',
    pillActive: 'bg-emerald-500/20 border-emerald-400 text-emerald-200 shadow-lg shadow-emerald-500/10',
    badge: 'border-emerald-500/40 text-emerald-300 bg-emerald-500/15',
    cardBorder: 'border-slate-700/90 hover:border-emerald-400/70',
    head: 'bg-emerald-500/10',
    icon: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  OCCUPIED: {
    text: 'ĐANG PHỤC VỤ',
    shortText: 'Đang phục vụ',
    dot: 'bg-rose-400',
    pillActive: 'bg-rose-500/20 border-rose-400 text-rose-200 shadow-lg shadow-rose-500/10',
    badge: 'border-rose-500/40 text-rose-300 bg-rose-500/15',
    cardBorder: 'border-rose-500/35 hover:border-rose-400',
    head: 'bg-rose-500/10',
    icon: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  },
  PAYMENT_REQUESTED: {
    text: 'CHỜ THANH TOÁN',
    shortText: 'Chờ thanh toán',
    dot: 'bg-amber-400',
    pillActive: 'bg-amber-500/20 border-amber-400 text-amber-200 shadow-lg shadow-amber-500/10',
    badge: 'border-amber-400/50 text-amber-200 bg-amber-500/20',
    cardBorder: 'border-amber-500/50 hover:border-amber-400',
    head: 'bg-amber-500/15',
    icon: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
  RESERVED: {
    text: 'ĐÃ ĐẶT TRƯỚC',
    shortText: 'Đã đặt trước',
    dot: 'bg-sky-400',
    pillActive: 'bg-sky-500/20 border-sky-400 text-sky-200 shadow-lg shadow-sky-500/10',
    badge: 'border-sky-500/40 text-sky-300 bg-sky-500/15',
    cardBorder: 'border-sky-500/35 hover:border-sky-400',
    head: 'bg-sky-500/10',
    icon: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  },
  OUT_OF_SERVICE: {
    text: 'NGƯNG PHỤC VỤ',
    shortText: 'Ngưng phục vụ',
    dot: 'bg-slate-400',
    pillActive: 'bg-slate-700/70 border-slate-400 text-slate-100',
    badge: 'border-slate-600 text-slate-300 bg-slate-800',
    cardBorder: 'border-slate-800 opacity-75',
    head: 'bg-slate-800/60',
    icon: 'bg-slate-800 text-slate-400 border-slate-700',
  },
};

const ITEM_STATUS_BADGE = {
  PENDING: { label: 'Chờ pha', cls: 'bg-amber-500/20 text-amber-200 border border-amber-400/40' },
  PREPARING: { label: 'Đang làm', cls: 'bg-sky-500/20 text-sky-200 border border-sky-400/40' },
  COMPLETED: { label: 'Xong • Chờ bưng', cls: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40' },
  SERVED: { label: 'Đã bưng', cls: 'bg-slate-800 text-slate-300 border border-slate-600' },
  IN_CART: { label: 'Khách đang chọn', cls: 'bg-purple-500/20 text-purple-200 border border-purple-400/40' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-rose-500/20 text-rose-300 line-through border border-rose-500/30' },
};

const ROLE_MODES = [
  { id: 'FULL', label: 'Toàn quyền', desc: 'Giám sát & điều phối tất cả phân hệ' },
  { id: 'WAITER', label: 'Phục vụ', desc: 'Sơ đồ bàn, Gọi món, Bưng món & Đặt chỗ' },
  { id: 'CASHIER', label: 'Thu ngân', desc: 'Sơ đồ bàn, Mang về, Đặt chỗ & Thu tiền' },
  { id: 'BARISTA', label: 'Pha chế', desc: 'Quầy pha chế theo Bill & FIFO' },
];

const normalizeTableRecord = (t, fallbackArea = '') => {
  const id = t.id ?? t.tableId;
  const rawStatus = String(t.status || t.tableStatus || 'EMPTY').toUpperCase();
  const status =
    rawStatus === 'IN_USE' || rawStatus === 'SERVED'
      ? 'OCCUPIED'
      : rawStatus === 'BILLING'
      ? 'PAYMENT_REQUESTED'
      : rawStatus;

  const rawItems = Array.isArray(t.items)
    ? t.items
    : Array.isArray(t.orderDetails)
    ? t.orderDetails
    : [];

  const bills = Array.isArray(t.bills)
    ? t.bills.map((b, idx) => ({
        orderId: b.orderId ?? b.id ?? idx,
        source: b.source || 'ORDER_DETAIL',
        orderType: b.orderType || 'DINE_IN',
        waiterId: b.waiterId ?? null,
        waiterName: b.waiterName || null,
        paymentStatus: String(b.paymentStatus || 'UNPAID').toUpperCase(),
        paymentMethod: b.paymentMethod || null,
        originalTotalAmount: Number(b.originalTotalAmount ?? b.totalAmount ?? 0),
        discountAmount: Number(b.discountAmount ?? 0),
        totalAmount: Number(b.totalAmount ?? b.finalAmount ?? 0),
        startTime: b.startTime || null,
        paymentTime: b.paymentTime || null,
        unservedCount: Number(
          b.unservedCount ??
            (Array.isArray(b.items)
              ? b.items.filter((i) => UNSERVED_STATUSES.includes(i.status)).length
              : 0)
        ),
        items: Array.isArray(b.items) ? b.items : [],
      }))
    : [];

  const unpaidBillsCount =
    typeof t.unpaidBillsCount === 'number'
      ? t.unpaidBillsCount
      : bills.filter((b) => !isPaidStatus(b.paymentStatus)).length;

  const unservedItemsCount =
    typeof t.unservedItemsCount === 'number'
      ? t.unservedItemsCount
      : rawItems.filter((i) => UNSERVED_STATUSES.includes(i.status)).length;

  const paidAmount = Number(
    t.paidAmount ??
      bills
        .filter((b) => isPaidStatus(b.paymentStatus))
        .reduce((s, b) => s + Number(b.totalAmount || 0), 0)
  );
  const unpaidAmount = Number(
    t.unpaidAmount ??
      bills
        .filter((b) => !isPaidStatus(b.paymentStatus))
        .reduce((s, b) => s + Number(b.totalAmount || 0), 0)
  );
  const sessionTotalAmount = Number(t.sessionTotalAmount ?? paidAmount + unpaidAmount);

  const earliestStartTime =
    t.startTime ||
    bills
      .map((b) => b.startTime)
      .filter(Boolean)
      .sort((a, b) => new Date(a) - new Date(b))[0] ||
    null;

  const canRelease =
    typeof t.canRelease === 'boolean'
      ? t.canRelease
      : status === 'EMPTY' || (status !== 'RESERVED' && unpaidBillsCount === 0 && unservedItemsCount === 0);

  return {
    ...t,
    id,
    name: t.name || t.tableName || `Bàn ${id}`,
    tableName: t.tableName || t.name || `Bàn ${id}`,
    areaName: t.areaName || fallbackArea,
    status,
    bills,
    items: rawItems,
    earliestStartTime,
    totalBillsCount: Array.isArray(t.bills) ? bills.filter((b) => isPaidStatus(b.paymentStatus)).length : (t.totalBillsCount ?? 0),
    unpaidBillsCount,
    unservedItemsCount,
    paidAmount,
    unpaidAmount,
    sessionTotalAmount,
    totalAmount: Number(t.totalAmount ?? t.totalPrice ?? unpaidAmount ?? 0),
    canRelease,
    releaseBlockReason:
      t.releaseBlockReason ||
      (!canRelease
        ? unpaidBillsCount > 0
          ? `Còn ${unpaidBillsCount} đơn chưa thanh toán.`
          : `Còn ${unservedItemsCount} món chưa bưng ra bàn.`
        : null),
  };
};

export default function ManagerTableActivityPage() {
  // Kế thừa context trực tiếp từ ManagerLayout (<Outlet context={{ user, isOwner, rawRole, hasPermission }} />)
  const outletContext = useOutletContext() || {};
  const location = useLocation();
  const navigate = useNavigate();
  const ask = useActionDialog();
  const storedFallback = useMemo(() => getFallbackStoredUser(), []);

  const currentUser = outletContext.user || storedFallback?.user || storedFallback || {};
  const staffId =
    currentUser?.id ?? currentUser?.userId ?? currentUser?.staffId ?? null;

  const rawRoleSource =
    outletContext.rawRole ||
    (typeof currentUser?.role === 'string'
      ? currentUser.role
      : currentUser?.role?.roleName || currentUser?.roleName) ||
    'MANAGER';

  const normalizedRole = useMemo(() => {
    if (outletContext.isOwner) return 'OWNER';
    return normalizeRoleCode(rawRoleSource);
  }, [outletContext.isOwner, rawRoleSource]);

  const isManagement = ['OWNER', 'ADMIN', 'MANAGER'].includes(normalizedRole);
  const roleMeta = ROLE_UI_META[normalizedRole] || ROLE_UI_META.MANAGER;
  const RoleBadgeIcon = roleMeta.icon;

  // Chế độ giao diện: Quản lý / Chủ quán / Admin mặc định FULL; Nhân viên vào đúng phân hệ
  const [roleMode, setRoleMode] = useState(() =>
    isManagement ? 'FULL' : normalizedRole
  );
  const [activeTab, changeActiveTab] = useState(() =>
    normalizedRole === 'BARISTA' ? 'BARISTA' : 'MAP'
  );
  const setActiveTab = (tab) => tab === 'BOOKINGS'
    ? navigate('/manager/table-activity/bookings')
    : changeActiveTab(tab);

  useEffect(() => {
    if (isManagement && new URLSearchParams(location.search).get('tab') === 'takeaway') setActiveTab('TAKEAWAY');
  }, [isManagement, location.key, location.search]);

  // Đồng bộ lại roleMode khi ManagerLayout cập nhật profile mới từ API
  useEffect(() => {
    if (!isManagement) {
      setRoleMode(normalizedRole);
      if (normalizedRole === 'BARISTA') {
        setActiveTab('BARISTA');
      }
    }
  }, [isManagement, normalizedRole]);

  // Dữ liệu nền từ Staff API
  const [tableMap, setTableMap] = useState({});
  const [bookings, setBookings] = useState([]);
  const [selectedAreaName, setSelectedAreaName] = useState('ALL');
  const [tableStatusFilter, setTableStatusFilter] = useState('ALL');
  const [tableSearchQuery, setTableSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);

  // Filters
  const [showReservedOnly, setShowReservedOnly] = useState(false);
  const [filterDate, setFilterDate] = useState(getLocalYYYYMMDD());

  // Catalog & Khách hàng
  const [products, setProducts] = useState([]);
  const [combos, setCombos] = useState([]);
  const [menuCategories, setMenuCategories] = useState([]);
  const [toppings, setToppings] = useState([]);
  const [customers, setCustomers] = useState([]);

  // Thông báo real-time từ WebSocket + rung chuông
  const [notifications, setNotifications] = useState([]);
  const [showNotifPopover, setShowNotifPopover] = useState(false);
  const [bellBurst, setBellBurst] = useState(false);
  const notifRef = useRef(null);

  // Toast thông báo thao tác
  const [toast, setToast] = useState({ show: false, message: '', type: 'info' });
  const showToast = useCallback((message, type = 'info') => {
    setToast({ show: true, message, type });
    setTimeout(() => {
      setToast((prev) =>
        prev.message === message ? { show: false, message: '', type: 'info' } : prev
      );
    }, 3500);
  }, []);

  // Drawer Chi tiết Bàn
  const [selectedTableId, setSelectedTableId] = useState(null);
  const selectedTableIdRef = useRef(null);
  useEffect(() => {
    selectedTableIdRef.current = selectedTableId;
  }, [selectedTableId]);

  const [tableSession, setTableSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [customerKeyword, setCustomerKeyword] = useState('');
  const [customerSearchResults, setCustomerSearchResults] = useState([]);
  const [checkoutEmailInput, setCheckoutEmailInput] = useState('');

  // Modal Order cho bàn (hỗ trợ Món lẻ + Size + Topping & Combo)
  const [showTableOrderModal, setShowTableOrderModal] = useState(false);
  const [orderTargetTable, setOrderTargetTable] = useState(null);
  const [tableOrderCart, setTableOrderCart] = useState([]);
  const [tableOrderMeta, setTableOrderMeta] = useState({ customerId: '', voucherCode: '' });
  const [menuSearchTerm, setMenuSearchTerm] = useState('');
  const [menuCategoryFilter, setMenuCategoryFilter] = useState('ALL');

  // Sub-modal chọn Size + Topping (dùng chung cho cả Bàn & Mang về)
  const [configTarget, setConfigTarget] = useState('TABLE'); // 'TABLE' | 'TAKEAWAY'
  const [configProduct, setConfigProduct] = useState(null);
  const [configSizeObj, setConfigSizeObj] = useState(null);
  const [configToppings, setConfigToppings] = useState([]);
  const [configQty, setConfigQty] = useState(1);
  const [configNote, setConfigNote] = useState('');

  // Tab Mang về
  const [unpaidTakeaways, setUnpaidTakeaways] = useState([]);
  const [paidTakeaways, setPaidTakeaways] = useState([]);
  const [takeawayLoadError, setTakeawayLoadError] = useState('');
  const queueSequence = useRef(0);
  const createTakeawayInFlight = useRef(false);
  const [isCreatingTakeaway, setIsCreatingTakeaway] = useState(false);
  const [takeawayCart, setTakeawayCart] = useState([]);
  const [takeawaySearch, setTakeawaySearch] = useState('');
  const [takeawayForm, setTakeawayForm] = useState({
    orderType: 'TAKEAWAY',
    customerId: '',
    customerName: '',
    customerPhone: '',
    note: '',
  });

  // Tab Pha chế (BILLS | ITEMS)
  const [baristaMode, setBaristaMode] = useState('BILLS');
  const [baristaFilter, setBaristaFilter] = useState('ACTIVE');
  const [baristaItems, setBaristaItems] = useState([]);
  const [baristaBills, setBaristaBills] = useState([]);

  // Tab Đặt bàn (Đồng bộ staffBookingApi)
  const [showCreateBookingModal, setShowCreateBookingModal] = useState(false);
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingDateFilter, setBookingDateFilter] = useState(getBookingDay);
  const [bookingLoadError, setBookingLoadError] = useState('');
  const bookingLoadSequence = useRef(0);
  const [bookingTableOverrides, setBookingTableOverrides] = useState({});
  const [bookingForm, setBookingForm] = useState({
    customerId: '',
    customerName: '',
    customerPhone: '',
    customerEmail: '',
    tableId: '',
    bookingTime: '',
    expectedEndTime: '',
    numberOfPeople: 2,
    note: '',
    voucherCode: '',
    autoApprove: true,
  });

  // Tab Thu ngân (danh sách hóa đơn đã thanh toán)
  const [paidHistory, setPaidHistory] = useState([]);
  const [historyPaymentFilter, setHistoryPaymentFilter] = useState('ALL');

  // Modal Hóa đơn
  const [invoiceModal, setInvoiceModal] = useState(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setShowNotifPopover(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // =========================================================================
  // CHUYỂN ĐỔI CHẾ ĐỘ VAI TRÒ
  // =========================================================================
  const allowedTabs = useMemo(() => {
    if (roleMode === 'WAITER') return ['MAP', 'BOOKINGS'];
    if (roleMode === 'CASHIER') return ['MAP', 'TAKEAWAY', 'BOOKINGS', 'CASHIER'];
    if (roleMode === 'BARISTA') return ['BARISTA'];
    return ['MAP', 'TAKEAWAY', 'BARISTA', 'BOOKINGS', 'CASHIER'];
  }, [roleMode]);

  const handleSwitchRoleMode = (nextMode) => {
    setRoleMode(nextMode);
    if (nextMode === 'BARISTA') {
      setActiveTab('BARISTA');
    } else if (nextMode === 'WAITER' && !['MAP', 'BOOKINGS'].includes(activeTab)) {
      setActiveTab('MAP');
    } else if (
      nextMode === 'CASHIER' &&
      !['MAP', 'TAKEAWAY', 'BOOKINGS', 'CASHIER'].includes(activeTab)
    ) {
      setActiveTab('MAP');
    }
  };

  // =========================================================================
  // FETCH DỮ LIỆU ĐỒNG BỘ VỚI STAFF MODULES API & STAFF BOOKING API
  // =========================================================================
  const loadBookingsAndMap = useCallback(
    async () => {
      if (!staffId) return;
      const seq = ++bookingLoadSequence.current;
      const mapFetcher =
        roleMode === 'CASHIER'
          ? cashierApi.getTableMap(staffId)
          : waiterApi.getTableMap(staffId);

      const [bookingRes, mapRes] = await Promise.allSettled([
        staffBookingApi.getBookings(staffId),
        mapFetcher,
      ]);
      if (seq !== bookingLoadSequence.current) return;

      setBookingLoadError(bookingRes.status === 'rejected' ? extractErrorMessage(bookingRes.reason, 'Không tải được lịch đặt bàn.') : '');
      if (bookingRes.status === 'fulfilled') setBookings(extractArray(bookingRes.value));
      if (mapRes.status !== 'fulfilled') return;
      const mData = unwrap(mapRes.value);

      const normalizedMap = {};
      if (Array.isArray(mData)) {
        mData.forEach((area, idx) => {
          const aName = area.areaName || area.name || `Khu vực ${idx + 1}`;
          const list = area.tables || area.tableList || [];
          normalizedMap[aName] = Array.isArray(list)
            ? list.map((t) => normalizeTableRecord(t, aName))
            : [];
        });
      } else if (mData && typeof mData === 'object') {
        Object.entries(mData).forEach(([areaName, list]) => {
          normalizedMap[areaName] = Array.isArray(list)
            ? list.map((t) => normalizeTableRecord(t, areaName))
            : [];
        });
      }
      setTableMap(normalizedMap);
    },
    [roleMode, staffId]
  );

  const loadOperationalQueues = useCallback(async () => {
    const seq = ++queueSequence.current;
    const [takeaway, items, bills, history] = await Promise.allSettled([
      staffActivityApi.getTakeawayOrders(),
      baristaApi.getPendingOrders(staffId),
      baristaApi.getPendingBills(staffId),
      cashierApi.getDailyInvoices({ date: filterDate, cashierId: staffId }),
    ]);
    if (seq !== queueSequence.current) return;

    if (takeaway.status === 'fulfilled') {
      const orders = extractArray(takeaway.value);
      setUnpaidTakeaways(orders.filter((order) => !isPaidStatus(order.paymentStatus)));
      setPaidTakeaways(orders.filter((order) => isPaidStatus(order.paymentStatus) && order.status !== 'COMPLETED'));
      setTakeawayLoadError('');
    } else {
      setTakeawayLoadError(extractErrorMessage(takeaway.reason, 'Không tải được đơn mang về.'));
    }
    if (items.status === 'fulfilled') setBaristaItems(extractArray(items.value));
    if (bills.status === 'fulfilled') setBaristaBills(extractArray(bills.value));
    if (history.status === 'fulfilled') {
      setPaidHistory(extractArray(history.value).filter((invoice) => isPaidStatus(invoice.paymentStatus)));
    }
  }, [filterDate, staffId]);

  const staffPayment = useStaffPayment({
    showToast,
    onPaid: (invoice) => {
      setInvoiceModal(invoice);
      showToast(`Đã thanh toán hóa đơn #${invoice.orderId}!`, 'success');
    },
    onRefresh: loadOperationalQueues,
  });

  const loadTableSession = useCallback(
    async (tableId, silent = false) => {
      if (!tableId) return;
      if (!silent) setSessionLoading(true);
      try {
        const res =
          roleMode === 'CASHIER'
            ? await cashierApi.getTableOrder(tableId, staffId)
            : await waiterApi.getTableDetail(tableId, staffId);
        const detail = unwrap(res);
        if (detail && typeof detail === 'object') {
          const normalized = normalizeTableRecord(detail);
          setTableSession(normalized);
          setCheckoutEmailInput(normalized.customerEmail || '');

        }
      } catch (e) {
        if (!silent) {
          console.error('Lỗi tải phiên bàn:', e);
        }
      } finally {
        if (!silent) setSessionLoading(false);
      }
    },
    [roleMode, staffId]
  );

  const loadCatalog = useCallback(async () => {
    try {
      const [menuRes, combosRes, custRes] = await Promise.all([
        publicProductApi.getAllProducts(false).catch(() => null),
        typeof publicProductApi.getActiveCombos === 'function'
          ? publicProductApi.getActiveCombos().catch(() => null)
          : Promise.resolve(null),
        typeof staffApi?.getCustomers === 'function'
          ? staffApi.getCustomers().catch(() => null)
          : Promise.resolve(null),
      ]);

      const rawProducts = extractArray(menuRes);
      const validProducts = rawProducts
        .filter((x) => !x.deletedAt)
        .map(normalizeProductItem);

      const rawCombos = extractArray(combosRes);
      const validCombos = rawCombos
        .filter((x) => !x.deletedAt)
        .map(normalizeComboItem);

      const catMap = new Map();
      validProducts.forEach((p) => {
        if (Array.isArray(p.categories)) {
          p.categories.forEach((c) => {
            if (c && c.id) catMap.set(c.id, c.name);
          });
        } else if (p.category && p.category.id) {
          catMap.set(p.category.id, p.category.name);
        }
      });
      const dynamicCats = [];
      catMap.forEach((name, id) => dynamicCats.push({ id, name }));

      const toppingMap = new Map();
      validProducts.forEach((p) => {
        const list = p.toppings || p.availableToppings || [];
        if (Array.isArray(list)) {
          list.forEach((tp) => {
            const id = tp.id ?? tp.toppingId;
            if (id != null && !toppingMap.has(id)) {
              toppingMap.set(id, {
                id,
                name: tp.name || tp.toppingName,
                price: Number(tp.price || 0),
                isAvailable: tp.isAvailable !== false,
              });
            }
          });
        }
      });

      setProducts(validProducts);
      setCombos(validCombos);
      setMenuCategories(dynamicCats);
      setToppings(Array.from(toppingMap.values()));
      setCustomers(extractArray(custRes));
    } catch (err) {
      console.error('Lỗi tải thực đơn:', err);
    }
  }, []);

  useEffect(() => {
    const fetchInitialData = async () => {
      setLoading(true);
      try {
        await Promise.all([loadBookingsAndMap(), loadOperationalQueues(), loadCatalog()]);
      } finally {
        setLoading(false);
      }
    };
    fetchInitialData();
  }, [loadBookingsAndMap, loadOperationalQueues, loadCatalog]);

  const loadCashierTabData = useCallback(async () => {
    if (activeTab !== 'CASHIER') return;
    try {
      const history = await cashierApi.getDailyInvoices({ date: filterDate });
      setPaidHistory(extractArray(history).filter((invoice) => isPaidStatus(invoice.paymentStatus)));
    } catch (e) {
      console.error('Lỗi tải dữ liệu thu ngân:', e);
    }
  }, [activeTab, filterDate]);

  useEffect(() => {
    loadCashierTabData();
  }, [loadCashierTabData]);

  useEffect(() => {
    const kw = customerKeyword.trim();
    if (kw.length < 2) {
      setCustomerSearchResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await publicOrderApi.searchCustomers(kw);
        setCustomerSearchResults(extractArray(res));
      } catch {
        setCustomerSearchResults([]);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [customerKeyword]);

  // WebSocket STOMP Real-time đồng bộ 4 kênh (Waiter + Cashier + Barista + Bookings)
  useEffect(() => {
    if (!staffId) return;
    let stompClient = null;
    const seen = new Map();

    const pushNotif = (data) => {
      if (!data?.message || data.type === 'ITEM_SERVED' || data.type === 'COMBO_SUB_ITEM_UPDATED') {
        return;
      }
      const key = [data.type, data.bookingId, data.tableId, data.orderId, data.itemId, data.message].join('|');
      const now = Date.now();
      if (now - (seen.get(key) || 0) < 1500) return;
      seen.set(key, now);
      if (seen.size > 200) seen.delete(seen.keys().next().value);
      const item = {
        id: Date.now() + Math.random(),
        type: data.type || 'INFO',
        tableId: data.tableId || null,
        orderId: data.orderId || null,
        message: data.message,
        time: formatTime(new Date().toISOString()),
      };
      setNotifications((prev) => [item, ...prev].slice(0, 30));
      setBellBurst(true);
      setTimeout(() => setBellBurst(false), 3200);
      showToast(item.message, 'info');
    };

    const syncAll = (tableIdFromMsg = null, dataType = '') => {
      loadBookingsAndMap();
      loadOperationalQueues();
      if (
        String(dataType).includes('MENU') ||
        String(dataType).includes('PRODUCT') ||
        String(dataType).includes('COMBO')
      ) {
        loadCatalog();
      }
      const activeDrawerTableId = selectedTableIdRef.current;
      if (activeDrawerTableId && (!tableIdFromMsg || activeDrawerTableId === tableIdFromMsg)) {
        loadTableSession(activeDrawerTableId, true);
      }
    };

    try {
      stompClient = createStaffStompClient({
        onConnect: () => {
          setWsConnected(true);
          syncAll();

          stompClient.subscribe('/topic/waiters', (msg) => {
            if (!msg?.body) return;
            try {
              const data = JSON.parse(msg.body);
              if (data.bookingCalendarEvent) return;
              if (
                data.type === 'TABLE_RELEASED' &&
                selectedTableIdRef.current === data.tableId
              ) {
                setSelectedTableId(null);
                setTableSession(null);
              }
              pushNotif(data);
              syncAll(data.tableId, data.type);
            } catch {
              syncAll();
            }
          });

          stompClient.subscribe('/topic/cashiers', (msg) => {
            if (!msg?.body) return;
            try {
              const data = JSON.parse(msg.body);
              if (data.bookingCalendarEvent) return;
              pushNotif(data);
              syncAll(data.tableId, data.type);
            } catch {
              syncAll();
            }
          });

          stompClient.subscribe('/topic/bookings', (msg) => {
            if (!msg?.body) {
              syncAll();
              return;
            }
            try {
              const data = JSON.parse(msg.body);
              pushNotif(data);
              syncAll(data.tableId, data.type);
            } catch {
              syncAll();
            }
          });

          stompClient.subscribe('/topic/bartender', (msg) => {
            if (!msg?.body) return;
            try {
              const data = JSON.parse(msg.body);
              syncAll(data.tableId, data.type);
            } catch {
              syncAll();
            }
          });
        },
        onDisconnect: () => setWsConnected(false),
        onWebSocketClose: () => setWsConnected(false),
        onStompError: () => setWsConnected(false),
        onWebSocketError: () => setWsConnected(false),
      });
      stompClient.activate();
    } catch {
      setWsConnected(false);
    }

    return () => {
      setWsConnected(false);
      if (stompClient) {
        try {
          stompClient.deactivate();
        } catch {
          // ignore
        }
      }
    };
  }, [staffId, loadBookingsAndMap, loadOperationalQueues, loadTableSession, loadCatalog, showToast]);

  // Fallback polling định kỳ 15s
  useEffect(() => {
    const timer = setInterval(() => {
      loadBookingsAndMap();
      loadOperationalQueues();
      if (selectedTableIdRef.current) {
        loadTableSession(selectedTableIdRef.current, true);
      }
      if (activeTab === 'CASHIER') {
        loadCashierTabData();
      }
    }, 15000);
    return () => clearInterval(timer);
  }, [activeTab, loadBookingsAndMap, loadOperationalQueues, loadTableSession, loadCashierTabData]);

  // =========================================================================
  // COMPUTED & HELPERS
  // =========================================================================
  const areaNames = useMemo(() => Object.keys(tableMap), [tableMap]);

  useEffect(() => {
    if (selectedAreaName !== 'ALL' && areaNames.length > 0 && !areaNames.includes(selectedAreaName)) {
      setSelectedAreaName(areaNames[0]);
    }
  }, [areaNames, selectedAreaName]);

  const allTablesFlat = useMemo(() => {
    return Object.entries(tableMap).flatMap(([areaName, list]) =>
      (Array.isArray(list) ? list : []).map((t) => normalizeTableRecord(t, areaName))
    );
  }, [tableMap]);

  const shopPulse = useMemo(() => {
    const total = allTablesFlat.length;
    const empty = allTablesFlat.filter((t) => t.status === 'EMPTY').length;
    const occupied = allTablesFlat.filter((t) => t.status === 'OCCUPIED').length;
    const payReq = allTablesFlat.filter((t) => t.status === 'PAYMENT_REQUESTED').length;
    const outOfService = allTablesFlat.filter((t) => t.status === 'OUT_OF_SERVICE').length;
    const usable = Math.max(1, total - outOfService);
    const active = occupied + payReq;
    const occupancyPct = total > 0 ? Math.round((active * 100) / usable) : 0;
    const unpaidOnTables = allTablesFlat.reduce(
      (sum, t) => sum + Number(t.unpaidAmount || t.sessionTotalAmount || 0),
      0
    );
    const baristaActiveCount = baristaItems.filter(
      (i) => i.status === 'PENDING' || i.status === 'PREPARING'
    ).length;

    return {
      total,
      empty,
      occupied,
      payReq,
      active,
      occupancyPct,
      unpaidOnTables,
      baristaActiveCount,
    };
  }, [allTablesFlat, baristaItems]);

  const emptyTables = useMemo(() => allTablesFlat.filter((t) => t.status === 'EMPTY'), [allTablesFlat]);

  const getBookingsForTable = useCallback(
    (tableId) => {
      return bookings
        .filter((b) => {
          if (b.status === 'REJECTED' || b.status === 'CANCELLED') return false;
          const bTableId = b.tableId ?? b.table?.id;
          if (bTableId !== tableId) return false;
          const bDate = getLocalYYYYMMDD(b.bookingTime);
          return bDate === filterDate;
        })
        .sort((a, b) => new Date(a.bookingTime) - new Date(b.bookingTime));
    },
    [bookings, filterDate]
  );

  const areaMergedTables = useMemo(() => {
    if (selectedAreaName === 'ALL') return allTablesFlat;
    const list = tableMap[selectedAreaName] || [];
    return list.map((t) => normalizeTableRecord(t, selectedAreaName));
  }, [selectedAreaName, allTablesFlat, tableMap]);

  const tableStatusCounts = useMemo(() => {
    const counts = {
      ALL: areaMergedTables.length,
      EMPTY: 0,
      OCCUPIED: 0,
      PAYMENT_REQUESTED: 0,
      RESERVED: 0,
      OUT_OF_SERVICE: 0,
    };
    areaMergedTables.forEach((t) => {
      const st = t.status || 'EMPTY';
      if (counts[st] !== undefined) counts[st] += 1;
    });
    return counts;
  }, [areaMergedTables]);

  const displayedTables = useMemo(() => {
    const kw = tableSearchQuery.trim().toLowerCase();
    return areaMergedTables.filter((table) => {
      if (tableStatusFilter !== 'ALL' && table.status !== tableStatusFilter) return false;
      if (showReservedOnly && getBookingsForTable(table.id).length === 0) return false;
      if (kw) {
        const matchName = String(table.tableName || '').toLowerCase().includes(kw);
        const matchArea = String(table.areaName || '').toLowerCase().includes(kw);
        const matchCustomer = String(table.customerName || '').toLowerCase().includes(kw);
        const matchWaiter = String(table.waiterName || '').toLowerCase().includes(kw);
        if (!matchName && !matchArea && !matchCustomer && !matchWaiter) return false;
      }
      return true;
    });
  }, [areaMergedTables, tableStatusFilter, showReservedOnly, tableSearchQuery, getBookingsForTable]);

  const pendingBookingsCount = useMemo(
    () => bookings.filter((b) => String(b.status || '').toUpperCase() === 'PENDING').length,
    [bookings]
  );

  const filteredBookingsList = useMemo(() => {
    return bookings.filter((b) => {
      const bid = b.bookingId ?? b.id;
      if (!bid) return false;
      if (bookingStatusFilter !== 'ALL' && String(b.status || '').toUpperCase() !== bookingStatusFilter) {
        return false;
      }
      if (getBookingDay(b.bookingTime ?? null) !== bookingDateFilter) {
        return false;
      }
      return true;
    });
  }, [bookings, bookingStatusFilter, bookingDateFilter]);

  const filteredBaristaItems = useMemo(() => {
    return baristaItems.filter((it) => {
      if (baristaFilter === 'ACTIVE') return it.status === 'PENDING' || it.status === 'PREPARING';
      if (baristaFilter === 'ALL') return true;
      return it.status === baristaFilter;
    });
  }, [baristaItems, baristaFilter]);

  const filteredBaristaBills = useMemo(() => {
    return baristaBills
      .map((bill) => {
        const items = Array.isArray(bill.items) ? bill.items : [];
        const matched = items.filter((it) => {
          if (baristaFilter === 'ACTIVE') return it.status === 'PENDING' || it.status === 'PREPARING';
          if (baristaFilter === 'ALL') return true;
          return it.status === baristaFilter;
        });
        return { ...bill, filteredItems: matched };
      })
      .filter((b) => b.filteredItems.length > 0);
  }, [baristaBills, baristaFilter]);

  const filteredPaidHistory = useMemo(() => {
    if (historyPaymentFilter === 'ALL') return paidHistory;
    return paidHistory.filter(
      (inv) => String(inv.paymentMethod || 'CASH').toUpperCase() === historyPaymentFilter
    );
  }, [paidHistory, historyPaymentFilter]);

  const mapCartItemToPayload = (c) => ({
    productId: c.isCombo ? null : c.id,
    comboId: c.isCombo ? c.id : null,
    isCombo: Boolean(c.isCombo),
    sizeName: c.isCombo ? 'Combo' : c.sizeName || 'Tiêu chuẩn',
    price: Number(c.unitPrice || c.price || 0),
    quantity: c.quantity,
    note: c.note || null,
    toppings: c.isCombo
      ? []
      : (c.toppings || []).map((t) => ({
          toppingId: t.toppingId ?? t.id,
          quantity: t.quantity || 1,
        })),
  });

  const isComboSelectable = useCallback(
    (combo) => {
      if (combo.isAvailable === false || combo.isVisible === false || combo.effectiveAvailable === false || combo.availableQuantity === 0) {
        return false;
      }
      if (Array.isArray(combo.comboItems) && combo.comboItems.length > 0 && products.length > 0) {
        return combo.comboItems.every((ci) => {
          const pId = ci.productId ?? ci.id;
          if (!pId) return true;
          const prod = products.find((p) => String(p.id) === String(pId));
          if (!prod) return true;
          if (prod.isAvailable === false) return false;
          if (ci.sizeName && Array.isArray(prod.sizes) && prod.sizes.length > 0) {
            const sz = prod.sizes.find(
              (s) => String(s.sizeName).toLowerCase() === String(ci.sizeName).toLowerCase()
            );
            if (sz && sz.isAvailable === false) return false;
          }
          return true;
        });
      }
      return true;
    },
    [products]
  );

  // =========================================================================
  // HANDLERS: BOOKING (STAFF BOOKING API)
  // =========================================================================
  const handleUpdateBooking = async (bookingId, action) => {
    const targetBooking = bookings.find((b) => (b.bookingId ?? b.id) === bookingId);
    const overrideTableId = bookingTableOverrides[bookingId]
      ? Number(bookingTableOverrides[bookingId])
      : null;

    if (action === 'check-in' && !targetBooking?.tableId && !overrideTableId) {
      showToast('Vui lòng chọn bàn trống cho khách check-in!', 'error');
      return;
    }

    let rejectReason = '';
    if (action === 'approve') {
      if (!(await ask({ title: `Xác nhận duyệt đặt bàn #${bookingId}?` }))) return;
    } else if (action === 'reject') {
      const input = await ask({ title: 'Từ chối đặt bàn', field: 'Lý do từ chối (không bắt buộc)', multiline: true, maxLength: 250, confirmLabel: 'Từ chối', danger: true });
      if (input === null) return;
      rejectReason = input.trim();
    } else if (action === 'approve-cancel') {
      if (!(await ask({ title: `Xác nhận hủy lịch đặt bàn #${bookingId}?` }))) return;
    }

    setProcessingId(bookingId);
    try {
      if (action === 'approve') {
        await staffBookingApi.approveBooking(bookingId, staffId);
        showToast(`Đã duyệt đặt bàn #${bookingId}!`, 'success');
      } else if (action === 'reject') {
        await staffBookingApi.rejectBooking(bookingId, rejectReason, staffId);
        showToast(`Đã từ chối đặt bàn #${bookingId}.`, 'info');
      } else if (action === 'check-in') {
        await staffBookingApi.checkInBooking(bookingId, staffId, overrideTableId);
        setBookingTableOverrides((prev) => {
          const next = { ...prev };
          delete next[bookingId];
          return next;
        });
        showToast(`Đã check-in khách đặt bàn #${bookingId}!`, 'success');
      } else if (action === 'approve-cancel') {
        await staffBookingApi.approveCancellation(bookingId, staffId);
        showToast(`Đã hủy lịch đặt bàn #${bookingId}.`, 'success');
      }
      await loadBookingsAndMap();
    } catch (error) {
      showToast(extractErrorMessage(error, 'Có lỗi xảy ra khi xử lý đặt bàn!'), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleCreateBooking = async () => {
    if (!bookingForm.bookingTime) return showToast('Vui lòng chọn thời gian khách hẹn đến!', 'error');
    if (!bookingForm.customerId && !bookingForm.customerPhone.trim()) {
      return showToast('Vui lòng chọn tài khoản khách hàng hoặc nhập SĐT!', 'error');
    }
    try {
      const payload = {
        customerId: bookingForm.customerId ? Number(bookingForm.customerId) : null,
        customerName: bookingForm.customerName.trim() || null,
        customerPhone: bookingForm.customerPhone.trim() || null,
        customerEmail: bookingForm.customerEmail.trim() || null,
        tableId: bookingForm.tableId ? Number(bookingForm.tableId) : null,
        bookingTime: bookingForm.bookingTime,
        expectedEndTime: bookingForm.expectedEndTime || null,
        numberOfPeople: Number(bookingForm.numberOfPeople || 2),
        note: bookingForm.note.trim() || null,
        voucherCode: bookingForm.voucherCode.trim() || null,
        autoApprove: bookingForm.autoApprove,
        items: [],
      };

      const res = await staffBookingApi.createBooking(payload, staffId);
      const created = unwrap(res);
      const createdId = created?.bookingId ?? created?.id;
      if (bookingForm.autoApprove && createdId) {
        await staffBookingApi.approveBooking(createdId, staffId).catch(() => null);
      }

      setShowCreateBookingModal(false);
      setBookingDateFilter(getBookingDay(created.bookingTime || payload.bookingTime));
      setBookingStatusFilter('ALL');
      setActiveTab('BOOKINGS');
      setBookingForm({
        customerId: '',
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        tableId: '',
        bookingTime: '',
        expectedEndTime: '',
        numberOfPeople: 2,
        note: '',
        voucherCode: '',
        autoApprove: true,
      });
      showToast('Đã tạo lịch đặt bàn thành công!', 'success');
      await loadBookingsAndMap();
    } catch (e) {
      showToast(extractErrorMessage(e, 'Không thể tạo lịch đặt bàn!'), 'error');
    }
  };

  // =========================================================================
  // HANDLERS: BÀN, ORDER MÓN / COMBO, BƯNG MÓN, THANH TOÁN
  // =========================================================================
  const openTableDrawer = (tableId) => {
    navigate(`/manager/table-activity/tables/${tableId}`);
  };

  const openOrderModalForTable = (table) => {
    loadCatalog();
    setOrderTargetTable({
      id: table.id,
      tableName: table.tableName || table.name,
      areaName: table.areaName || '',
      status: table.status || 'EMPTY',
      customerId: table.customerId || '',
      voucherCode: table.voucherCode || '',
    });
    setTableOrderCart([]);
    setTableOrderMeta({
      customerId: table.customerId ? String(table.customerId) : '',
      voucherCode: table.voucherCode || '',
    });
    setMenuSearchTerm('');
    setMenuCategoryFilter('ALL');
    setShowTableOrderModal(true);
  };

  const handleCardClick = (table) => openTableDrawer(table.id);

  const openProductConfig = (product, target = 'TABLE') => {
    const sizes = getProductSizes(product);
    const defaultSize = sizes.find((s) => s.isAvailable !== false) || sizes[0] || null;
    setConfigTarget(target);
    setConfigProduct(product);
    setConfigSizeObj(defaultSize);
    setConfigToppings([]);
    setConfigQty(1);
    setConfigNote('');
  };

  const saveDraftCart = (target, update, checkStock = true) => {
    const isTakeaway = target === 'TAKEAWAY';
    const updated = update(isTakeaway ? takeawayCart : tableOrderCart);
    const stockError = checkStock ? cartStockError(updated, products, combos) : '';
    if (stockError) {
      showToast(stockError, 'error');
      return false;
    }
    (isTakeaway ? setTakeawayCart : setTableOrderCart)(updated);
    return true;
  };

  const changeDraftQuantity = (target, index, quantity, previous) => {
    saveDraftCart(target, (cart) => cart.map((item, position) => position === index
      ? { ...item, quantity } : item).filter((item) => item.quantity > 0), quantity > previous);
  };

  const addProductToCart = (
    product,
    sizeObj = null,
    chosenToppings = [],
    qty = 1,
    note = '',
    target = 'TABLE'
  ) => {
    const sizeName = sizeObj ? sizeObj.sizeName || sizeObj.name : 'Tiêu chuẩn';
    const basePrice = Number(sizeObj ? sizeObj.price : product.price || 0);
    const toppingPrice = chosenToppings.reduce((s, t) => s + Number(t.price || 0), 0);
    const unitPrice = basePrice + toppingPrice;
    const toppingKey = chosenToppings
      .map((t) => t.toppingId ?? t.id)
      .sort()
      .join(',');

    const updater = (prev) => {
      const idx = prev.findIndex(
        (i) =>
          !i.isCombo &&
          i.id === product.id &&
          i.sizeName === sizeName &&
          (i.toppingKey || '') === toppingKey &&
          (i.note || '') === (note || '')
      );
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [
        ...prev,
        {
          isCombo: false,
          id: product.id,
          name: product.name,
          sizeName,
          unitPrice,
          toppings: chosenToppings,
          toppingKey,
          quantity: qty,
          note,
        },
      ];
    };

    if (!saveDraftCart(target, updater)) return;
    setConfigProduct(null);
    setConfigToppings([]);
  };

  const addComboToCart = (combo, qty = 1, target = 'TABLE') => {
    if (!isComboSelectable(combo) || (combo.availableQuantity != null && qty > combo.availableQuantity)) {
      showToast('Combo không khả dụng hoặc không đủ số lượng.', 'error');
      return;
    }
    const comboId = combo.comboId ?? combo.id;
    const unitPrice = Number(combo.price ?? combo.comboPrice ?? 0);
    const updater = (prev) => {
      const idx = prev.findIndex((i) => i.isCombo && i.id === comboId);
      if (idx > -1) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [
        ...prev,
        {
          isCombo: true,
          id: comboId,
          name: combo.name,
          sizeName: 'Combo',
          unitPrice,
          toppings: [],
          toppingKey: '',
          quantity: qty,
          note: '',
        },
      ];
    };

    saveDraftCart(target, updater);
  };

  const handleSubmitTableOrder = async () => {
    const targetId = orderTargetTable?.id || selectedTableId;
    if (!targetId || tableOrderCart.length === 0) return;
    const stockError = cartStockError(tableOrderCart, products, combos);
    if (stockError) return showToast(stockError, 'error');

    const selectedCust = customers.find((c) => String(c.id) === String(tableOrderMeta.customerId));
    try {
      await waiterApi.orderForTable(
        targetId,
        {
          tableId: targetId,
          orderType: 'DINE_IN',
          customerId: tableOrderMeta.customerId ? Number(tableOrderMeta.customerId) : null,
          customerEmail: selectedCust?.email || null,
          voucherCode: tableOrderMeta.voucherCode.trim() || null,
          items: tableOrderCart.map(mapCartItemToPayload),
        },
        staffId
      );
      setTableOrderCart([]);
      setShowTableOrderModal(false);
      setOrderTargetTable(null);
      showToast('Đã gửi đơn gọi món xuống quầy Pha chế!', 'success');

      await Promise.all([
        loadBookingsAndMap(),
        loadOperationalQueues(),
        ...(selectedTableId === targetId ? [loadTableSession(targetId, true)] : []),
      ]);
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi khi gửi đơn gọi món!'), 'error');
    }
  };

  const handleAssignCustomer = async (customer) => {
    if (!selectedTableId || !customer?.id) return;
    try {
      await publicOrderApi.assignCustomerToTable(selectedTableId, customer.id);
      setCustomerKeyword('');
      setCustomerSearchResults([]);
      showToast(`Đã gán khách "${customer.fullName || customer.email}" vào bàn!`, 'success');
      await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
    } catch (e) {
      showToast(
        extractErrorMessage(e, 'Bàn cần có đơn đang hoạt động để gán khách hàng!'),
        'error'
      );
    }
  };

  const handleApplyVoucher = async (bill, code) => {
    if (!selectedTableId) return;
    try {
      await staffActivityApi.applyVoucher(bill.orderId, bill.source, code);
      showToast(`Đã áp dụng mã giảm giá ${code}!`, 'success');
      await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
    } catch (error) {
      showToast(extractErrorMessage(error, 'Mã voucher không hợp lệ hoặc chưa đạt điều kiện.'), 'error');
    }
  };

  const handleServeItem = async (itemId, source) => {
    try {
      await waiterApi.serveItem(itemId, source || null, staffId);
      showToast('Đã xác nhận bưng món ra bàn!', 'success');
      if (selectedTableId) {
        await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
      }
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi cập nhật bưng món!'), 'error');
    }
  };

  const handleServeAllItems = async () => {
    if (!selectedTableId || !tableSession) return;
    const readyItems = (tableSession.items || []).filter((it) => it.status === 'COMPLETED');
    if (readyItems.length === 0) return;
    try {
      await Promise.all(
        readyItems.map((it) =>
          waiterApi.serveItem(it.itemId || it.id, it.source || null, staffId)
        )
      );
      showToast(`Đã xác nhận bưng toàn bộ ${readyItems.length} món!`, 'success');
      await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi xác nhận bưng tất cả món!'), 'error');
    }
  };

  const handleCancelPendingItem = async (item) => {
    const itemId = item.itemId || item.id;
    if (!(await ask({ title: `Xác nhận xóa món "${item.productName}" khỏi đơn?` }))) return;
    try {
      await publicOrderApi.cancelOrderItem(itemId);
      showToast(`Đã xóa món "${item.productName}"!`, 'success');
      if (selectedTableId) {
        await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
      }
    } catch (e) {
      showToast(extractErrorMessage(e, 'Không thể xóa món này!'), 'error');
    }
  };

  const handleRequestTablePayment = async () => {
    if (!selectedTableId || !tableSession) return;
    const unpaidBill = (tableSession.bills || []).find((b) => !isPaidStatus(b.paymentStatus));
    const orderId = unpaidBill?.orderId || tableSession.activeOrderId || 0;
    try {
      await waiterApi.requestPayment(selectedTableId, orderId, staffId);
      showToast('Đã gửi yêu cầu tính tiền sang quầy Thu ngân!', 'success');
      await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi gửi yêu cầu tính tiền!'), 'error');
    }
  };

  const handleApproveTableInvoice = async () => {
    if (!selectedTableId || !tableSession) return;
    const unpaidBill = (tableSession.bills || []).find((b) => !isPaidStatus(b.paymentStatus));
    const orderId = unpaidBill?.orderId || tableSession.activeOrderId || null;
    try {
      await cashierApi.acknowledgePayment(selectedTableId, orderId, staffId);
      showToast('Đã duyệt & lưu hóa đơn chính thức cho khách xem!', 'success');
      await Promise.all([
        loadBookingsAndMap(),
        loadTableSession(selectedTableId, true),
        loadOperationalQueues(),
      ]);
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi duyệt hóa đơn bàn!'), 'error');
    }
  };

  const handleCheckoutTable = (method) => {
    const bills = (tableSession?.bills ?? []).filter((bill) => bill.paymentStatus === 'UNPAID');
    if (bills.length !== 1) {
      showToast('Hãy chọn đúng hóa đơn chưa thanh toán trong phiên bàn.', 'error');
      return;
    }
    const contact = checkoutEmailInput.trim();
    const customer = contact.includes('@') ? { customerEmail: contact } : {};
    return staffPayment.pay(bills[0], method, customer);
  };

  const handleReleaseTable = async () => {
    if (!selectedTableId) return;
    if (tableSession?.canRelease === false) {
      showToast(
        tableSession.releaseBlockReason || 'Bàn chưa thanh toán hoặc còn món chưa giao!',
        'error'
      );
      return;
    }
    try {
      await waiterApi.releaseTable(selectedTableId, staffId);
      setSelectedTableId(null);
      setTableSession(null);
      showToast('Đã dọn dẹp và trả bàn về trạng thái trống!', 'success');
      await loadBookingsAndMap();
    } catch (e) {
      showToast(extractErrorMessage(e, 'Không thể giải phóng bàn!'), 'error');
    }
  };

  const handleCheckInAtTable = async () => {
    if (!selectedTableId) return;
    try {
      const bookingId = tableSession?.activeBookingId || tableSession?.bookingInfo?.bookingId;
      if (bookingId) {
        await staffBookingApi.checkInBooking(bookingId, staffId, null);
      } else {
        await waiterApi.checkInBookingAtTable(selectedTableId, staffId);
      }
      showToast('Đã check-in khách đặt bàn thành công!', 'success');
      await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi check-in bàn đặt trước!'), 'error');
    }
  };

  // =========================================================================
  // HANDLERS: MANG VỀ, PHA CHẾ & THU NGÂN
  // =========================================================================
  const handleCreateTakeaway = async () => {
    if (createTakeawayInFlight.current) return;
    if (takeawayCart.length === 0) return showToast('Vui lòng chọn ít nhất 1 món!', 'error');
    const stockError = cartStockError(takeawayCart, products, combos);
    if (stockError) return showToast(stockError, 'error');
    createTakeawayInFlight.current = true;
    setIsCreatingTakeaway(true);
    try {
      await staffActivityApi.createTakeawayOrder({
        orderType: takeawayForm.orderType,
        customerId: takeawayForm.customerId ? Number(takeawayForm.customerId) : null,
        customerName: takeawayForm.customerName.trim() || 'Khách mang về',
        customerPhone: takeawayForm.customerPhone.trim() || null,
        note: takeawayForm.note.trim() || null,
        items: takeawayCart.map(mapCartItemToPayload),
      });
      setTakeawayCart([]);
      setTakeawayForm({
        orderType: 'TAKEAWAY',
        customerId: '',
        customerName: '',
        customerPhone: '',
        note: '',
      });
      showToast('Đã tạo đơn. Đơn đang chờ thanh toán.', 'success');
      await loadOperationalQueues();
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi tạo đơn mang về!'), 'error');
    } finally {
      createTakeawayInFlight.current = false;
      setIsCreatingTakeaway(false);
    }
  };

  const handleApplyTakeawayVoucher = async (order, code) => {
    try {
      await staffActivityApi.applyVoucher(order.orderId, order.source, code);
      showToast(`Đã áp dụng mã ${code} cho đơn #${order.orderId}!`, 'success');
      await loadOperationalQueues();
    } catch (e) {
      showToast(extractErrorMessage(e, 'Mã voucher không hợp lệ!'), 'error');
    }
  };

  const confirmTakeaway = async (order) => {
    try {
      await staffActivityApi.confirmTakeaway(order.orderId, order.source);
      await loadOperationalQueues();
      showToast(`Đã xác nhận đơn #${order.orderId}.`, 'success');
    } catch (error) {
      showToast(extractErrorMessage(error, 'Chưa xác nhận được đơn mang về.'), 'error');
    }
  };

  const completeTakeaway = async (order) => {
    try {
      await staffActivityApi.completeTakeaway(order.orderId, order.source);
      setPaidTakeaways((current) => current.filter((item) => item.orderId !== order.orderId || item.source !== order.source));
      showToast(`Đã giao đơn mang về #${order.orderId}.`, 'success');
      await loadOperationalQueues();
    } catch (error) {
      showToast(extractErrorMessage(error, 'Chưa xác nhận được việc giao món.'), 'error');
    }
  };

  const handleBaristaAction = async (type, itemOrOrderId, source, comboItemId = null) => {
    try {
      if (type === 'start') {
        await baristaApi.startItem(itemOrOrderId, staffId, source || null);
        showToast('Đã nhận pha chế món!', 'success');
      } else if (type === 'complete') {
        await baristaApi.completeItem(itemOrOrderId, staffId, source || null);
        showToast('Đã hoàn thành món & báo Phục vụ!', 'success');
      } else if (type === 'confirmBill') {
        await baristaApi.confirmOrder(itemOrOrderId, staffId, source || null);
        showToast(`Đã nhận toàn bộ Bill #${itemOrOrderId}!`, 'success');
      } else if (type === 'completeBill') {
        await baristaApi.completeOrder(itemOrOrderId, staffId, source || null);
        showToast(`Đã hoàn thành toàn bộ Bill #${itemOrOrderId}!`, 'success');
      } else if (type === 'toggleCombo') {
        await baristaApi.toggleComboSubItem(itemOrOrderId, comboItemId, staffId, source || null);
        showToast('Đã cập nhật trạng thái món trong Combo!', 'success');
      } else if (type === 'cancel') {
        const reason = await ask({ title: 'Lý do hủy món:', field: 'Lý do', initialValue: 'Hết nguyên liệu pha chế' });
        if (!reason) return;
        await baristaApi.cancelItem(itemOrOrderId, staffId, reason, source || null);
        showToast('Đã hủy món!', 'info');
      }
      await Promise.all([
        loadOperationalQueues(),
        loadBookingsAndMap(),
        ...(selectedTableIdRef.current ? [loadTableSession(selectedTableIdRef.current, true)] : []),
      ]);
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi thao tác pha chế!'), 'error');
    }
  };

  const handleOpenInvoiceById = async (orderId) => {
    try {
      const res = await cashierApi.getInvoice(orderId);
      setInvoiceModal(unwrap(res));
    } catch (e) {
      showToast(extractErrorMessage(e, 'Không thể tải hóa đơn!'), 'error');
    }
  };

  const hasCompletedItemsOnTable = useMemo(
    () => (tableSession?.items || []).some((it) => it.status === 'COMPLETED'),
    [tableSession]
  );

  const isBellRinging = notifications.length > 0 || bellBurst;

  const filteredMenuProducts = useMemo(() => {
    if (menuCategoryFilter === 'COMBO') return [];
    return products.filter((p) => {
      if (p.isAvailable === false) return false;
      if (menuCategoryFilter !== 'ALL' && menuCategoryFilter !== 'PRODUCT') {
        const matchCat = Array.isArray(p.categories)
          ? p.categories.some((c) => String(c.id) === String(menuCategoryFilter))
          : p.category
          ? String(p.category.id) === String(menuCategoryFilter)
          : false;
        if (!matchCat) return false;
      }
      if (menuSearchTerm.trim() && !p.name?.toLowerCase().includes(menuSearchTerm.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [products, menuCategoryFilter, menuSearchTerm]);

  const filteredMenuCombos = useMemo(() => {
    if (menuCategoryFilter !== 'ALL' && menuCategoryFilter !== 'COMBO') return [];
    return combos.filter((c) => {
      if (menuSearchTerm.trim() && !c.name?.toLowerCase().includes(menuSearchTerm.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [combos, menuCategoryFilter, menuSearchTerm]);

  const filteredTakeawayProducts = useMemo(() => {
    return products.filter((p) => {
      if (p.isAvailable === false) return false;
      if (takeawaySearch.trim() && !p.name?.toLowerCase().includes(takeawaySearch.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [products, takeawaySearch]);

  const filteredTakeawayCombos = useMemo(() => {
    return combos.filter((c) => {
      if (takeawaySearch.trim() && !c.name?.toLowerCase().includes(takeawaySearch.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [combos, takeawaySearch]);

  const tableOrderTotal = useMemo(
    () => tableOrderCart.reduce((sum, item) => sum + Number(item.unitPrice || 0) * item.quantity, 0),
    [tableOrderCart]
  );

  const activeRoleDesc = useMemo(
    () => ROLE_MODES.find((r) => r.id === roleMode)?.desc || '',
    [roleMode]
  );

  // Kế thừa nền #0B0F19 và khung padding từ <main> của ManagerLayout
  return (
    <div className="flex flex-col gap-5 max-w-[1440px] mx-auto text-slate-100 pb-6">
      <style>{`
        @keyframes gentleBellRing {
          0%, 100% { transform: rotate(0deg); }
          15% { transform: rotate(15deg); }
          30% { transform: rotate(-13deg); }
          45% { transform: rotate(10deg); }
          60% { transform: rotate(-8deg); }
          75% { transform: rotate(4deg); }
        }
        .animate-bell-ring {
          animation: gentleBellRing 1.3s ease-in-out infinite;
          transform-origin: top center;
        }
      `}</style>

      {/* TOAST */}
      {toast.show && (
        <div role={toast.type === 'error' ? 'alert' : 'status'}
          className={`fixed top-5 left-1/2 z-[70] w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 break-words rounded-2xl border px-4 py-3 text-sm font-semibold shadow-2xl sm:px-6 ${
            toast.type === 'error'
              ? 'bg-rose-950/95 border-rose-500 text-rose-100'
              : toast.type === 'success'
              ? 'bg-emerald-950/95 border-emerald-500 text-emerald-100'
              : 'bg-slate-900/95 border-amber-400/70 text-white'
          }`}
        >
          <span>{toast.message}</span>
        </div>
      )}

      {/* THANH ĐIỀU PHỐI & CHUYỂN GÓC NHÌN VAI TRÒ */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 bg-slate-900/80 border border-slate-800/90 p-4 sm:p-5 rounded-3xl">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-xl md:text-2xl font-black bg-clip-text text-transparent bg-gradient-to-r from-amber-300 via-amber-400 to-orange-500 flex items-center gap-2.5">
              <MapIcon size={26} className="text-amber-400 shrink-0" />
              Trung Tâm Điều Phối Quán
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold border ${roleMeta.badgeCls}`}
            >
              <RoleBadgeIcon size={14} />
              {roleMeta.label}
              {currentUser?.fullName ? ` • ${currentUser.fullName}` : ''}
            </span>
          </div>
          <p className="text-slate-300 mt-1 text-xs sm:text-sm">
            {activeRoleDesc} • Đồng bộ thời gian thực với Phục vụ, Thu ngân & Quầy pha chế
          </p>
        </div>

        {/* BỘ CHUYỂN GÓC NHÌN VAI TRÒ & CHUÔNG THÔNG BÁO */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 relative">
          {isManagement && (
            <div className="flex flex-wrap items-center bg-slate-950 p-1.5 rounded-2xl border border-slate-800 gap-1">
              {ROLE_MODES.map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleSwitchRoleMode(m.id)}
                  title={m.desc}
                  className={`px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl text-xs sm:text-sm font-black transition cursor-pointer ${
                    roleMode === m.id
                      ? 'bg-amber-500 text-slate-950 shadow-md'
                      : 'text-slate-300 hover:text-white hover:bg-slate-900'
                  }`}
                >
                  {m.id === 'FULL' ? `Toàn quyền ${roleMeta.label}` : m.label}
                </button>
              ))}
            </div>
          )}

          <span
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-extrabold border ${
              wsConnected
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
            }`}
          >
            {wsConnected ? <Wifi size={15} /> : <WifiOff size={15} />}
            <span>{wsConnected ? 'Kết nối Live' : 'Đang đồng bộ'}</span>
          </span>

          {roleMode !== 'BARISTA' && (
            <button
              onClick={() => setShowCreateBookingModal(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-extrabold text-xs sm:text-sm bg-amber-500/15 hover:bg-amber-500 text-amber-300 hover:text-slate-950 border border-amber-500/40 transition cursor-pointer"
            >
              <Plus size={16} /> Tạo Đặt Bàn
            </button>
          )}

          {/* CHUÔNG THÔNG BÁO BÀN / ĐẶT CHỖ */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setShowNotifPopover((v) => !v)}
              className={`relative p-2.5 rounded-xl border transition cursor-pointer ${
                notifications.length > 0
                  ? 'bg-amber-500/20 border-amber-400/70 text-amber-300 shadow-md shadow-amber-500/20'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Thông báo gọi phục vụ / thanh toán / đặt bàn"
            >
              <Bell
                size={20}
                className={isBellRinging ? 'animate-bell-ring text-amber-400' : 'text-slate-200'}
              />
              {notifications.length > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-xs font-black flex items-center justify-center shadow">
                  {notifications.length}
                </span>
              )}
            </button>

            {showNotifPopover && (
              <div className="absolute right-0 mt-2 w-80 md:w-[420px] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl z-50 overflow-hidden">
                <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between bg-slate-950">
                  <span className="text-xs font-black uppercase tracking-wider text-amber-400 flex items-center gap-2">
                    <Bell size={15} /> Thông báo mới ({notifications.length})
                  </span>
                  {notifications.length > 0 && (
                    <button
                      onClick={() => setNotifications([])}
                      className="text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                    >
                      Xóa tất cả
                    </button>
                  )}
                </div>
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-800">
                  {notifications.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-400">
                      Không có thông báo mới
                    </div>
                  ) : (
                    notifications.map((n) => (
                      <div
                        key={n.id}
                        className="p-4 flex items-start justify-between gap-3 hover:bg-slate-800/50"
                      >
                        <div
                          onClick={() => {
                            if (String(n.type || '').startsWith('BOOKING_')) {
                              setActiveTab('BOOKINGS');
                              setShowNotifPopover(false);
                            } else if (n.tableId) {
                              setActiveTab('MAP');
                              openTableDrawer(n.tableId);
                              setShowNotifPopover(false);
                            }
                          }}
                          className={`space-y-1 flex-1 ${
                            n.tableId || String(n.type || '').startsWith('BOOKING_')
                              ? 'cursor-pointer'
                              : ''
                          }`}
                        >
                          <div className="text-sm font-semibold text-slate-100 leading-snug">
                            {n.message}
                          </div>
                          <div className="text-xs text-slate-400 flex items-center gap-2">
                            <span>{n.time}</span>
                            {String(n.type || '').startsWith('BOOKING_') ? (
                              <span className="text-sky-400 font-bold">• Bấm mở đặt bàn</span>
                            ) : (
                              n.tableId && (
                                <span className="text-amber-400 font-bold">• Bấm để mở bàn</span>
                              )
                            )}
                          </div>
                        </div>
                        <button
                          onClick={() =>
                            setNotifications((prev) => prev.filter((item) => item.id !== n.id))
                          }
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500 hover:text-slate-950 text-xs font-extrabold transition cursor-pointer"
                        >
                          Đã biết
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            onClick={() => {
              loadBookingsAndMap();
              loadOperationalQueues();
              loadCatalog();
              if (activeTab === 'CASHIER') loadCashierTabData();
              if (selectedTableId) loadTableSession(selectedTableId, false);
            }}
            className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition cursor-pointer"
            title="Làm mới toàn bộ dữ liệu"
          >
            <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* TỔNG HỢP NHANH TOÀN QUÁN (CHẾ ĐỘ TOÀN QUYỀN - 5 THẺ KPI) */}
      {roleMode === 'FULL' && (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-5">
          <div
            onClick={() => {
              setActiveTab('MAP');
              setTableStatusFilter('ALL');
            }}
            className="bg-slate-900 border border-slate-800 hover:border-amber-500/50 p-4 rounded-2xl cursor-pointer transition"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>Công suất lấp đầy</span>
              <TrendingUp size={16} className="text-amber-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-white mt-1.5">
              {shopPulse.occupancyPct}%
            </div>
            <div className="text-xs text-slate-300 mt-1">
              Đang phục vụ <strong className="text-amber-300">{shopPulse.active}</strong> /{' '}
              {shopPulse.total} bàn
            </div>
          </div>

          <div
            onClick={() => {
              setActiveTab('MAP');
              setTableStatusFilter('PAYMENT_REQUESTED');
            }}
            className="bg-slate-900 border border-slate-800 hover:border-amber-500/50 p-4 rounded-2xl cursor-pointer transition"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>Bàn trống / Đang dùng</span>
              <Coffee size={16} className="text-emerald-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black mt-1.5">
              <span className="text-emerald-400">{shopPulse.empty}</span>
              <span className="text-slate-600 mx-1.5">/</span>
              <span className="text-rose-400">{shopPulse.occupied}</span>
            </div>
            <div className="text-xs text-amber-300 font-bold mt-1">
              {shopPulse.payReq} bàn đang chờ thanh toán
            </div>
          </div>

          <div
            onClick={() => setActiveTab('MAP')}
            className="bg-slate-900 border border-slate-800 hover:border-amber-500/50 p-4 rounded-2xl cursor-pointer transition"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>Doanh thu tạm tính tại bàn</span>
              <Receipt size={16} className="text-rose-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-amber-300 mt-1.5">
              {formatVND(shopPulse.unpaidOnTables)}
            </div>
            <div className="text-xs text-slate-300 mt-1">Chưa chốt thanh toán</div>
          </div>

          <div
            onClick={() => setActiveTab('BARISTA')}
            className="bg-slate-900 border border-slate-800 hover:border-sky-500/50 p-4 rounded-2xl cursor-pointer transition"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>Quầy pha chế</span>
              <ChefHat size={16} className="text-sky-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-sky-300 mt-1.5">
              {shopPulse.baristaActiveCount} món
            </div>
            <div className="text-xs text-slate-300 mt-1">
              {baristaBills.length} bill đang xử lý
            </div>
          </div>

          <div
            onClick={() => setActiveTab('TAKEAWAY')}
            className="bg-slate-900 border border-slate-800 hover:border-purple-500/50 p-4 rounded-2xl cursor-pointer transition"
          >
            <div className="flex items-center justify-between text-xs font-bold text-slate-300">
              <span>Đơn mang về / Giao</span>
              <ShoppingBag size={16} className="text-purple-400" />
            </div>
            <div className="text-2xl md:text-3xl font-black text-purple-300 mt-1.5">
              {unpaidTakeaways.length} đơn
            </div>
            <div className="text-xs text-slate-300 mt-1">Đang chờ thu tiền</div>
          </div>
        </div>
      )}

      {/* SUB-TABS ĐIỀU PHỐI */}
      <div className="flex items-center gap-2 overflow-x-auto border-b border-slate-800 pb-3.5 sm:flex-wrap">
        {[
          { id: 'MAP', label: 'Sơ Đồ Bàn', icon: MapIcon, badge: allTablesFlat.length },
          { id: 'TAKEAWAY', label: 'Mang Về', icon: ShoppingBag, badge: unpaidTakeaways.length + paidTakeaways.length },
          { id: 'BARISTA', label: 'Quầy Pha Chế', icon: ChefHat, badge: shopPulse.baristaActiveCount },
          {
            id: 'BOOKINGS',
            label: 'Lịch Đặt Bàn',
            icon: Calendar,
            badge: pendingBookingsCount > 0 ? pendingBookingsCount : bookings.length,
          },
          { id: 'CASHIER', label: 'Thu Ngân & Hóa Đơn', icon: Receipt, badge: paidHistory.length },
        ]
          .filter((tab) => allowedTabs.includes(tab.id))
          .map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveTab(tab.id)}
                className={`flex min-h-11 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold whitespace-nowrap transition cursor-pointer ${
                  active
                    ? 'border-amber-400 bg-amber-400 text-slate-950'
                    : 'bg-slate-900 text-slate-200 border border-slate-800 hover:border-slate-600'
                }`}
              >
                <Icon size={18} />
                <span>{tab.label}</span>
                {tab.badge > 0 && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                      active
                        ? 'bg-slate-950/25 text-slate-950'
                        : tab.id === 'BOOKINGS' && pendingBookingsCount > 0
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-800 text-amber-300'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
      </div>

      {/* ===================================================================== */}
      {/* TAB 1: SƠ ĐỒ BÀN & ĐIỀU PHỐI                                          */}
      {/* ===================================================================== */}
      {activeTab === 'MAP' && (
        <div className="space-y-5">
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-col xl:flex-row xl:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setSelectedAreaName('ALL')}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                  selectedAreaName === 'ALL'
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-600'
                }`}
              >
                Tất cả khu vực ({allTablesFlat.length})
              </button>
              {areaNames.map((aName) => (
                <button
                  key={aName}
                  onClick={() => setSelectedAreaName(aName)}
                  className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                    selectedAreaName === aName
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-950 text-slate-200 border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {aName} ({(tableMap[aName] || []).length})
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[210px] flex-1 sm:flex-initial">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />
                <input
                  type="text"
                  placeholder="Tìm tên bàn, khách, nhân viên..."
                  value={tableSearchQuery}
                  onChange={(e) => setTableSearchQuery(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-200 bg-slate-950 px-3.5 py-2 rounded-xl border border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showReservedOnly}
                  onChange={(e) => setShowReservedOnly(e.target.checked)}
                  className="accent-amber-500 w-4 h-4"
                />
                <span>Có lịch đặt bàn</span>
              </label>

              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {[
              { key: 'ALL', label: 'Tất cả', dot: 'bg-slate-300' },
              { key: 'EMPTY', label: 'Bàn trống', dot: 'bg-emerald-400' },
              { key: 'OCCUPIED', label: 'Đang phục vụ', dot: 'bg-rose-400' },
              { key: 'PAYMENT_REQUESTED', label: 'Chờ thanh toán', dot: 'bg-amber-400' },
              { key: 'RESERVED', label: 'Đã đặt trước', dot: 'bg-sky-400' },
              { key: 'OUT_OF_SERVICE', label: 'Ngưng phục vụ', dot: 'bg-slate-500' },
            ].map((st) => {
              const isActive = tableStatusFilter === st.key;
              return (
                <button
                  key={st.key}
                  onClick={() => setTableStatusFilter(st.key)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold border transition cursor-pointer ${
                    isActive
                      ? TABLE_STATUS_LABEL[st.key]?.pillActive ||
                        'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${st.dot}`} />
                  <span>{st.label}</span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-950/80 text-xs font-black">
                    {tableStatusCounts[st.key] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          {selectedAreaName !== 'ALL' && <AreaSessionBills area={selectedAreaName} tables={areaMergedTables} openTable={openTableDrawer} />}
          {loading && allTablesFlat.length === 0 ? (
            <LoadingState tone="dark" variant="cards" message="Đang tải sơ đồ bàn…" className="p-4 sm:p-5" />
          ) : displayedTables.length === 0 ? (
            <div className="py-20 bg-slate-900 border border-dashed border-slate-800 rounded-3xl flex flex-col items-center justify-center gap-2 text-slate-400">
              <Coffee size={44} className="opacity-40" />
              <p className="text-base font-bold">Không có bàn nào phù hợp bộ lọc hiện tại</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
              {displayedTables.map((table) => {
                const stMeta = TABLE_STATUS_LABEL[table.status] || TABLE_STATUS_LABEL.EMPTY;
                const tableBookings = getBookingsForTable(table.id);
                const readyItemsCount = (table.items || []).filter(
                  (i) => i.status === 'COMPLETED'
                ).length;

                return (
                  <div
                    key={table.id}
                    onClick={() => handleCardClick(table)}
                    className={`rounded-2xl border bg-slate-900 transition cursor-pointer overflow-hidden flex flex-col justify-between shadow-lg ${
                      stMeta.cardBorder
                    } ${selectedTableId === table.id ? 'ring-2 ring-amber-400' : ''}`}
                  >
                    <div className={`p-4 border-b border-slate-800 ${stMeta.head}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className={`p-2.5 rounded-xl border ${stMeta.icon}`}>
                            <Coffee size={20} />
                          </div>
                          <div>
                            <h3 className="font-black text-lg text-white leading-tight">
                              <TablePlan className="table-plan--compact mr-2" />
                              {table.tableName}
                            </h3>
                            <p className="text-xs text-slate-300 font-semibold mt-0.5">
                              {table.areaName}
                              {table.capacity ? ` • ${table.capacity} ghế` : ''}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`text-xs font-black px-2.5 py-1 rounded-full border shrink-0 ${stMeta.badge}`}
                        >
                          {stMeta.text}
                        </span>
                      </div>
                    </div>

                    <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                      <div className="space-y-2">
                        {readyItemsCount > 0 && (
                          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 text-xs font-black">
                            <Utensils size={14} />
                            <span>{readyItemsCount} món pha xong chờ bưng</span>
                          </div>
                        )}

                        {table.earliestStartTime && table.status !== 'EMPTY' && (
                          <p className="text-xs text-slate-300 flex items-center gap-1.5">
                            <Clock size={14} className="text-amber-400 shrink-0" />
                            <span>
                              Mở bàn lúc{' '}
                              <strong className="text-white">
                                {formatTime(table.earliestStartTime)}
                              </strong>
                            </span>
                          </p>
                        )}

                        {table.customerName && (
                          <p className="text-sm font-bold text-sky-300 truncate">
                            👤 {table.customerName}
                          </p>
                        )}

                        {table.waiterName && (
                          <p className="text-xs text-slate-300 truncate">
                            Phục vụ: <strong className="text-white">{table.waiterName}</strong>
                          </p>
                        )}

                        {tableBookings.length > 0 && (
                          <div className="p-2.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-xs text-sky-200 space-y-1">
                            <div className="font-black flex items-center gap-1.5 text-sky-300">
                              <CalendarClock size={14} />
                              <span>Đặt trước ({tableBookings.length})</span>
                            </div>
                            {tableBookings.slice(0, 2).map((bk) => (
                              <div key={bk.bookingId || bk.id} className="truncate">
                                • <strong>{formatTime(bk.bookingTime)}</strong> -{' '}
                                {bk.customerName || 'Khách'}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-slate-800 flex items-center justify-between">
                        {table.status === 'EMPTY' ? (
                          <span className="text-sm font-extrabold text-emerald-300 flex items-center gap-1.5">
                            <Plus size={16} /> Bấm để gọi món ngay
                          </span>
                        ) : (
                          <>
                            <span className="text-xs text-slate-300 font-bold">
                              {table.unpaidBillsCount > 0
                                ? `${table.unpaidBillsCount} đơn chưa thu`
                                : `${table.totalBillsCount || 0} hóa đơn`}
                            </span>
                            <span className="text-base font-black text-amber-300">
                              {formatVND(table.unpaidAmount || table.sessionTotalAmount)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: MANG VỀ / GIAO HÀNG                                            */}
      {/* ===================================================================== */}
      {activeTab === 'TAKEAWAY' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-3">
            <PaidTakeawayOrders orders={paidTakeaways} onComplete={completeTakeaway} onInvoice={handleOpenInvoiceById} />
          </div>
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
            <h2 className="font-black text-lg text-amber-400 flex items-center gap-2">
              <ShoppingBag size={20} /> Tạo Đơn Mang Về
            </h2>

            <div className="space-y-3">
              <select
                value={takeawayForm.customerId}
                onChange={(e) => {
                  const cust = customers.find((c) => String(c.id) === e.target.value);
                  setTakeawayForm((p) => ({
                    ...p,
                    customerId: e.target.value,
                    customerName: cust ? cust.fullName || cust.name || '' : p.customerName,
                    customerPhone: cust ? cust.phone || '' : p.customerPhone,
                  }));
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              >
                <option value="">-- Khách vãng lai (hoặc chọn thành viên) --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName || c.name} ({c.phone || c.email})
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Tên khách hàng..."
                value={takeawayForm.customerName}
                onChange={(e) => setTakeawayForm((p) => ({ ...p, customerName: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              />
              <input
                type="text"
                placeholder="Số điện thoại..."
                value={takeawayForm.customerPhone}
                onChange={(e) => setTakeawayForm((p) => ({ ...p, customerPhone: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              />
              <input
                type="text"
                placeholder="Ghi chú đơn hàng..."
                value={takeawayForm.note}
                onChange={(e) => setTakeawayForm((p) => ({ ...p, note: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              />
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase text-slate-300">
                  Chọn món ({filteredTakeawayProducts.length}) & Combo (
                  {filteredTakeawayCombos.length})
                </span>
              </div>
              <input
                type="text"
                placeholder="Tìm nhanh món / combo..."
                value={takeawaySearch}
                onChange={(e) => setTakeawaySearch(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-sm text-white"
              />
              <div className="max-h-56 overflow-y-auto space-y-2 pr-1">
                {filteredTakeawayCombos.map((c) => (
                  <button
                    key={`tw-combo-${c.id}`}
                    disabled={!isComboSelectable(c)}
                    onClick={() => addComboToCart(c, 1, 'TAKEAWAY')}
                    className="w-full p-3 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/35 flex justify-between items-center gap-2 text-sm cursor-pointer text-left"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-purple-200 truncate">[COMBO] {c.name}</div>
                      {!isComboSelectable(c) && <span className="text-xs font-semibold text-rose-500">Không khả dụng</span>}
                      {c.comboItems?.length > 0 && (
                        <div className="text-xs text-purple-300 truncate mt-0.5">
                          {c.comboItems.map((ci) => `${ci.quantity}x ${ci.productName}`).join(' + ')}
                        </div>
                      )}
                    </div>
                    <span className="font-black text-purple-200 shrink-0">
                      {formatVND(c.price)}
                    </span>
                  </button>
                ))}
                {filteredTakeawayProducts.map((p) => (
                  <button
                    key={`tw-prod-${p.id}`}
                    onClick={() => openProductConfig(p, 'TAKEAWAY')}
                    className="w-full p-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 flex justify-between items-center gap-2 text-sm cursor-pointer text-left"
                  >
                    <span className="font-bold text-slate-100 truncate">{p.name}</span>
                    <span className="font-black text-emerald-400 shrink-0">
                      {formatVND(p.price)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {takeawayCart.length > 0 && (
              <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
                {takeawayCart.map((it, idx) => (
                  <div key={idx} className="flex items-center justify-between text-sm gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-100">
                        {it.name} {!it.isCombo ? `(${it.sizeName})` : ''}
                      </p>
                      {it.toppings?.length > 0 && (
                        <p className="text-xs text-sky-300 truncate">
                          + {it.toppings.map((t) => t.toppingName || t.name).join(', ')}
                        </p>
                      )}
                      {it.note && <p className="text-xs text-amber-300 italic">{it.note}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() => changeDraftQuantity('TAKEAWAY', idx, it.quantity - 1, it.quantity)}
                        className="w-7 h-7 rounded-lg bg-slate-800 font-black cursor-pointer"
                      >
                        -
                      </button>
                      <QuantityInput value={it.quantity} onChange={(value) => changeDraftQuantity('TAKEAWAY', idx, value, it.quantity)} />
                      <button
                        onClick={() => changeDraftQuantity('TAKEAWAY', idx, it.quantity + 1, it.quantity)}
                        className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 font-black cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
                <div className="pt-2.5 border-t border-slate-800 flex justify-between font-black text-sm">
                  <span className="text-slate-300">Tổng tạm tính:</span>
                  <span className="text-amber-300 text-base">
                    {formatVND(
                      takeawayCart.reduce((s, i) => s + Number(i.unitPrice || 0) * i.quantity, 0)
                    )}
                  </span>
                </div>
              </div>
            )}

            <button
              onClick={handleCreateTakeaway}
              disabled={takeawayCart.length === 0 || isCreatingTakeaway}
              className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-sm transition cursor-pointer"
            >
              {isCreatingTakeaway ? 'Đang tạo đơn…' : 'Tạo đơn chờ thanh toán'}
            </button>
          </div>

          <div className="lg:col-span-2 bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-black text-lg text-white">
                Đơn Mang Về Chưa Thanh Toán ({unpaidTakeaways.length})
              </h2>
              <button
                onClick={loadOperationalQueues}
                className="p-2.5 rounded-xl bg-slate-800 text-slate-200 hover:text-white cursor-pointer"
              >
                <RefreshCw size={16} />
              </button>
            </div>

            {takeawayLoadError && <p role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950 p-3 text-sm text-rose-200">{takeawayLoadError}</p>}

            {unpaidTakeaways.length === 0 && !takeawayLoadError ? (
              <div className="py-20 text-center text-sm text-slate-400">
                Hiện không có đơn mang về nào chờ thu tiền
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {unpaidTakeaways.map((ord) => (
                  <div
                    key={`${ord.source}-${ord.orderId}`}
                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-black text-base text-amber-400">
                          Đơn #{ord.orderId}
                        </span>
                        <span className="text-xs font-black px-2.5 py-1 rounded-full bg-purple-500/20 text-purple-200 border border-purple-400/40">
                          Mang về
                        </span>
                      </div>

                      <p className="text-sm font-bold text-slate-100">
                        👤 {ord.customerName || 'Khách mang về'}
                        {ord.customerPhone ? ` • ${ord.customerPhone}` : ''}
                      </p>

                      <div className="space-y-1.5 pt-2 border-t border-slate-800">
                        {(ord.items || []).map((it, idx) => (
                          <div key={idx} className="space-y-0.5">
                            <div className="flex justify-between text-sm text-slate-200">
                              <span>
                                {it.productName} {it.sizeName ? `(${it.sizeName})` : ''}{' '}
                                <strong className="text-amber-300">x{it.quantity}</strong>
                              </span>
                              <span className="font-bold">
                                {formatVND(Number(it.price || 0) * (it.quantity || 1))}
                              </span>
                            </div>
                            {Array.isArray(it.toppings) && it.toppings.length > 0 && (
                              <p className="text-xs text-sky-300">
                                + {it.toppings.map((tp) => tp.toppingName).join(', ')}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-slate-800">
                      <div className="flex gap-2">
                        <StaffVoucherPicker order={ord} value={ord.voucherCode} onPick={(code) => handleApplyTakeawayVoucher(ord, code)} disabled={ord.paypalPending} className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50" />
                      </div>

                      <div className="flex justify-between items-center">
                        <span className="text-sm text-slate-300 font-semibold">Cần thu:</span>
                        <span className="text-lg font-black text-emerald-400">
                          {formatVND(ord.finalAmount ?? ord.totalAmount)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        {ord.awaitingStaffConfirmation ? <button type="button" onClick={() => confirmTakeaway(ord)} className="col-span-2 py-2.5 rounded-xl bg-amber-400 text-slate-950 text-sm font-bold">Xác nhận đơn</button> : <>
                        <button
                          onClick={() => staffPayment.pay(ord, 'CASH')}
                          disabled={staffPayment.busy || ord.paymentMethod === 'PAYPAL'}
                          className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black cursor-pointer disabled:opacity-50"
                        >
                          Tiền mặt
                        </button>
                        <button
                          onClick={() => staffPayment.pay(ord, 'PAYPAL')}
                          disabled={staffPayment.busy}
                          className="py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-black cursor-pointer disabled:opacity-50"
                        >
                          {ord.paypalPending ? 'Mở lại PayPal' : 'PayPal'}
                        </button>
                        </>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: QUẦY PHA CHẾ                                                   */}
      {/* ===================================================================== */}
      {activeTab === 'BARISTA' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setBaristaMode('BILLS')}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black cursor-pointer ${
                  baristaMode === 'BILLS'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-950 text-slate-300 border border-slate-800'
                }`}
              >
                Theo Hóa Đơn ({baristaBills.length})
              </button>
              <button
                onClick={() => setBaristaMode('ITEMS')}
                className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black cursor-pointer ${
                  baristaMode === 'ITEMS'
                    ? 'bg-amber-500 text-slate-950'
                    : 'bg-slate-950 text-slate-300 border border-slate-800'
                }`}
              >
                Theo Từng Món FIFO ({baristaItems.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'ACTIVE', label: 'Cần làm (Chờ + Đang pha)' },
                { key: 'PENDING', label: 'Chờ làm' },
                { key: 'PREPARING', label: 'Đang pha' },
                { key: 'COMPLETED', label: 'Đã xong' },
                { key: 'ALL', label: 'Tất cả' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setBaristaFilter(f.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold cursor-pointer ${
                    baristaFilter === f.key
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-950 text-slate-300 border border-slate-800'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {baristaMode === 'BILLS' ? (
            filteredBaristaBills.length === 0 ? (
              <div className="py-20 bg-slate-900 border border-dashed border-slate-800 rounded-3xl text-center text-sm text-slate-400">
                Không có hóa đơn nào trong hàng đợi pha chế
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {filteredBaristaBills.map((bill) => {
                  const source = bill.source || 'ORDER_TABLE';
                  const orderId = bill.orderId || bill.id;
                  return (
                    <div
                      key={`${source}-${orderId}`}
                      className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden flex flex-col justify-between"
                    >
                      <div>
                        <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-lg bg-amber-500 text-slate-950 text-xs font-black">
                                Bill #{orderId}
                              </span>
                              <span className="font-black text-base text-white">
                                {bill.tableName || 'Mang về'}
                              </span>
                            </div>
                            <p className="text-xs text-slate-300 mt-1">
                              {bill.areaName || 'Khu vực chung'}
                              {bill.orderTime ? ` • ${formatTime(bill.orderTime)}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="p-4 space-y-3.5 divide-y divide-slate-800">
                          {bill.filteredItems.map((it) => {
                            const itemId = it.itemId || it.id;
                            const itemSource = it.source || source;
                            const stBadge =
                              ITEM_STATUS_BADGE[it.status] || ITEM_STATUS_BADGE.PENDING;

                            return (
                              <div key={`${itemSource}-${itemId}`} className="pt-3.5 first:pt-0 space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <span className="font-black text-base text-white">
                                        {it.productName}
                                      </span>
                                      <span className="text-sm font-black text-amber-300">
                                        x{it.quantity}
                                      </span>
                                      <span
                                        className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${stBadge.cls}`}
                                      >
                                        {stBadge.label}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-300 mt-0.5">
                                      Size: <strong>{it.sizeName || 'Tiêu chuẩn'}</strong>
                                      {it.toppingSummary && it.toppingSummary !== 'Không topping'
                                        ? ` • Topping: ${it.toppingSummary}`
                                        : ''}
                                    </p>
                                    {it.note && (
                                      <p className="text-xs text-amber-300 italic mt-1">
                                        Ghi chú: {it.note}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {it.status === 'PENDING' && (
                                      <>
                                        <button
                                          onClick={() =>
                                            handleBaristaAction('cancel', itemId, itemSource)
                                          }
                                          className="p-2 rounded-xl bg-rose-500/15 text-rose-300 hover:bg-rose-500 hover:text-white cursor-pointer"
                                          title="Hủy món"
                                        >
                                          <XCircle size={16} />
                                        </button>
                                        <button
                                          onClick={() =>
                                            handleBaristaAction('start', itemId, itemSource)
                                          }
                                          className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-black cursor-pointer"
                                        >
                                          Pha
                                        </button>
                                      </>
                                    )}
                                    {it.status === 'PREPARING' && (
                                      <button
                                        onClick={() =>
                                          handleBaristaAction('complete', itemId, itemSource)
                                        }
                                        className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer"
                                      >
                                        Xong
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {it.isCombo &&
                                  Array.isArray(it.comboItems) &&
                                  it.comboItems.length > 0 && (
                                    <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/25 space-y-1.5">
                                      {it.comboItems.map((sub) => (
                                        <button
                                          key={sub.comboItemId}
                                          onClick={() =>
                                            handleBaristaAction(
                                              'toggleCombo',
                                              itemId,
                                              itemSource,
                                              sub.comboItemId
                                            )
                                          }
                                          className="w-full flex items-center justify-between text-xs sm:text-sm py-1.5 px-2.5 rounded-lg bg-slate-950/70 hover:bg-slate-950 text-left cursor-pointer"
                                        >
                                          <span className="flex items-center gap-2 text-slate-100">
                                            {sub.isCompleted ? (
                                              <CheckSquare
                                                size={16}
                                                className="text-emerald-400 shrink-0"
                                              />
                                            ) : (
                                              <Square
                                                size={16}
                                                className="text-purple-400 shrink-0"
                                              />
                                            )}
                                            <span
                                              className={
                                                sub.isCompleted ? 'line-through text-slate-400' : ''
                                              }
                                            >
                                              {sub.productName} ({sub.sizeName})
                                            </span>
                                          </span>
                                          <span className="font-bold text-purple-300">
                                            x{sub.quantity}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="p-3.5 bg-slate-950/70 border-t border-slate-800 grid grid-cols-2 gap-2.5">
                        <button
                          onClick={() => handleBaristaAction('confirmBill', orderId, source)}
                          className="py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                        >
                          Nhận Cả Bill
                        </button>
                        <button
                          onClick={() => handleBaristaAction('completeBill', orderId, source)}
                          className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                        >
                          Xong Cả Bill
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : filteredBaristaItems.length === 0 ? (
            <div className="py-20 bg-slate-900 border border-dashed border-slate-800 rounded-3xl text-center text-sm text-slate-400">
              Không có món nào trong hàng đợi FIFO
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredBaristaItems.map((it) => {
                const itemId = it.itemId || it.id;
                const stBadge = ITEM_STATUS_BADGE[it.status] || ITEM_STATUS_BADGE.PENDING;
                return (
                  <div
                    key={`${it.source}-${itemId}`}
                    className="p-4 rounded-2xl bg-slate-900 border border-slate-800 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-black text-amber-400">
                          {it.tableName || 'Mang về'} • Bill #{it.orderId}
                        </span>
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${stBadge.cls}`}
                        >
                          {stBadge.label}
                        </span>
                      </div>
                      <h3 className="font-black text-base text-white">
                        {it.productName} <span className="text-amber-300">x{it.quantity}</span>
                      </h3>
                      <p className="text-xs text-slate-300">
                        Size: <strong>{it.sizeName || 'Tiêu chuẩn'}</strong>
                        {it.toppingSummary && it.toppingSummary !== 'Không topping'
                          ? ` • ${it.toppingSummary}`
                          : ''}
                      </p>
                      {it.note && (
                        <p className="text-xs text-amber-300 italic">Ghi chú: {it.note}</p>
                      )}

                      {it.isCombo && Array.isArray(it.comboItems) && it.comboItems.length > 0 && (
                        <div className="pt-1.5 space-y-1">
                          {it.comboItems.map((sub) => (
                            <button
                              key={sub.comboItemId}
                              onClick={() =>
                                handleBaristaAction(
                                  'toggleCombo',
                                  itemId,
                                  it.source,
                                  sub.comboItemId
                                )
                              }
                              className="w-full flex items-center justify-between text-xs py-1 px-2 rounded-lg bg-slate-950 border border-slate-800 text-left cursor-pointer"
                            >
                              <span className="flex items-center gap-1.5 text-slate-200">
                                {sub.isCompleted ? (
                                  <CheckSquare size={14} className="text-emerald-400" />
                                ) : (
                                  <Square size={14} className="text-purple-400" />
                                )}
                                <span className={sub.isCompleted ? 'line-through text-slate-400' : ''}>
                                  {sub.productName} ({sub.sizeName})
                                </span>
                              </span>
                              <span className="font-bold text-purple-300">x{sub.quantity}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-3 border-t border-slate-800">
                      {it.status === 'PENDING' && (
                        <>
                          <button
                            onClick={() => handleBaristaAction('start', itemId, it.source)}
                            className="flex-1 py-2.5 rounded-xl bg-sky-500 text-slate-950 text-xs sm:text-sm font-black cursor-pointer"
                          >
                            Bắt đầu pha
                          </button>
                          <button
                            onClick={() => handleBaristaAction('cancel', itemId, it.source)}
                            className="px-3.5 py-2.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs sm:text-sm font-black cursor-pointer"
                          >
                            Hủy
                          </button>
                        </>
                      )}
                      {it.status === 'PREPARING' && (
                        <button
                          onClick={() => handleBaristaAction('complete', itemId, it.source)}
                          className="w-full py-2.5 rounded-xl bg-emerald-500 text-slate-950 text-xs sm:text-sm font-black cursor-pointer"
                        >
                          Hoàn thành món
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: LỊCH ĐẶT BÀN (STAFF BOOKING API)                               */}
      {/* ===================================================================== */}
      {activeTab === 'BOOKINGS' && (
        <div className="space-y-4">
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'ALL', label: `Tất cả (${bookings.length})` },
                { key: 'PENDING', label: `Chờ duyệt (${pendingBookingsCount})` },
                { key: 'APPROVED', label: 'Đã duyệt' },
                { key: 'CANCEL_REQUESTED', label: 'Yêu cầu hủy' },
                { key: 'COMPLETED', label: 'Đã nhận bàn' },
                { key: 'REJECTED', label: 'Từ chối' },
                { key: 'CANCELLED', label: 'Đã hủy' },
              ].map((st) => (
                <button
                  key={st.key}
                  onClick={() => setBookingStatusFilter(st.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black cursor-pointer ${
                    bookingStatusFilter === st.key
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => setShowCreateBookingModal(true)}
                className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer"
              >
                <Plus size={16} /> Thêm Đặt Bàn Mới
              </button>
            </div>
          </div>

          {bookingLoadError ? (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">
              <span>{bookingLoadError}</span>
              <button type="button" onClick={loadBookingsAndMap} className="font-semibold underline">Thử lại</button>
            </div>
          ) : (
            <BookingCalendar bookings={bookings} day={bookingDateFilter} onDayChange={setBookingDateFilter} statusFilter={bookingStatusFilter} />
          )}

          {filteredBookingsList.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredBookingsList.map((bk) => {
                const bid = bk.bookingId ?? bk.id;
                const st = String(bk.status || '').toUpperCase();
                const bkPayStatus = String(bk.paymentStatus || 'UNPAID').toUpperCase();
                const orderedItems = Array.isArray(bk.orderedItems)
                  ? bk.orderedItems
                  : Array.isArray(bk.items)
                  ? bk.items
                  : [];
                const isPrepaid = Boolean(bk.isPrepaid) || isPaidStatus(bkPayStatus);
                const isPartialPaid = bkPayStatus === 'PARTIALLY_PAID';

                return (
                  <div
                    key={bid}
                    id={`booking-detail-${bid}`}
                    className="scroll-mt-8 p-5 rounded-2xl bg-slate-900 border border-slate-800 target:border-amber-400 space-y-3.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-base text-white">
                            #{bid} • {bk.customerName || 'Khách đặt bàn'}
                          </span>
                          <span
                            className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                              st === 'PENDING'
                                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                : st === 'APPROVED'
                                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                                : st === 'CANCEL_REQUESTED'
                                ? 'bg-orange-500/20 text-orange-200 border border-orange-400/40'
                                : st === 'COMPLETED'
                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
                            }`}
                          >
                            {st === 'PENDING'
                              ? 'Chờ duyệt'
                              : st === 'APPROVED'
                              ? 'Đã duyệt'
                              : st === 'CANCEL_REQUESTED'
                              ? 'Yêu cầu hủy'
                              : st === 'COMPLETED'
                              ? 'Đã nhận bàn'
                              : st === 'REJECTED'
                              ? 'Đã từ chối'
                              : st === 'CANCELLED'
                              ? 'Đã hủy'
                              : st}
                          </span>

                          {Boolean(bk.hasPendingItemUpdate) && (
                            <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-purple-500/25 text-purple-200 border border-purple-400/40">
                              ✏️ Chờ duyệt đổi món
                            </span>
                          )}

                          {orderedItems.length > 0 && (
                            <span
                              className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                                isPrepaid
                                  ? 'bg-emerald-600 text-white'
                                  : isPartialPaid
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-amber-500 text-slate-950'
                              }`}
                            >
                              {isPrepaid
                                ? `Đã trả trước (${bk.paymentMethod || 'ONLINE'})`
                                : isPartialPaid
                                ? 'Đã cọc 1 phần'
                                : 'Đặt món - Chưa trả'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Phone size={14} className="text-emerald-400" />
                          <span>{bk.customerPhone || 'Chưa có SĐT'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Mail size={14} className="text-sky-400" />
                          <span>{bk.customerEmail || 'Chưa có Email'}</span>
                        </span>
                      </div>

                      <p className="text-sm text-slate-300 flex items-center gap-3 flex-wrap">
                        <span>
                          Bàn:{' '}
                          <strong className="text-white">
                            {bk.tableName || (bk.tableId ? `Bàn #${bk.tableId}` : 'Chưa xếp bàn')}
                          </strong>
                          {bk.areaName ? ` (${bk.areaName})` : ''}
                        </span>
                        {(bk.numberOfPeople || bk.tableCapacity) && (
                          <span className="inline-flex items-center gap-1">
                            <Users size={14} className="text-slate-400" />{' '}
                            {bk.numberOfPeople
                              ? `${bk.numberOfPeople} khách`
                              : `Sức chứa ${bk.tableCapacity} khách`}
                          </span>
                        )}
                        {bk.orderDetailId && (
                          <span className="text-xs font-bold text-amber-300">
                            • Đơn #{bk.orderDetailId}
                          </span>
                        )}
                      </p>

                      <p className="text-sm text-sky-300 font-bold">
                        Giờ hẹn: {formatDateTime(bk.bookingTime)}
                        {bk.expectedEndTime ? ` → ${formatTime(bk.expectedEndTime)}` : ''}
                      </p>

                      {bk.note && (
                        <p className="text-xs text-amber-300 italic">Ghi chú: {bk.note}</p>
                      )}
                      {bk.cancelReason && (
                        <p className="text-xs text-rose-300 font-semibold">
                          Lý do hủy / từ chối: {bk.cancelReason}
                        </p>
                      )}

                      {/* Danh sách món đặt trước */}
                      {orderedItems.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase text-sky-300 flex items-center gap-1.5">
                              <Utensils size={14} /> Món khách đặt trước ({orderedItems.length} món)
                            </span>
                            {bk.voucherCode && (
                              <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                                Voucher: {bk.voucherCode}
                              </span>
                            )}
                          </div>

                          <div className="space-y-1.5 divide-y divide-slate-800/80">
                            {orderedItems.map((item, iIdx) => {
                              const stBadge =
                                ITEM_STATUS_BADGE[item.status] || ITEM_STATUS_BADGE.PENDING;
                              return (
                                <div
                                  key={`bk-item-${bid}-${item.itemId || iIdx}`}
                                  className="pt-1.5 first:pt-0 flex items-start justify-between gap-2 text-xs sm:text-sm"
                                >
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {item.isCombo && (
                                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-purple-500/25 text-purple-200 border border-purple-400/40">
                                          COMBO
                                        </span>
                                      )}
                                      <span className="font-bold text-slate-100">
                                        {item.productName}
                                        {item.sizeName ? ` (${item.sizeName})` : ''}
                                      </span>
                                      <span className="font-black text-amber-300">
                                        x{item.quantity}
                                      </span>
                                    </div>
                                    {Array.isArray(item.toppings) && item.toppings.length > 0 && (
                                      <p className="text-xs text-sky-300 mt-0.5">
                                        +{' '}
                                        {item.toppings
                                          .map(
                                            (tp) =>
                                              `${tp.toppingName}${
                                                tp.quantity > 1 ? ` x${tp.quantity}` : ''
                                              }`
                                          )
                                          .join(', ')}
                                      </p>
                                    )}
                                    {item.note && (
                                      <p className="text-xs text-amber-300 italic">
                                        Ghi chú: {item.note}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2 shrink-0">
                                    <span
                                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${stBadge.cls}`}
                                    >
                                      {stBadge.label}
                                    </span>
                                    <span className="font-black text-slate-100">
                                      {formatVND(
                                        item.subTotal ??
                                          Number(item.price || 0) * (item.quantity || 1)
                                      )}
                                    </span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          <div className="pt-2 border-t border-dashed border-slate-800 space-y-1 text-xs sm:text-sm">
                            {Number(bk.discountAmount || 0) > 0 && (
                              <div className="flex justify-between text-emerald-300 font-semibold">
                                <span>Giảm giá Voucher:</span>
                                <span>-{formatVND(bk.discountAmount)}</span>
                              </div>
                            )}
                            <div className="flex justify-between items-center font-black">
                              <span className="text-slate-300">Tổng đơn đặt trước:</span>
                              <span className="text-emerald-400">
                                {formatVND(bk.finalAmount ?? bk.totalAmount)}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {(st === 'PENDING' || st === 'APPROVED' || st === 'CANCEL_REQUESTED') && (
                      <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                        {st === 'APPROVED' ? (
                          <select
                            value={bookingTableOverrides[bid] || ''}
                            onChange={(e) =>
                              setBookingTableOverrides((p) => ({ ...p, [bid]: e.target.value }))
                            }
                            className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs sm:text-sm text-slate-200"
                          >
                            <option value="">
                              {bk.tableId
                                ? `Giữ ${bk.tableName || `Bàn #${bk.tableId}`}`
                                : '-- Chọn bàn trống --'}
                            </option>
                            {emptyTables.map((et) => (
                              <option key={et.id} value={et.id}>
                                Đổi sang {et.tableName} ({et.areaName})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs text-slate-400">
                            Xác nhận yêu cầu giữ bàn của khách
                          </span>
                        )}

                        <div className="flex items-center gap-2">
                          {st === 'CANCEL_REQUESTED' && normalizedRole === 'OWNER' && (
                            <button type="button" disabled={processingId === bid} onClick={() => handleUpdateBooking(bid, 'approve-cancel')} className="rounded-xl bg-rose-600 px-3 py-2 text-sm font-bold text-white">
                              Duyệt hủy
                            </button>
                          )}
                          {st === 'PENDING' && (
                            <>
                              <button
                                onClick={() => handleUpdateBooking(bid, 'approve')}
                                disabled={processingId === bid || normalizedRole === 'MANAGER'}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                              >
                                Duyệt
                              </button>
                              <button
                                onClick={() => handleUpdateBooking(bid, 'reject')}
                                disabled={processingId === bid}
                                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                              >
                                Từ chối
                              </button>
                            </>
                          )}
                          {st === 'APPROVED' && (
                            <button
                              onClick={() => handleUpdateBooking(bid, 'check-in')}
                              disabled={processingId === bid}
                              className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-black cursor-pointer"
                            >
                              Check-in Nhận Bàn
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: THU NGÂN & LỊCH SỬ HÓA ĐƠN                                     */}
      {/* ===================================================================== */}
      {activeTab === 'CASHIER' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-black text-lg text-white">
              Lịch Sử Hóa Đơn Đã Thanh Toán ({filteredPaidHistory.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'ALL', label: 'Tất cả' },
                { key: 'CASH', label: 'Tiền mặt' },
                { key: 'PAYPAL', label: 'PayPal' },
              ].map((pm) => (
                <button
                  key={pm.key}
                  onClick={() => setHistoryPaymentFilter(pm.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black cursor-pointer ${
                    historyPaymentFilter === pm.key
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-950 text-slate-300 border border-slate-800'
                  }`}
                >
                  {pm.label}
                </button>
              ))}

              <input
                type="date"
                value={filterDate}
                onChange={(e) => setFilterDate(e.target.value)}
                className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-bold text-slate-100"
              />
            </div>
          </div>

          {filteredPaidHistory.length === 0 ? (
            <div className="py-16 text-center text-sm text-slate-400">
              Chưa có hóa đơn nào thanh toán trong ngày {filterDate}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[640px] overflow-y-auto pr-1">
              {filteredPaidHistory.map((inv, idx) => (
                <div
                  key={inv.orderId || idx}
                  className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-base text-white">
                        Hóa đơn #{inv.orderId}
                      </span>
                      <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-slate-800 text-slate-200">
                        {inv.tableName || 'Mang về'}
                      </span>
                      <span
                        className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                          String(inv.paymentMethod || '').toUpperCase() === 'PAYPAL'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {inv.paymentMethod || 'CASH'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 truncate">
                      Khách: <strong>{inv.customerName || 'Khách lẻ'}</strong> • Thu ngân:{' '}
                      {inv.cashierName || '--'}
                      {inv.paymentTime ? ` • ${formatTime(inv.paymentTime)}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-black text-base text-emerald-400">
                      {formatVND(inv.finalAmount ?? inv.totalAmount)}
                    </span>
                    <button
                      onClick={() => handleOpenInvoiceById(inv.orderId)}
                      className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs sm:text-sm font-bold text-amber-300 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Receipt size={14} /> Xem chi tiết
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* DRAWER CHI TIẾT PHIÊN BÀN (TOÀN BỘ BILL, SIZE, TOPPING, COMBO)        */}
      {/* ===================================================================== */}
      {selectedTableId && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex justify-end">
          <div className="w-full max-w-3xl bg-slate-900 border-l border-slate-700 h-full flex flex-col overflow-hidden shadow-2xl">
            <div className="p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h2 className="text-xl md:text-2xl font-black text-white">
                    {tableSession?.tableName || `Bàn #${selectedTableId}`}
                  </h2>
                  {tableSession?.status && (
                    <span
                      className={`text-xs font-black px-3 py-1 rounded-full border ${
                        (TABLE_STATUS_LABEL[tableSession.status] || TABLE_STATUS_LABEL.OCCUPIED)
                          .badge
                      }`}
                    >
                      {
                        (TABLE_STATUS_LABEL[tableSession.status] || TABLE_STATUS_LABEL.OCCUPIED)
                          .text
                      }
                    </span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-slate-300 mt-1">
                  {tableSession?.areaName || ''}
                  {tableSession?.waiterName ? ` • Phục vụ: ${tableSession.waiterName}` : ''}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                {tableSession &&
                  !['RESERVED', 'OUT_OF_SERVICE', 'PAYMENT_REQUESTED'].includes(
                    tableSession.status
                  ) && (
                    <button
                      onClick={() => openOrderModalForTable(tableSession)}
                      className="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus size={16} /> Gọi Món / Combo
                    </button>
                  )}
                <button
                  onClick={() => {
                    setSelectedTableId(null);
                    setTableSession(null);
                  }}
                  className="p-2.5 rounded-xl bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {sessionLoading && !tableSession ? (
              <LoadingState tone="dark" variant="rows" message="Đang tải chi tiết phiên bàn…" className="p-4 sm:p-5" />
            ) : (
              tableSession && (
                <>
                  <div className="flex-1 overflow-y-auto p-5 space-y-5">
                    {tableSession.bookingInfo && (
                      <div className="p-3.5 rounded-2xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-between gap-3">
                        <div className="space-y-0.5">
                          <p className="text-sm font-black text-sky-200">
                            📅 Đặt bàn #{tableSession.bookingInfo.bookingId}:{' '}
                            {tableSession.bookingInfo.customerName}
                          </p>
                          <p className="text-xs text-sky-300">
                            Giờ đến: {formatTime(tableSession.bookingInfo.bookingTime)}
                            {tableSession.bookingInfo.customerPhone
                              ? ` • ${tableSession.bookingInfo.customerPhone}`
                              : ''}
                            {tableSession.bookingInfo.hasPreOrder ? ' • Có đặt món trước' : ''}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setSelectedTableId(null);
                            setActiveTab('BOOKINGS');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-black shrink-0 cursor-pointer"
                        >
                          Xem đặt bàn
                        </button>
                      </div>
                    )}

                    {tableSession.status !== 'EMPTY' && tableSession.status !== 'RESERVED' && (
                      <div
                        className={`p-3.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center gap-2.5 ${
                          tableSession.canRelease
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                            : 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                        }`}
                      >
                        {tableSession.canRelease ? (
                          <CheckCircle size={18} className="shrink-0" />
                        ) : (
                          <Lock size={18} className="shrink-0" />
                        )}
                        <span>
                          {tableSession.canRelease
                            ? 'Tất cả hóa đơn đã thu & món đã bưng xong. Có thể dọn bàn.'
                            : tableSession.releaseBlockReason}
                        </span>
                      </div>
                    )}

                    {tableSession.status !== 'RESERVED' && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5 relative">
                          <div className="text-xs font-black uppercase text-sky-400 flex items-center gap-1.5">
                            <UserCheck size={15} /> Khách hàng tại bàn
                          </div>
                          {tableSession.customerName ? (
                            <div className="text-sm text-slate-100 font-bold">
                              {tableSession.customerName}{' '}
                              <span className="text-slate-300 font-normal">
                                (
                                {tableSession.customerPhone ||
                                  tableSession.customerEmail ||
                                  'Thành viên'}
                                )
                              </span>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-400">Chưa gán khách thành viên</p>
                          )}
                          <input
                            type="text"
                            placeholder="Tìm SĐT / Email khách..."
                            value={customerKeyword}
                            onChange={(e) => setCustomerKeyword(e.target.value)}
                            className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white"
                          />
                          {customerSearchResults.length > 0 && (
                            <div className="absolute left-4 right-4 top-full mt-1 bg-slate-900 border border-slate-700 rounded-xl shadow-xl z-20 max-h-44 overflow-y-auto divide-y divide-slate-800">
                              {customerSearchResults.map((c) => (
                                <button
                                  key={c.id}
                                  onClick={() => handleAssignCustomer(c)}
                                  className="w-full p-3 text-left hover:bg-slate-800 text-xs sm:text-sm flex justify-between items-center cursor-pointer"
                                >
                                  <span className="font-bold text-white">
                                    {c.fullName || c.name}
                                  </span>
                                  <span className="text-xs text-amber-300">
                                    {c.phone || c.email}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2.5">
                          <div className="text-xs font-black uppercase text-amber-400 flex items-center gap-1.5">
                            <Tag size={15} /> Mã giảm giá (Voucher)
                          </div>
                          <div className="flex gap-2">
                            {(tableSession.bills || []).filter((bill) => bill.paymentStatus === "UNPAID").map((bill) => (
                              <StaffVoucherPicker key={`${bill.source}-${bill.orderId}`} order={bill} showOrderLabel value={bill.voucherCode} onPick={(code) => handleApplyVoucher(bill, code)} disabled={bill.paypalPending} className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50" />
                            ))}
                          </div>
                          {tableSession.voucherCode && (
                            <p className="text-xs text-emerald-300 font-bold">
                              Đang áp dụng: {tableSession.voucherCode}
                            </p>
                          )}
                        </div>
                      </div>
                    )}

                    {hasCompletedItemsOnTable && (
                      <button
                        onClick={handleServeAllItems}
                        className="w-full py-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500 text-emerald-200 hover:text-slate-950 border border-emerald-400/50 text-sm font-black flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <CheckCheck size={18} /> Xác Nhận Bưng Tất Cả Món Đã Pha Xong
                      </button>
                    )}

                    <div className="space-y-3.5">
                      <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-slate-300">
                        Đơn trong phiên · {(tableSession.bills || []).filter((bill) => isPaidStatus(bill.paymentStatus)).length} hóa đơn
                      </h3>

                      {(tableSession.bills || []).length === 0 ? (
                        <div className="py-12 text-center text-sm text-slate-400 bg-slate-950 rounded-2xl border border-slate-800">
                          Chưa có hóa đơn hoặc món nào được gọi trên bàn này
                        </div>
                      ) : (
                        (tableSession.bills || []).map((bill, bIdx) => {
                          const isBillPaid = isPaidStatus(bill.paymentStatus);
                          return (
                            <div
                              key={`${bill.source}-${bill.orderId}-${bIdx}`}
                              className={`rounded-2xl border overflow-hidden ${
                                isBillPaid
                                  ? 'border-emerald-500/40 bg-emerald-950/15'
                                  : 'border-amber-500/40 bg-slate-950'
                              }`}
                            >
                              <div className="px-4 py-3.5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2.5 flex-wrap">
                                    <span className="font-black text-sm sm:text-base text-white">
                                      {isBillPaid ? 'Hóa đơn' : 'Đơn tại bàn'} #{bill.orderId}
                                    </span>
                                    <span
                                      className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                                        isBillPaid
                                          ? 'bg-emerald-500/20 text-emerald-300'
                                          : 'bg-amber-500/20 text-amber-200'
                                      }`}
                                    >
                                      {isBillPaid ? 'ĐÃ THANH TOÁN' : 'CHƯA THANH TOÁN'}
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-300 mt-1">
                                    {bill.startTime ? `Tạo lúc ${formatTime(bill.startTime)} • ` : ''}
                                    {bill.unservedCount > 0
                                      ? `Còn ${bill.unservedCount} món chưa giao`
                                      : 'Đã giao đủ món'}
                                    {bill.discountAmount > 0
                                      ? ` • Giảm ${formatVND(bill.discountAmount)}`
                                      : ''}
                                  </p>
                                </div>

                                <div className="flex items-center gap-2.5">
                                  {isBillPaid && (
                                    <button
                                      onClick={() => handleOpenInvoiceById(bill.orderId)}
                                      className="p-2 rounded-xl bg-slate-800 text-emerald-300 hover:bg-slate-700 cursor-pointer"
                                      aria-label="Xem chi tiết hóa đơn"
                                    >
                                      <Printer size={16} />
                                    </button>
                                  )}
                                  <span className="font-black text-base text-amber-300">
                                    {formatVND(bill.totalAmount)}
                                  </span>
                                </div>
                              </div>

                              <div className="p-4 space-y-3 divide-y divide-slate-800">
                                {(bill.items || []).map((it, iIdx) => {
                                  const itemId = it.itemId || it.id;
                                  const stBadge =
                                    ITEM_STATUS_BADGE[it.status] || ITEM_STATUS_BADGE.PENDING;

                                  return (
                                    <div
                                      key={`${bill.source}-${itemId}-${iIdx}`}
                                      className="pt-3 first:pt-0 flex items-start justify-between gap-3"
                                    >
                                      <div className="min-w-0 flex-1 space-y-1.5">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          {it.isCombo && (
                                            <span className="text-[11px] font-black px-2 py-0.5 rounded bg-purple-500/25 text-purple-200 border border-purple-400/40">
                                              COMBO
                                            </span>
                                          )}
                                          <span className="font-bold text-sm text-white">
                                            {it.productName}
                                            {it.sizeName ? ` (${it.sizeName})` : ''}
                                          </span>
                                          <span
                                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${stBadge.cls}`}
                                          >
                                            {stBadge.label}
                                          </span>
                                        </div>

                                        {Array.isArray(it.toppings) && it.toppings.length > 0 && (
                                          <div className="flex flex-wrap gap-1.5">
                                            {it.toppings.map((tp, tpIdx) => (
                                              <span
                                                key={tpIdx}
                                                className="text-xs px-2.5 py-0.5 rounded-lg bg-sky-500/15 text-sky-200 border border-sky-500/25"
                                              >
                                                + {tp.toppingName} x{tp.quantity || 1} (
                                                {formatVND(tp.price)})
                                              </span>
                                            ))}
                                          </div>
                                        )}

                                        {it.isCombo &&
                                          Array.isArray(it.comboItems) &&
                                          it.comboItems.length > 0 && (
                                            <div className="text-xs text-purple-200 pl-2.5 border-l-2 border-purple-400/50">
                                              {it.comboItems
                                                .map(
                                                  (sub) =>
                                                    `${sub.productName} (${sub.sizeName}) x${sub.quantity}`
                                                )
                                                .join(' • ')}
                                            </div>
                                          )}

                                        <p className="text-xs text-slate-300">
                                          SL:{' '}
                                          <strong className="text-amber-300">x{it.quantity}</strong>{' '}
                                          • Đơn giá: {formatVND(it.price)}
                                        </p>

                                        {it.note && (
                                          <p className="text-xs text-amber-300 italic">
                                            Ghi chú: {it.note}
                                          </p>
                                        )}
                                      </div>

                                      <div className="flex flex-col items-end gap-2 shrink-0">
                                        <span className="font-black text-sm text-slate-100">
                                          {formatVND(Number(it.price || 0) * (it.quantity || 1))}
                                        </span>

                                        <div className="flex items-center gap-1.5">
                                          {it.status === 'COMPLETED' && (
                                            <button
                                              onClick={() =>
                                                handleServeItem(itemId, it.source || bill.source)
                                              }
                                              className="px-3 py-1.5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black cursor-pointer"
                                            >
                                              Bưng ra
                                            </button>
                                          )}
                                          {bill.source === 'ORDER_TABLE' &&
                                            it.status === 'PENDING' && (
                                              <button
                                                onClick={() => handleCancelPendingItem(it)}
                                                className="p-1.5 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500 hover:text-white cursor-pointer"
                                                title="Xóa món"
                                              >
                                                <Trash2 size={15} />
                                              </button>
                                            )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  <div className="p-5 bg-slate-950 border-t border-slate-800 space-y-3">
                    {tableSession.status === 'RESERVED' ? (
                      <button
                        onClick={handleCheckInAtTable}
                        className="w-full py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-sm cursor-pointer"
                      >
                        Check-in Khách Đặt Bàn
                      </button>
                    ) : (
                      <>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-slate-300">
                            Đã thu:{' '}
                            <strong className="text-emerald-400 text-base">
                              {formatVND(tableSession.paidAmount)}
                            </strong>
                          </span>
                          <span className="text-base font-black text-amber-300">
                            Cần thanh toán: {formatVND(tableSession.unpaidAmount)}
                          </span>
                        </div>

                        {tableSession.unpaidBillsCount > 0 && (
                          <div className="space-y-2.5">
                            <input
                              type="email"
                              placeholder="Email nhận hóa đơn điện tử (tùy chọn)..."
                              value={checkoutEmailInput}
                              onChange={(e) => setCheckoutEmailInput(e.target.value)}
                              className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
                            />

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                              <button
                                onClick={handleRequestTablePayment}
                                className="py-3 rounded-xl bg-amber-500/20 hover:bg-amber-500 text-amber-200 hover:text-slate-950 border border-amber-400/50 text-xs sm:text-sm font-black cursor-pointer"
                              >
                                Báo Tính Tiền
                              </button>
                              <button
                                onClick={handleApproveTableInvoice}
                                className="py-3 rounded-xl bg-indigo-500/20 hover:bg-indigo-500 text-indigo-200 hover:text-white border border-indigo-400/50 text-xs sm:text-sm font-black cursor-pointer"
                              >
                                Duyệt yêu cầu thanh toán
                              </button>
                              <button
                                onClick={() => handleCheckoutTable('CASH')}
                                className="py-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                              >
                                Thu Tiền Mặt
                              </button>
                              <button
                                onClick={() => handleCheckoutTable('PAYPAL')}
                                className="py-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                              >
                                Thu PayPal
                              </button>
                            </div>
                          </div>
                        )}

                        <button
                          onClick={handleReleaseTable}
                          className={`w-full py-3 rounded-xl text-sm font-black flex items-center justify-center gap-2 cursor-pointer ${
                            tableSession.canRelease
                              ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          <Trash2 size={16} /> Dọn / Giải Phóng Bàn
                        </button>
                      </>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL GỌI MÓN / COMBO CHO BÀN                                         */}
      {/* ===================================================================== */}
      {showTableOrderModal && orderTargetTable && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="p-4 sm:p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Plus size={22} className="text-emerald-400" />
                <h3 className="font-black text-lg text-white">
                  Gọi Món & Combo Cho{' '}
                  <span className="text-amber-400">{orderTargetTable.tableName}</span>
                </h3>
              </div>
              <button
                onClick={() => setShowTableOrderModal(false)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex-1 grid grid-cols-1 md:grid-cols-3 overflow-hidden">
              <div className="md:col-span-2 p-4 sm:p-5 flex flex-col overflow-hidden border-r border-slate-800 space-y-3.5">
                <div className="relative">
                  <Search
                    size={16}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    placeholder="Tìm tên thức uống hoặc combo..."
                    value={menuSearchTerm}
                    onChange={(e) => setMenuSearchTerm(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white"
                  />
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1 [&::-webkit-scrollbar]:hidden">
                  {[
                    {
                      key: 'ALL',
                      label: `Tất cả (${
                        combos.length +
                        products.filter((p) => p.isAvailable !== false).length
                      })`,
                    },
                    { key: 'COMBO', label: `Combo (${combos.length})` },
                    {
                      key: 'PRODUCT',
                      label: `Tất cả món (${products.filter((p) => p.isAvailable !== false).length})`,
                    },
                    ...menuCategories.map((c) => ({ key: String(c.id), label: c.name })),
                  ].map((cat) => (
                    <button
                      key={cat.key}
                      onClick={() => setMenuCategoryFilter(cat.key)}
                      className={`shrink-0 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black cursor-pointer ${
                        String(menuCategoryFilter) === String(cat.key)
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-950 text-slate-300 border border-slate-800 hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="flex-1 overflow-y-auto space-y-5 pr-1">
                  {filteredMenuCombos.length > 0 && (
                    <div className="space-y-2.5">
                      <p className="text-xs font-black uppercase text-purple-300 flex items-center gap-1.5">
                        <Sparkles size={15} /> Combo Ưu Đãi ({filteredMenuCombos.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {filteredMenuCombos.map((c) => {
                          const hasDiscount = c.originalPrice > c.price;
                          return (
                            <div
                              key={`modal-combo-${c.id}`}
                              onClick={() => addComboToCart(c, 1, 'TABLE')}
                              className="p-3.5 rounded-2xl bg-purple-500/15 border border-purple-500/35 hover:border-purple-400 cursor-pointer flex gap-3.5 items-center transition"
                            >
                              <div className="relative w-16 h-16 shrink-0 rounded-xl overflow-hidden bg-slate-950 border border-purple-500/35">
                                <MediaImage
                                  src={c.imageUrl || DEFAULT_PRODUCT_IMAGE}
                                  alt={c.name}
                                  className="w-full h-full object-cover"
                                />
                                {hasDiscount && c.discountPercent > 0 && (
                                  <span className="absolute top-1 left-1 bg-rose-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                                    -{c.discountPercent}%
                                  </span>
                                )}
                              </div>

                              <div className="flex-1 min-w-0 flex flex-col justify-between">
                                <div>
                                  <span className="text-[10px] font-black px-2 py-0.5 rounded bg-purple-500 text-white">
                                    COMBO
                                  </span>
                                  <h4 className="font-bold text-sm text-white mt-1 line-clamp-1">
                                    {c.name}
                                  </h4>
                                  {!isComboSelectable(c) && <span className="text-xs font-semibold text-rose-500">Không khả dụng</span>}
                                  {c.comboItems?.length > 0 && (
                                    <p className="text-xs text-purple-200 line-clamp-1 mt-0.5">
                                      {c.comboItems
                                        .map(
                                          (ci) =>
                                            `${ci.quantity}x ${ci.productName}${
                                              ci.sizeName ? ` (${ci.sizeName})` : ''
                                            }`
                                        )
                                        .join(' + ')}
                                    </p>
                                  )}
                                </div>
                                <div className="mt-2 flex items-center justify-between">
                                  <div className="flex items-baseline gap-2">
                                    <span className="font-black text-sm text-purple-200">
                                      {formatVND(c.price)}
                                    </span>
                                    {hasDiscount && (
                                      <span className="text-xs text-slate-400 line-through">
                                        {formatVND(c.originalPrice)}
                                      </span>
                                    )}
                                  </div>
                                  <span className="p-1.5 rounded-lg bg-purple-500 text-white">
                                    <Plus size={14} />
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {filteredMenuProducts.length > 0 ? (
                    <div className="space-y-2.5">
                      <p className="text-xs font-black uppercase text-emerald-300">
                        Thực Đơn Đồ Uống ({filteredMenuProducts.length})
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                        {filteredMenuProducts.map((p) => (
                          <div
                            key={`modal-prod-${p.id}`}
                            onClick={() => openProductConfig(p, 'TABLE')}
                            className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 hover:border-emerald-500/60 cursor-pointer flex gap-3.5 items-center transition"
                          >
                            <MediaImage
                              src={p.imageUrl || DEFAULT_PRODUCT_IMAGE}
                              alt={p.name}
                              className="w-16 h-16 shrink-0 rounded-xl object-cover border border-slate-800"
                            />
                            <div className="flex-1 min-w-0 flex flex-col justify-between">
                              <div>
                                <h4 className="font-bold text-sm text-white line-clamp-1">
                                  {p.name}
                                </h4>
                                {p.sizes?.length > 0 && (
                                  <p className="text-xs text-slate-300 mt-0.5 truncate">
                                    Size: {p.sizes.map((s) => s.sizeName).join(', ')}
                                  </p>
                                )}
                              </div>
                              <div className="mt-2 flex items-center justify-between">
                                <span className="font-black text-sm text-emerald-400">
                                  {formatVND(p.price)}
                                </span>
                                <span className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300">
                                  <Plus size={14} />
                                </span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    filteredMenuCombos.length === 0 && (
                      <div className="py-16 text-center text-sm text-slate-400">
                        Không tìm thấy món hoặc combo phù hợp
                      </div>
                    )
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-5 bg-slate-950 flex flex-col justify-between overflow-hidden">
                <div className="space-y-3 flex-1 flex flex-col overflow-hidden">
                  <select
                    value={tableOrderMeta.customerId}
                    onChange={(e) =>
                      setTableOrderMeta((p) => ({ ...p, customerId: e.target.value, voucherCode: "" }))
                    }
                    className="w-full bg-slate-900 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
                  >
                    <option value="">-- Khách lẻ (hoặc chọn thành viên) --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName || c.name} ({c.phone || c.email})
                      </option>
                    ))}
                  </select>

                  <StaffVoucherPicker customerId={tableOrderMeta.customerId} value={tableOrderMeta.voucherCode}
                    onPick={(code) => setTableOrderMeta((previous) => ({ ...previous, voucherCode: code }))}
                    onClear={() => setTableOrderMeta((previous) => ({ ...previous, voucherCode: "" }))} className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50" />

                  <div className="text-xs font-black uppercase text-slate-300">
                    Món đã chọn ({tableOrderCart.length})
                  </div>

                  <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
                    {tableOrderCart.length === 0 ? (
                      <div className="py-12 text-center text-sm text-slate-400">
                        Chưa chọn món nào
                      </div>
                    ) : (
                      tableOrderCart.map((it, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="font-bold text-sm text-white truncate">
                              {it.name} {!it.isCombo ? `(${it.sizeName})` : ''}
                            </p>
                            {it.toppings?.length > 0 && (
                              <p className="text-xs text-sky-300">
                                + {it.toppings.map((t) => t.toppingName || t.name).join(', ')}
                              </p>
                            )}
                            {it.note && (
                              <p className="text-xs text-amber-300 italic">{it.note}</p>
                            )}
                            <p className="text-xs font-bold text-emerald-400 mt-0.5">
                              {formatVND(Number(it.unitPrice || 0) * it.quantity)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => changeDraftQuantity('TABLE', idx, it.quantity - 1, it.quantity)}
                              className="w-7 h-7 rounded-lg bg-slate-800 font-black text-sm cursor-pointer"
                            >
                              -
                            </button>
                            <QuantityInput value={it.quantity} onChange={(value) => changeDraftQuantity('TABLE', idx, value, it.quantity)} />
                            <button
                              onClick={() => changeDraftQuantity('TABLE', idx, it.quantity + 1, it.quantity)}
                              className="w-7 h-7 rounded-lg bg-amber-500 text-slate-950 font-black text-sm cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="pt-3.5 border-t border-slate-800 space-y-3">
                  <div className="flex justify-between items-center text-sm font-black">
                    <span className="text-slate-300">TỔNG CỘNG:</span>
                    <span className="text-lg text-emerald-400">{formatVND(tableOrderTotal)}</span>
                  </div>
                  <button
                    onClick={handleSubmitTableOrder}
                    disabled={tableOrderCart.length === 0}
                    className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black text-sm cursor-pointer"
                  >
                    Xác Nhận Gửi Đơn
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODAL CHỌN SIZE & TOPPING */}
      {configProduct && (
        <div className="fixed inset-0 bg-black/80 z-[60] flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-md p-5 space-y-4">
            <div className="flex justify-between items-center gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <MediaImage
                  src={configSizeObj?.imageUrl || configProduct.imageUrl || DEFAULT_PRODUCT_IMAGE}
                  alt={configProduct.name}
                  className="w-14 h-14 rounded-xl object-cover border border-slate-700 shrink-0"
                />
                <div className="min-w-0">
                  <h3 className="font-black text-lg text-white truncate">{configProduct.name}</h3>
                  <p className="text-sm font-bold text-emerald-400">
                    {formatVND(
                      Number(configSizeObj?.price ?? configProduct.price ?? 0) +
                        configToppings.reduce((s, t) => s + Number(t.price || 0), 0)
                    )}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setConfigProduct(null)}
                className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            {getProductSizes(configProduct).length > 0 && (
              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-slate-300">Chọn Size</label>
                <div className="grid grid-cols-2 gap-2">
                  {getProductSizes(configProduct).map((sz) => {
                    const isAvail = sz.isAvailable ?? true;
                    const szLabel = sz.sizeName || sz.name || 'Size';
                    const isSelected = (configSizeObj?.sizeName || configSizeObj?.name) === szLabel;
                    return (
                      <button
                        key={sz.id || szLabel}
                        disabled={!isAvail}
                        onClick={() => isAvail && setConfigSizeObj(sz)}
                        className={`p-2.5 rounded-xl border text-xs sm:text-sm font-bold flex justify-between cursor-pointer ${
                          !isAvail
                            ? 'bg-slate-950/40 text-slate-600 border-slate-800 line-through cursor-not-allowed'
                            : isSelected
                            ? 'bg-amber-500 text-slate-950 border-amber-400'
                            : 'bg-slate-950 text-slate-200 border-slate-800'
                        }`}
                      >
                        <span>{szLabel}</span>
                        <span>{formatVND(sz.price)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {(configProduct.toppings?.length ? configProduct.toppings : toppings).length > 0 && (
              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-slate-300">Topping</label>
                <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto">
                  {(configProduct.toppings?.length ? configProduct.toppings : toppings)
                    .filter((t) => t.isAvailable !== false)
                    .map((tp) => {
                      const tpId = tp.id ?? tp.toppingId;
                      const tpName = tp.name || tp.toppingName;
                      const active = configToppings.some((x) => x.toppingId === tpId);
                      return (
                        <button
                          key={tpId}
                          onClick={() =>
                            setConfigToppings((prev) =>
                              active
                                ? prev.filter((x) => x.toppingId !== tpId)
                                : [
                                    ...prev,
                                    {
                                      toppingId: tpId,
                                      toppingName: tpName,
                                      price: Number(tp.price || 0),
                                      quantity: 1,
                                    },
                                  ]
                            )
                          }
                          className={`p-2.5 rounded-xl border text-xs font-bold flex justify-between cursor-pointer ${
                            active
                              ? 'bg-sky-500 text-slate-950 border-sky-400'
                              : 'bg-slate-950 text-slate-200 border-slate-800'
                          }`}
                        >
                          <span className="truncate">{tpName}</span>
                          <span>+{formatVND(tp.price)}</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            <input
              type="text"
              placeholder="Ghi chú pha chế (ít đường, nhiều đá...)"
              value={configNote}
              onChange={(e) => setConfigNote(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
            />

            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-slate-300">Số lượng:</span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setConfigQty((q) => Math.max(1, q - 1))}
                  className="w-8 h-8 rounded-lg bg-slate-800 font-black cursor-pointer"
                >
                  -
                </button>
                <QuantityInput value={configQty} onChange={setConfigQty} />
                <button
                  onClick={() => setConfigQty((q) => q + 1)}
                  className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 font-black cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <button
              onClick={() =>
                addProductToCart(
                  configProduct,
                  configSizeObj,
                  configToppings,
                  configQty,
                  configNote,
                  configTarget
                )
              }
              className="w-full py-3.5 rounded-xl bg-emerald-500 text-slate-950 font-black text-sm cursor-pointer"
            >
              Thêm Vào Đơn
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL TẠO ĐẶT BÀN MỚI                                                 */}
      {/* ===================================================================== */}
      {showCreateBookingModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-lg text-amber-400">Tạo Lịch Đặt Bàn Mới</h3>
              <button
                onClick={() => setShowCreateBookingModal(false)}
                className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3">
              <select
                value={bookingForm.customerId}
                onChange={(e) => {
                  const cust = customers.find((c) => String(c.id) === e.target.value);
                  setBookingForm((p) => ({
                    ...p,
                    customerId: e.target.value,
                    customerName: cust ? cust.fullName || cust.name || '' : p.customerName,
                    customerPhone: cust ? cust.phone || '' : p.customerPhone,
                    customerEmail: cust ? cust.email || '' : p.customerEmail,
                  }));
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              >
                <option value="">-- Chọn khách thành viên (hoặc nhập tay bên dưới) --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName || c.name} ({c.phone || c.email})
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Tên khách hàng..."
                  value={bookingForm.customerName}
                  onChange={(e) => setBookingForm((p) => ({ ...p, customerName: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Số điện thoại..."
                  value={bookingForm.customerPhone}
                  onChange={(e) => setBookingForm((p) => ({ ...p, customerPhone: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={bookingForm.tableId}
                  onChange={(e) => setBookingForm((p) => ({ ...p, tableId: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
                >
                  <option value="">-- Chọn bàn (tùy chọn) --</option>
                  {allTablesFlat
                    .filter((t) => t.status !== 'OUT_OF_SERVICE')
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.tableName} ({t.areaName})
                      </option>
                    ))}
                </select>

                <input
                  type="number"
                  min="1"
                  placeholder="Số khách"
                  value={bookingForm.numberOfPeople}
                  onChange={(e) =>
                    setBookingForm((p) => ({ ...p, numberOfPeople: e.target.value }))
                  }
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1">
                  Thời gian khách đến
                </label>
                <input
                  type="datetime-local"
                  value={bookingForm.bookingTime}
                  onChange={(e) => setBookingForm((p) => ({ ...p, bookingTime: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <input
                type="text"
                placeholder="Ghi chú đặt bàn..."
                value={bookingForm.note}
                onChange={(e) => setBookingForm((p) => ({ ...p, note: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />

              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookingForm.autoApprove}
                  onChange={(e) =>
                    setBookingForm((p) => ({ ...p, autoApprove: e.target.checked }))
                  }
                  className="accent-emerald-500 w-4 h-4"
                />
                <span>Tự động duyệt đặt bàn ngay sau khi tạo</span>
              </label>
            </div>

            <button
              onClick={handleCreateBooking}
              className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
            >
              Lưu Lịch Đặt Bàn
            </button>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAL HÓA ĐƠN THANH TOÁN                                              */}
      {/* ===================================================================== */}
      <StaffPayPalQrModal flow={staffPayment} />
      <StaffInvoiceDialog invoice={invoiceModal} onClose={() => setInvoiceModal(null)} />
    </div>
  );
}
