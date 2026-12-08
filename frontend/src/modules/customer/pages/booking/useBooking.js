import { useActionDialog } from '../../../../components/ActionDialog';
import { voucherEligibleAmount } from '../../../../utils/voucherAvailability';
import { useMemo, useState, useRef, useCallback, useEffect, useContext } from 'react';
import { CustomerAuthContext } from '../../../auth/customerAuthContext';
import { customerBookingApi } from '../../../../api/public/publicBookingApi';
import { useProductToppings } from '../order/shared/useProductToppings';
import { useOrderPayment } from '../order/payment/useOrderPayment';
import { DEFAULT_PRODUCT_IMAGE, unwrapApiData } from '../order/shared/orderUtils';
import { publicAreasApi } from '../../../../api/public/publicAreasApi';
import { publicProductApi } from '../../../../api/public/publicProductApi';
import { bookingArrivalNote, getInitialFutureSlot, hasBookingToken as hasToken, readPendingBookingId } from './bookingUtils';
import { getApiErrorMessage } from '../../../../api/apiErrors';
import { useLiveRefresh } from '../../../../api/useLiveRefresh';
import { cartStockError } from '../../../../utils/catalogStock';
import { useOrderWebSocket } from '../order/hooks/useOrderWebSocket';
import { unwrapCatalogList } from '../../components/catalogProducts';
import useCustomerHistory from '../../components/useCustomerHistory';

const getBookingId = (booking) => booking.bookingId;

export function useBooking() {
  const ask = useActionDialog();
  const openAuth = useContext(CustomerAuthContext);
  const signedIn = hasToken();
  const initialTab = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('tab') === 'history' ? 'history' : 'create';
  }, []);

  const [activeTab, setActiveTab] = useState(initialTab);

  // --- 1. NGÀY & GIỜ HẸN ---
  const initialSlot = useMemo(() => getInitialFutureSlot(), []);
  const [currentMonth, setCurrentMonth] = useState(initialSlot.dateObj.getMonth());
  const [currentYear, setCurrentYear] = useState(initialSlot.dateObj.getFullYear());
  const [selectedDateObj, setSelectedDateObj] = useState(initialSlot.dateObj);
  const [selectedHour, setSelectedHour] = useState(initialSlot.hour);
  const [selectedMinute, setSelectedMinute] = useState(initialSlot.minute);
  const [showClockModal, setShowClockModal] = useState(false);
  const [confirmedSlot, setConfirmedSlot] = useState(null);
  const [showPayPalTerms, setShowPayPalTerms] = useState(false);

  // --- 2. KHU VỰC & BÀN ---
  const [areas, setAreas] = useState([]);
  const [selectedAreaId, setSelectedAreaId] = useState(null);
  const [availableTablesMap, setAvailableTablesMap] = useState({});
  const [loadingTables, setLoadingTables] = useState(false);
  const [selectedTable, setSelectedTable] = useState(null);
  const [selectedTables, setSelectedTables] = useState([]);
  const [groupGuests, setGroupGuests] = useState('');
  const totalSeats = selectedTables.reduce((count, table) => count + Number(table.capacity || 4), 0);
  const guests = groupGuests === '' ? totalSeats : Number(groupGuests);
  const validGuestCount = Number.isInteger(guests) && guests >= 1 && guests <= totalSeats;

  // POPUP HỎI ĐẶT MÓN
  const [bookingConfirmation, setBookingConfirmation] = useState(null);
  const [wantPreorder, setWantPreorder] = useState(false);

  // --- 3. SẢN PHẨM, DANH MỤC & TOPPING ---
  const [products, setProducts] = useState([]);
  const [searchKeyword, setSearchKeyword] = useState('');

  // MODAL CHỌN SIZE + TOPPING + GHI CHÚ CHO MÓN
  const [customizingProduct, setCustomizingProduct] = useState(null);
  const { options: productToppingPool, loading: toppingsLoading, failed: toppingsLoadFailed, retry: fetchToppings } =
    useProductToppings(customizingProduct);
  const [customSize, setCustomSize] = useState(null);
  const [customToppings, setCustomToppings] = useState({});
  const [customNote, setCustomNote] = useState('');
  const [customTargetMode, setCustomTargetMode] = useState('CREATE');

  // --- 4. GIỎ HÀNG & VOUCHER ---
  const [cartItems, setCartItems] = useState([]);
  const [voucherCatalog, setVoucherCatalog] = useState({ list: [], error: '', loading: false });
  const [voucherAttempt, setVoucherAttempt] = useState(0);
  const [chosenVoucher, setSelectedVoucher] = useState(null);
  const subTotal = cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const cartEligibleTotal = voucherEligibleAmount(cartItems);
  const applicableVouchers = signedIn && cartEligibleTotal > 0
    ? voucherCatalog.list.filter((voucher) => {
      const amount = voucherEligibleAmount(cartItems, voucher);
      return amount > 0 && (voucher.expired || amount >= Number(voucher.minOrderAmount ?? 0));
    }) : [];
  const selectedVoucher = applicableVouchers.find((voucher) =>
    voucher.code === chosenVoucher?.code && !voucher.expired && voucher.remainingUses !== 0) ?? null;
  const voucherEligibleTotal = selectedVoucher ? voucherEligibleAmount(cartItems, selectedVoucher) : cartEligibleTotal;
  const [paymentMethod, setPaymentMethod] = useState(() => readPendingBookingId() ? 'PAYPAL' : 'CASH');
  const [generalNote, setGeneralNote] = useState('');
  const [isBookingCartOpen, setIsBookingCartOpen] = useState(false);
  const checkVouchers = signedIn && isBookingCartOpen && voucherEligibleTotal > 0;
  const bookingCartButtonRef = useRef(null);
  const [flyingItems, setFlyingItems] = useState([]);
  const finishCartFlight = useCallback((id) => {
    setFlyingItems((items) => items.filter((item) => item.id !== id));
  }, []);

  const clearPreorder = useCallback(() => {
    setWantPreorder(false);
    setIsBookingCartOpen(false);
    setCartItems([]);
    setPaymentMethod('CASH');
    setSelectedVoucher(null);
    setGeneralNote('');
  }, []);

  // --- 5. LỊCH SỬ, CẬP NHẬT ĐẶT BÀN, HỦY & HÓA ĐƠN ---
  const [historyTimeFilter, setHistoryTimeFilter] = useState('UPCOMING');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('ALL');

  // Modal Hủy đơn
  const [cancelModalBooking, setCancelModalBooking] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  // Modal Xem Hóa Đơn
  const [invoiceBooking, setInvoiceBooking] = useState(null);

  // Modal Cập nhật Đặt Bàn
  const [editBooking, setEditBooking] = useState(null);
  const [editDateStr, setEditDateStr] = useState('');
  const [editTimeStr, setEditTimeStr] = useState('');
  const [editAreaId, setEditAreaId] = useState(null);
  const [editTableId, setEditTableId] = useState(null);
  const [editNote, setEditNote] = useState('');
  const [editItems, setEditItems] = useState([]);
  const [editAvailabilityMap, setEditAvailabilityMap] = useState({});
  const [loadingEditTables, setLoadingEditTables] = useState(false);
  const [submittingEdit, setSubmittingEdit] = useState(false);

  const [loadingSubmit, setLoadingSubmit] = useState(false);
  const submitRef = useRef(false);
  const availabilityRef = useRef(0);
  const editAvailabilityRef = useRef(0);
  const [pendingBookingId, setPendingBookingId] = useState(() => readPendingBookingId());
  const [pendingBooking, setPendingBooking] = useState(null);
  const [checkingPending, setCheckingPending] = useState(false);
  const [pendingCancelBusy, setPendingCancelBusy] = useState(false);
  const pendingCancelRef = useRef(false);
  const rememberBooking = useCallback((id) => {
    setPendingBookingId(id ? Number(id) : null);
    if (id) setPaymentMethod('PAYPAL');
    else setPendingBooking(null);
    try {
      if (id) sessionStorage.setItem('pending_paypal_booking_id', String(id));
      else sessionStorage.removeItem('pending_paypal_booking_id');
    } catch { /* storage unavailable */ }
  }, []);
  const [retryingBookingId, setRetryingBookingId] = useState(null);
  const [statusBanner, setStatusBanner] = useState(null);

  const showNotification = useCallback((type, title, message) => {
    setStatusBanner({ type, title, message });
  }, []);

  const bookingDateFormatted = useMemo(() => {
    const y = selectedDateObj.getFullYear();
    const m = String(selectedDateObj.getMonth() + 1).padStart(2, '0');
    const d = String(selectedDateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }, [selectedDateObj]);

  const bookingTimeFormatted = `${selectedHour}:${selectedMinute}`;
  const fullIsoBookingTime = `${bookingDateFormatted}T${bookingTimeFormatted}:00`;

  const isSelectedDateTimeInPast = useMemo(() => {
    const chosen = new Date(`${bookingDateFormatted}T${bookingTimeFormatted}:00`);
    return chosen.getTime() <= Date.now();
  }, [bookingDateFormatted, bookingTimeFormatted]);

  useEffect(() => {
    fetchAreasAndTables();
    fetchMenuData();
  }, []);

  useEffect(() => {
    if (!checkVouchers) return;
    let active = true;
    const load = async () => {
      setVoucherCatalog((current) => ({ ...current, loading: true, error: '' }));
      try {
        const list = unwrapApiData(await customerBookingApi.getMyVouchers());
        if (!Array.isArray(list)) throw new Error('Dữ liệu voucher không hợp lệ.');
        if (active) setVoucherCatalog({ list, loading: false, error: '' });
      } catch (error) {
        if (active) setVoucherCatalog((current) => ({
          ...current, loading: false, error: getApiErrorMessage(error, 'Chưa tải được voucher.'),
        }));
      }
    };
    void load();
    return () => { active = false; };
  }, [checkVouchers, voucherAttempt]);

  const fetchAvailabilityForTime = useCallback(async (isoTime, silent = false) => {
    const requestId = ++availabilityRef.current;
    if (!hasToken()) { setAvailableTablesMap({}); setLoadingTables(false); return; }
    if (!silent) {
      setAvailableTablesMap({});
      setLoadingTables(true);
    }
    try {
      const res = await customerBookingApi.getAvailableTables(isoTime);
      const data = unwrapApiData(res);
      const list = Array.isArray(data) ? data : [];
      const map = {};
      list.forEach((t) => {
        map[t.id] = t;
      });
      if (requestId !== availabilityRef.current) return;
      setAvailableTablesMap(map);

      setSelectedTable((prev) => {
        if (prev && map[prev.id]?.canBook !== true) {
          return null;
        }
        return prev;
      });
    } catch {
      if (requestId === availabilityRef.current && !silent) setAvailableTablesMap({});
    } finally {
      if (requestId === availabilityRef.current) setLoadingTables(false);
    }
  }, []);

  useEffect(() => {
    fetchAvailabilityForTime(fullIsoBookingTime);
  }, [fullIsoBookingTime, fetchAvailabilityForTime, signedIn]);

  const loadBookingHistoryPage = useCallback((page, signal) => customerBookingApi.getMyBookings({
    page, time: historyTimeFilter, status: historyStatusFilter === 'ALL' ? undefined : historyStatusFilter,
  }, signal), [historyStatusFilter, historyTimeFilter]);
  const history = useCustomerHistory(loadBookingHistoryPage, {
    enabled: activeTab === 'history' && signedIn,
    errorMessage: 'Chưa tải được lịch sử đặt bàn.',
    itemId: getBookingId,
  });
  const fetchMyBookingsSafely = history.reload;

  const syncBookingView = () => {
    if (activeTab === 'history') return history.refresh();
    if (!submitRef.current && !pendingBookingId) return fetchAvailabilityForTime(fullIsoBookingTime, true);
  };
  useOrderWebSocket({
    topic: signedIn ? '/topic/booking-availability' : null,
    onMessage: syncBookingView,
    onConnectionChange: (connected) => { if (connected) void syncBookingView(); },
  });
  useLiveRefresh(syncBookingView, {
    enabled: signedIn,
    intervalMs: activeTab === 'history' && history.page > 0 ? undefined : 20000,
  });

  // --- DÙNG CHUNG HOOK THANH TOÁN PAYPAL QR TỪ OrderPaymentModule_3 ---
  const fetchSingleBookingById = useCallback(async (bookingId) => {
    if (!hasToken()) return null;
    const booking = unwrapApiData(await customerBookingApi.getBookingDetail(bookingId));
    if (Number(booking?.bookingId) !== Number(bookingId)) return null;
    if (Number(readPendingBookingId()) === Number(bookingId)) {
      setPendingBooking(booking);
      setPendingBookingId(Number(bookingId));
    }
    return booking;
  }, []);

  const handleBookingPayPalSuccess = useCallback(
    (bookingId, msg) => {
      rememberBooking(null);
      setSelectedTable(null);
      setSelectedTables([]);
      setGroupGuests('');
      clearPreorder();
      showNotification('success', 'Đã đặt bàn và thanh toán PayPal', [msg, bookingArrivalNote].filter(Boolean).join(' '));
      setActiveTab('history');
      fetchMyBookingsSafely();
      fetchAvailabilityForTime(fullIsoBookingTime);
    },
    [rememberBooking, clearPreorder, showNotification, fetchMyBookingsSafely, fetchAvailabilityForTime, fullIsoBookingTime]
  );

  const handleBookingPayPalFailed = useCallback(
    (msg) => {
      rememberBooking(null);
      showNotification('error', 'Đặt bàn chưa được xác nhận', msg);
      fetchAvailabilityForTime(fullIsoBookingTime);
      if (activeTab === 'history') fetchMyBookingsSafely();
    },
    [rememberBooking, activeTab, showNotification, fetchAvailabilityForTime, fullIsoBookingTime, fetchMyBookingsSafely]
  );

  const {
    isCancellingPayment,
    isCheckingPayPal,
    paypalModalData,
    paymentErrorBanner,
    setPaymentErrorBanner,
    openBookingPayPalQr,
    handleClosePayPalModal,
    handleManualCheckPayPal,
    refreshPendingPayment,
    clearPendingPayment,
    setPaypalModalData,
  } = useOrderPayment({
    mode: 'BOOKING',
    onBookingPayPalReturn: rememberBooking,
    onFetchBookingStatus: fetchSingleBookingById,
    onBookingPayPalSuccess: handleBookingPayPalSuccess,
    onBookingPayPalFailed: handleBookingPayPalFailed,
    showToast: (type, message) => showNotification(type === 'error' ? 'error' : 'success', 'Trạng thái thanh toán', message),
  });

  // History không chứa booking PayPal chưa trả; giữ ID để tiếp tục đúng đơn.
  const resumePendingBooking = async () => {
    if (!pendingBookingId || checkingPending || pendingCancelBusy) return;
    setCheckingPending(true);
    try {
      const b = await fetchSingleBookingById(pendingBookingId);
      if (!b) throw new Error('Chưa đọc được đơn đặt bàn.');
      if (b.paymentStatus === 'PAID' || ['CANCELLED', 'REJECTED'].includes(b.status)) {
        await refreshPendingPayment(true, { bookingId: pendingBookingId });
        return;
      }
      if (b.status !== 'PENDING' || b.paymentMethod !== 'PAYPAL' || !b.orderDetailId) throw new Error('Đơn không ở trạng thái chờ PayPal.');
      await openBookingPayPalQr({ bookingId: b.bookingId, orderDetailId: b.orderDetailId, tableName: b.tableName, vndAmount: b.finalAmount });
    } catch (err) {
      setPaymentErrorBanner({ title: 'Chưa thể mở lại giao dịch', message: err?.response?.data?.message || err.message || 'Kiểm tra lại với quán trước khi tạo đơn mới.' });
    } finally { setCheckingPending(false); }
  };

  // Hủy chủ động qua API customer (backend kiểm tra chủ sở hữu + PayPal).
  const cancelPendingBooking = async () => {
    const id = pendingBookingId || paypalModalData?.data?.bookingId;
    if (!id || pendingCancelRef.current) return;
    pendingCancelRef.current = true;
    setPendingCancelBusy(true);
    try {
      if (!(await ask({
        title: 'Hủy giao dịch đặt bàn',
        message: 'Nếu PayPal đã trừ tiền, hãy kiểm tra trạng thái giao dịch trước khi hủy.',
        confirmLabel: 'Hủy giao dịch', danger: true,
      }))) return;
      const booking = Number(pendingBooking?.bookingId) === Number(id)
        ? pendingBooking : await fetchSingleBookingById(id);
      if (booking?.paymentMethod !== 'PAYPAL') throw new Error('Không tìm thấy giao dịch PayPal đang chờ.');
      const result = unwrapApiData(await customerBookingApi.requestCancelBooking(id, 'Khách chủ động hủy giao dịch PayPal'));
      if (result?.status === 'CANCELLED' && result.paymentStatus !== 'PAID') {
        clearPendingPayment(); rememberBooking(null); setPaypalModalData(null); setPaymentErrorBanner(null);
        showNotification('success', 'Đã hủy đơn đặt bàn', 'Máy chủ đã xác nhận hủy đơn chưa thanh toán.');
        void fetchMyBookingsSafely(); void fetchAvailabilityForTime(fullIsoBookingTime);
      } else {
        await refreshPendingPayment(false, { bookingId: id });
        setPaymentErrorBanner({ title: 'Chưa xác nhận hủy', message: 'Kiểm tra trạng thái giao dịch trước khi đặt lại.' });
      }
    } catch (err) {
      setPaymentErrorBanner({ title: 'Chưa xác nhận hủy', message: err?.response?.data?.message || err.message || 'Giữ nguyên giao dịch để đối soát.' });
    } finally { pendingCancelRef.current = false; setPendingCancelBusy(false); }
  };

  // Nhắc lịch trước 15 phút
  useEffect(() => {
    if (!signedIn) return;
    const checkReminder = async () => {
      try {
        const soonBooking = unwrapApiData(await customerBookingApi.getUpcomingReminder());
        const nowMs = Date.now();
        if (soonBooking?.bookingId) {
          const notifiedKey = `reminded_booking_${soonBooking.bookingId}`;
          if (!sessionStorage.getItem(notifiedKey)) {
            sessionStorage.setItem(notifiedKey, '1');
            const mins = Math.max(1, Math.round((new Date(soonBooking.bookingTime).getTime() - nowMs) / 60000));
            showNotification(
              'success',
              'Nhắc Lịch Đặt Bàn',
              `Bạn có hẹn với chúng tôi vào ${mins} phút tới nhé! (${soonBooking.tableName || `Bàn #${soonBooking.tableId}`})`
            );
          }
        }
      } catch { /* A temporary failure will be retried on the next reminder poll. */ }
    };
    const timer = setInterval(checkReminder, 60000);
    return () => clearInterval(timer);
  }, [showNotification, signedIn]);

  const tablesInArea = useMemo(() => {
    if (!selectedAreaId || areas.length === 0) return [];
    const found = areas.find((a) => String(a.id) === String(selectedAreaId));
    const rawTables = found?.tables || [];
    return rawTables.map((t) => {
      const statusInfo = availableTablesMap[t.id];
      return {
        ...t,
        canBook: !loadingTables && statusInfo?.canBook === true,
        unavailableReason: statusInfo?.unavailableReason || null,
        liveStatus: statusInfo?.status || t.status || 'EMPTY',
      };
    });
  }, [selectedAreaId, areas, availableTablesMap, loadingTables]);

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(currentYear, currentMonth, 1);
    const lastDayOfMonth = new Date(currentYear, currentMonth + 1, 0);
    const startDayOfWeek = (firstDayOfMonth.getDay() + 6) % 7;
    const totalDays = lastDayOfMonth.getDate();

    const days = [];
    for (let i = 0; i < startDayOfWeek; i++) days.push(null);
    for (let d = 1; d <= totalDays; d++) days.push(new Date(currentYear, currentMonth, d));
    return days;
  }, [currentMonth, currentYear]);

  const handlePrevMonth = () => {
    if (currentMonth === 0) {
      setCurrentMonth(11);
      setCurrentYear((prev) => prev - 1);
    } else setCurrentMonth((prev) => prev - 1);
  };

  const handleNextMonth = () => {
    if (currentMonth === 11) {
      setCurrentMonth(0);
      setCurrentYear((prev) => prev + 1);
    } else setCurrentMonth((prev) => prev + 1);
  };

  const isTimeSlotPast = (hourStr, minStr) => {
    const now = new Date();
    const isToday = selectedDateObj.toDateString() === now.toDateString();
    if (!isToday) return false;
    const candidate = new Date(selectedDateObj);
    candidate.setHours(Number(hourStr), Number(minStr), 0, 0);
    return candidate.getTime() <= now.getTime();
  };

  const handleSelectDate = (dObj) => {
    setSelectedDateObj(dObj);
    const now = new Date();
    if (dObj.toDateString() === now.toDateString()) {
      const currentChosen = new Date(dObj);
      currentChosen.setHours(Number(selectedHour), Number(selectedMinute), 0, 0);
      if (currentChosen.getTime() <= now.getTime()) {
        const nextSlot = getInitialFutureSlot();
        setSelectedHour(nextSlot.hour);
        setSelectedMinute(nextSlot.minute);
      }
    }
  };

  const fetchAreasAndTables = async () => {
    try {
      const res = await publicAreasApi.getAllAreas();
      const areaList = unwrapApiData(res);
      setAreas(Array.isArray(areaList) ? areaList : []);
    } catch (error) {
      showNotification('error', 'Chưa tải được khu vực', getApiErrorMessage(error, 'Vui lòng tải lại trang để xem các khu vực.'));
    }
  };

  const fetchMenuData = async () => {
    try {
      const products = unwrapCatalogList(await publicProductApi.getAllProducts(false));
      setProducts(products);
    } catch (error) {
      showNotification('error', 'Chưa tải được thực đơn', 'Bạn có thể đặt bàn trước và gọi món khi đến quán.');
    }
  };


  const handleSelectTableClick = (table) => {
    if (!hasToken()) return openAuth();
    if (isSelectedDateTimeInPast) {
      return showNotification(
        'error',
        'Thời gian không hợp lệ',
        'Không thể đặt bàn cho thời điểm trong quá khứ. Vui lòng chọn giờ hẹn tương lai!'
      );
    }
    if (selectedTables.some((selected) => selected.id === table.id)) {
      setSelectedTables((previous) => previous.filter((selected) => selected.id !== table.id));
      return;
    }
    if (confirmedSlot !== fullIsoBookingTime || loadingTables || table.canBook !== true) {
      return showNotification(
        'error',
        'Bàn chưa khả dụng',
        table.unavailableReason || 'Bàn này hiện không thể đặt trong khung giờ bạn chọn.'
      );
    }
    setSelectedTables((previous) => [...previous, table]);
  };

  const confirmTables = () => {
    if (!selectedTables.length || !validGuestCount || loadingTables
        || selectedTables.some((table) => availableTablesMap[table.id]?.canBook !== true)) return;
    setSelectedTable([...selectedTables].sort((a, b) => a.id - b.id)[0]);
    setWantPreorder(cartItems.length > 0);
    setIsBookingCartOpen(false);
  };

  const changeBookingSlot = () => {
    setConfirmedSlot(null);
    setSelectedAreaId(null);
    setSelectedTable(null);
    setSelectedTables([]);
    setGroupGuests('');
  };

  const confirmBookingSlot = () => {
    if (!isSelectedDateTimeInPast) setConfirmedSlot(fullIsoBookingTime);
  };

  const openCustomizeProductModal = (product, preselectedSize = null, targetMode = 'CREATE') => {
    const availableSizes = product.sizes || product.productSizes || product.sizesList || [];
    setCustomTargetMode(targetMode);
    setCustomizingProduct(product);
    if (preselectedSize) {
      setCustomSize(preselectedSize);
    } else if (Array.isArray(availableSizes) && availableSizes.length > 0) {
      setCustomSize(availableSizes[0]);
    } else {
      setCustomSize(null);
    }
    setCustomToppings({});
    setCustomNote('');
  };


  const handleConfirmAddCustomizedItem = (photo) => {
    if (!customizingProduct) return;
    const product = customizingProduct;
    const sizeName = customSize
      ? (typeof customSize === 'string' ? customSize : customSize.sizeName || customSize.name || customSize.size)
      : null;
    const unitBasePrice = customSize && customSize.price ? Number(customSize.price) : Number(product.price);

    const chosenToppingsList = Object.entries(customToppings)
      .filter(([, qty]) => qty > 0)
      .map(([topId, qty]) => {
        const topObj = productToppingPool.find((t) => Number(t.id) === Number(topId));
        return topObj
          ? {
              toppingId: Number(topObj.id),
              toppingName: topObj.name,
              price: Number(topObj.price || 0),
              quantity: qty,
            }
          : null;
      })
      .filter(Boolean);

    const toppingUnitTotal = chosenToppingsList.reduce((sum, t) => sum + t.price * t.quantity, 0);
    const toppingKey = chosenToppingsList.map((t) => `${t.toppingId}x${t.quantity}`).sort().join(',');
    const cartItemId = `${product.id}-${sizeName || 'NOSIZE'}-${toppingKey}-${customNote.trim()}`;

    const newItemObj = {
      cartItemId,
      productId: product.id,
      name: product.name,
      productName: product.name,
      availableQuantity: product.availableQuantity,
      allowVoucher: product.allowVoucher !== false,
      basePrice: unitBasePrice,
      price: unitBasePrice + toppingUnitTotal,
      sizeName,
      toppings: chosenToppingsList,
      quantity: 1,
      note: customNote.trim(),
    };

    if (customTargetMode === 'EDIT') {
      setEditItems((prev) => {
        const existingIndex = prev.findIndex((item) => item.cartItemId === cartItemId);
        if (existingIndex > -1) {
          const updated = [...prev];
          updated[existingIndex] = {
            ...updated[existingIndex],
            quantity: updated[existingIndex].quantity + 1,
          };
          return updated;
        }
        return [...prev, newItemObj];
      });
    } else {
      if (addPreorderItem(newItemObj, photo?.getBoundingClientRect(), photo?.currentSrc) === false) return;
    }

    setCustomizingProduct(null);
  };

  const addPreorderItem = (item, source, image) => {
    const stockError = cartStockError([...cartItems, item]);
    if (stockError) {
      showNotification('error', 'Chưa thể thêm món', stockError);
      return false;
    }
    const cartButton = bookingCartButtonRef.current;
    if (source && cartButton && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const target = cartButton.getBoundingClientRect();
      const flight = {
        id: `${Date.now()}-${Math.random()}`,
        image: image || DEFAULT_PRODUCT_IMAGE,
        startX: source.left + source.width / 2,
        startY: source.top + source.height / 2,
        endX: target.left + target.width / 2,
        endY: target.top + target.height / 2,
      };
      setFlyingItems((items) => [...items, flight]);
    }
    setCartItems((items) => {
      if (!items.some((existing) => existing.cartItemId === item.cartItemId)) return [...items, item];
      return items.map((existing) => existing.cartItemId === item.cartItemId
        ? { ...existing, availableQuantity: item.availableQuantity, comboItems: item.comboItems,
          quantity: existing.quantity + item.quantity } : existing);
    });
  };

  const addPreorderCombo = (combo, source) => {
    return addPreorderItem({
      ...combo,
      cartItemId: `combo-${combo.comboId}-${combo.note}`,
      sizeName: 'Combo',
    }, source, combo.cartImage);
  };

  const handleUpdateQuantity = (cartItemId, delta) => {
    const revised = cartItems.map((item) => item.cartItemId === cartItemId
      ? { ...item, quantity: item.quantity + delta } : item).filter((item) => item.quantity > 0);
    const stockError = delta > 0 && cartStockError(revised);
    if (stockError) {
      showNotification('error', 'Chưa thể đổi số lượng', stockError);
      return;
    }
    setCartItems(revised);
  };

  const handleUpdateItemNote = (cartItemId, noteText) => {
    setCartItems((prev) =>
      prev.map((item) => (item.cartItemId === cartItemId ? { ...item, note: noteText } : item))
    );
  };

  const handleRemoveCartItem = (cartItemId) => {
    setCartItems((prev) => prev.filter((item) => item.cartItemId !== cartItemId));
  };

  let discountAmount = 0;
  if (selectedVoucher) {
    const value = Number(selectedVoucher.discountValue ?? 0);
    if (selectedVoucher.discountType === 'PERCENTAGE') {
      discountAmount = Math.round(voucherEligibleTotal * value) / 100;
      const maxDiscount = Number(selectedVoucher.maxDiscountAmount ?? 0);
      if (maxDiscount > 0) {
        discountAmount = Math.min(discountAmount, maxDiscount);
      }
    } else {
      discountAmount = value;
    }
    discountAmount = Math.max(0, Math.min(voucherEligibleTotal, discountAmount));
  }
  const finalTotal = Math.max(0, Math.round((subTotal - discountAmount) * 100) / 100);
  const checkoutPaymentMethod = finalTotal > 0 ? paymentMethod : 'CASH';

  // GỬI ĐƠN ĐẶT BÀN
  const handleSubmitBooking = async (e, paypalConfirmed = false) => {
    if (e) e.preventDefault();
    if (submitRef.current || pendingBookingId || readPendingBookingId()) {
      if (!submitRef.current) showNotification('error', 'Còn giao dịch PayPal', 'Hãy kiểm tra, mở lại hoặc hủy đơn đang chờ trước khi tạo đơn mới.');
      return;
    }
    if (!hasToken()) return openAuth();
    if (new Date(fullIsoBookingTime).getTime() <= Date.now()) {
      return showNotification('error', 'Đặt Bàn Thất Bại', 'Không thể đặt bàn cho thời gian trong quá khứ!');
    }
    if (confirmedSlot !== fullIsoBookingTime || !selectedTable) {
      return showNotification('error', 'Đặt Bàn Thất Bại', 'Vui lòng chọn bàn bạn muốn thưởng thức!');
    }
    if (loadingTables || selectedTables.some((table) => availableTablesMap[table.id]?.canBook !== true)) {
      return showNotification('error', 'Bàn chưa được xác nhận khả dụng', 'Vui lòng kiểm tra lại ngày giờ và chọn bàn.');
    }
    if (!validGuestCount) return showNotification('error', 'Số khách không hợp lệ', 'Vui lòng chọn đủ chỗ cho số khách.');
    if (wantPreorder && cartItems.length === 0) {
      return showNotification('error', 'Đặt Bàn Thất Bại', 'Vui lòng thêm ít nhất một món hoặc quay lại thông tin đặt bàn.');
    }
    const chosenOption = wantPreorder && voucherCatalog.list.find((voucher) => voucher.code === chosenVoucher?.code);
    if (chosenOption && (chosenOption.expired || chosenOption.remainingUses === 0)) {
      setSelectedVoucher(null);
      return showNotification('error', chosenOption.expired ? 'Voucher đã hết hạn' : 'Hết lượt sử dụng',
        'Bạn có thể chọn mã khác hoặc tiếp tục với giá hiện tại.');
    }

    const bookingPaymentMethod = wantPreorder ? checkoutPaymentMethod : 'CASH';
    if (bookingPaymentMethod === 'PAYPAL' && !paypalConfirmed) {
      setShowPayPalTerms(true);
      return;
    }
    setShowPayPalTerms(false);

    const payload = {
      tableId: Number(selectedTable.id),
      tableIds: selectedTables.map((table) => Number(table.id)),
      bookingTime: fullIsoBookingTime,
      numberOfPeople: guests,
      note: generalNote.trim(),
      isPrepaid: false,
      paymentMethod: bookingPaymentMethod,
      voucherCode: wantPreorder ? selectedVoucher?.code ?? null : null,
      items: wantPreorder
        ? cartItems.map((i) => ({
            productId: i.productId,
            comboId: i.comboId ?? null,
            sizeName: i.sizeName || 'Tiêu chuẩn',
            quantity: i.quantity,
            note: i.note || '',
            toppings: (i.toppings || []).map((t) => ({
              toppingId: t.toppingId,
              quantity: t.quantity,
            })),
          }))
        : [],
    };

    submitRef.current = true;
    setLoadingSubmit(true);
    let createdBooking = null;
    try {
      const res = await customerBookingApi.createBooking(payload);
      const created = unwrapApiData(res);
      if (!created?.bookingId) throw new Error('Máy chủ chưa trả mã đặt bàn. Kiểm tra lại trước khi gửi lần nữa.');
      createdBooking = created;

      if (bookingPaymentMethod === 'PAYPAL') {
        rememberBooking(created.bookingId);
        setPendingBooking(created);
        const orderDetailId = created?.orderDetailId;
        if (!orderDetailId) {
          throw new Error('Không lấy được mã hóa đơn để khởi tạo thanh toán PayPal!');
        }
        await openBookingPayPalQr({
          bookingId: created.bookingId,
          orderDetailId,
          tableName: created.groupTables?.length ? created.groupTables.map((table) => table.tableName).join(', ') : created.tableName || selectedTable.tableName,
          vndAmount: created.finalAmount ?? finalTotal,
        });
        return;
      }

      const area = areas.find((entry) => String(entry.id) === String(selectedAreaId));
      setStatusBanner(null);
      setBookingConfirmation({
        table: created.groupTables?.length ? created.groupTables.map((table) => table.tableName).join(', ') : created.tableName || selectedTable.tableName || 'Bàn ' + selectedTable.id,
        groupBookingId: created.groupBookingId,
        area: created.areaName || area?.name || area?.areaName,
        date: bookingDateFormatted,
        time: bookingTimeFormatted,
        approved: created.status === 'APPROVED',
      });

      changeBookingSlot();
      clearPreorder();
      fetchAvailabilityForTime(fullIsoBookingTime);
    } catch (err) {
      const rawData = err.response?.data;
      if (!createdBooking && err.response?.status === 409 && rawData?.code === 'CONCURRENT_UPDATE') {
        showNotification('error', 'Vui lòng thử lại đặt bàn', 'Dữ liệu vừa thay đổi. Giỏ món vẫn được giữ. Hãy kiểm tra lại bàn rồi gửi lại.');
        fetchAvailabilityForTime(fullIsoBookingTime);
        return;
      }
      const errMsg =
        (typeof rawData === 'string' && rawData) ||
        rawData?.message ||
        rawData?.error ||
        err.message ||
        'Không thể tạo đơn đặt bàn. Vui lòng thử lại!';
      showNotification(
        'error',
        createdBooking ? 'Chưa mở được thanh toán PayPal' : 'Chưa xác nhận được yêu cầu đặt bàn',
        createdBooking ? `${errMsg} Hãy chọn Thử lại PayPal để tiếp tục.` : errMsg
      );
      fetchAvailabilityForTime(fullIsoBookingTime);
    } finally {
      submitRef.current = false;
      setLoadingSubmit(false);
    }
  };

  // --- THANH TOÁN LẠI PAYPAL CHO ĐƠN ĐANG TREO CHƯA TRẢ TIỀN ---
  const handleRetryPayPal = async (b) => {
    if (!b.orderDetailId) {
      return showNotification(
        'error',
        'Thanh Toán Thất Bại!',
        'Không tìm thấy mã hóa đơn liên kết. Vui lòng tạo đơn đặt bàn mới!'
      );
    }
    if (pendingBookingId && Number(pendingBookingId) !== Number(b.bookingId)) return showNotification('error', 'Còn giao dịch đang chờ', 'Hãy xử lý đơn PayPal đang chờ trước.');
    rememberBooking(b.bookingId);
    setPendingBooking(b);
    setRetryingBookingId(b.bookingId);
    try {
      await openBookingPayPalQr({
        bookingId: b.bookingId,
        orderDetailId: b.orderDetailId,
        tableName: b.tableName,
        vndAmount: b.finalAmount,
      });
    } catch (err) {
      showNotification(
        'error',
        'Thanh Toán PayPal Thất Bại!',
        err.message || 'Không thể mở lại cổng thanh toán PayPal!'
      );
    } finally {
      setRetryingBookingId(null);
    }
  };

  // --- CÁC HÀNH ĐỘNG TRÊN TAB LỊCH SỬ ---
  const handleCheckIn = async (bookingId) => {
    try {
      const res = await customerBookingApi.checkInBooking(bookingId);
      showNotification('success', 'Check-in Thành Công!', res.data || res || 'Chúc quý khách ngon miệng!');
      fetchMyBookingsSafely();
    } catch (err) {
      showNotification('error', 'Không thể Check-in', err.response?.data?.message || 'Chưa đến giờ check-in hoặc đơn chưa được duyệt!');
    }
  };

  const handleConfirmCancelRequest = async () => {
    if (!cancelModalBooking) return;
    setSubmittingCancel(true);
    try {
      const isUnpaidPayPalBooking =
        cancelModalBooking.paymentMethod === 'PAYPAL' &&
        cancelModalBooking.paymentStatus !== 'PAID';

      const cancelled = unwrapApiData(await customerBookingApi.requestCancelBooking(
        cancelModalBooking.bookingId,
        cancelReason.trim() || 'Khách hàng yêu cầu hủy lịch đặt bàn'
      ));
      if (isUnpaidPayPalBooking && cancelled?.status !== 'CANCELLED') throw new Error('Chưa xác nhận hủy giao dịch.');
      if (isUnpaidPayPalBooking && Number(cancelModalBooking.bookingId) === Number(pendingBookingId)) { clearPendingPayment(); rememberBooking(null); setPaypalModalData(null); }
      setCancelModalBooking(null);
      setCancelReason('');
      showNotification(
        'success',
        isUnpaidPayPalBooking ? 'Đã Hủy Đơn Đặt Bàn' : 'Đã Gửi Yêu Cầu Hủy',
        isUnpaidPayPalBooking
          ? 'Đơn đặt bàn chưa thanh toán PayPal đã được hủy ngay lập tức!'
          : 'Yêu cầu hủy đơn đặt bàn đã được gửi tới nhân viên để xác nhận!'
      );
      fetchMyBookingsSafely();
      fetchAvailabilityForTime(fullIsoBookingTime);
    } catch (err) {
      showNotification('error', 'Lỗi gửi yêu cầu', err.response?.data?.message || 'Không thể gửi yêu cầu hủy!');
    } finally {
      setSubmittingCancel(false);
    }
  };

  // Mở modal cập nhật Bàn / Khu vực / Thời gian / Món
  const openEditBookingModal = async (b) => {
    const dt = new Date(b.bookingTime);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');

    const dateStr = `${y}-${m}-${d}`;
    const timeStr = `${hh}:${mm}`;

    const matchedArea = areas.find((a) => (a.tables || []).some((t) => Number(t.id) === Number(b.tableId)));

    const mappedItems = (b.items || []).map((it, idx) => ({
      cartItemId: `existing-${idx}-${it.productId}-${it.sizeName || 'NOSIZE'}`,
      productId: it.productId,
      comboId: it.comboId,
      isCombo: it.isCombo,
      name: it.productName,
      productName: it.productName,
      sizeName: it.sizeName,
      quantity: it.quantity,
      note: it.note || '',
      price: it.quantity > 0 ? Number(it.itemTotal || 0) / it.quantity : 0,
      toppings: (it.toppings || []).map((tp) => ({
        toppingId: tp.toppingId,
        toppingName: tp.toppingName,
        quantity: tp.quantity,
        price: tp.price || 0,
      })),
    }));

    setEditBooking(b);
    setEditDateStr(dateStr);
    setEditTimeStr(timeStr);
    setEditAreaId(matchedArea ? matchedArea.id : (areas[0]?.id || null));
    setEditTableId(b.tableId);
    setEditNote(b.note || '');
    setEditItems(mappedItems);
    await checkEditTablesAvailability(`${dateStr}T${timeStr}:00`, b.tableId, `${dateStr}T${timeStr}:00`);
  };

  const checkEditTablesAvailability = async (isoTime, currentOwnTableId, originalIso = editBooking?.bookingTime) => {
    const requestId = ++editAvailabilityRef.current;
    setEditAvailabilityMap({});
    setLoadingEditTables(true);
    try {
      const res = await customerBookingApi.getAvailableTables(isoTime);
      const list = Array.isArray(res.data || res) ? (res.data || res) : [];
      const map = {};
      list.forEach((t) => {
        map[t.id] = Number(t.id) === Number(currentOwnTableId) && originalIso && new Date(isoTime).getTime() === new Date(originalIso).getTime()
          ? { ...t, canBook: true, unavailableReason: null }
          : t;
      });
      if (requestId === editAvailabilityRef.current) setEditAvailabilityMap(map);
    } catch (err) {
    } finally {
      if (requestId === editAvailabilityRef.current) setLoadingEditTables(false);
    }
  };

  const handleUpdateEditItemQty = (cartItemId, delta) => {
    setEditItems((prev) =>
      prev
        .map((it) => {
          if (it.cartItemId === cartItemId) {
            const nextQty = it.quantity + delta;
            return nextQty > 0 ? { ...it, quantity: nextQty } : null;
          }
          return it;
        })
        .filter(Boolean)
    );
  };

  const handleSaveEditBooking = async () => {
    if (!editBooking) return;
    const newIso = `${editDateStr}T${editTimeStr}:00`;
    if (new Date(newIso).getTime() <= Date.now()) {
      return showNotification('error', 'Thời gian không hợp lệ', 'Không thể cập nhật thời gian đặt bàn về quá khứ!');
    }
    if (loadingEditTables || editAvailabilityMap[editTableId]?.canBook !== true) {
      return showNotification('error', 'Bàn chưa được xác nhận', 'Kiểm tra lại khung giờ và bàn muốn chuyển tới.');
    }
    if (!editTableId) {
      return showNotification('error', 'Chưa chọn bàn', 'Vui lòng chọn bàn muốn chuyển tới!');
    }

    setSubmittingEdit(true);
    try {
      const updatedBooking = unwrapApiData(await customerBookingApi.updateBooking(editBooking.bookingId, {
        tableId: Number(editTableId),
        bookingTime: newIso,
        note: editNote,
        items: editItems.map((it) => ({
          productId: it.productId,
          comboId: it.comboId ?? null,
          isCombo: Boolean(it.isCombo),
          sizeName: it.sizeName || 'Tiêu chuẩn',
          quantity: it.quantity,
          note: it.note || '',
          toppings: (it.toppings || []).map((tp) => ({
            toppingId: tp.toppingId,
            quantity: tp.quantity,
          })),
        })),
      }));
      setEditBooking(null);
      showNotification(
        'success',
        'Cập Nhật Thành Công!',
        updatedBooking?.hasPendingItemUpdate ? 'Thông tin đã gửi; thay đổi món đang chờ nhân viên duyệt.' : 'Thông tin đặt bàn đã được máy chủ cập nhật.'
      );
      fetchMyBookingsSafely();
    } catch (err) {
      showNotification(
        'error',
        'Trùng Lịch / Không Thể Cập Nhật',
        err.response?.data?.message || 'Bàn hoặc khung giờ này đã có lịch đặt khác!'
      );
    } finally {
      setSubmittingEdit(false);
    }
  };

  const monthNames = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
  const hoursList = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
  const minutesList = ['00', '15', '30', '45'];

  
  return {
    addPreorderCombo,
    signedIn,
    openAuth,
    bookingSlotConfirmed: confirmedSlot === fullIsoBookingTime,
    confirmBookingSlot,
    changeBookingSlot,
    showPayPalTerms,
    setShowPayPalTerms,
    activeTab,
    productToppingPool,
    toppingsLoading,
    toppingsLoadFailed,
    fetchToppings,
    areas,
    bookingCartButtonRef,
    bookingDateFormatted,
    bookingTimeFormatted,
    calendarDays,
    cancelModalBooking,
    cancelPendingBooking,
    cancelReason,
    cartItems,
    checkEditTablesAvailability,
    checkingPending,
    currentMonth,
    currentYear,
    customNote,
    customSize,
    customToppings,
    customizingProduct,
    discountAmount,
    editAreaId,
    editAvailabilityMap,
    editBooking,
    editDateStr,
    editItems,
    editNote,
    editTableId,
    editTimeStr,
    finalTotal,
    finishCartFlight,
    flyingItems,
    generalNote,
    handleCheckIn,
    handleClosePayPalModal,
    handleConfirmAddCustomizedItem,
    handleConfirmCancelRequest,
    handleManualCheckPayPal,
    handleNextMonth,
    handlePrevMonth,
    handleRemoveCartItem,
    handleRetryPayPal,
    handleSaveEditBooking,
    handleSelectDate,
    handleSelectTableClick,
    handleSubmitBooking,
    handleUpdateEditItemQty,
    handleUpdateItemNote,
    handleUpdateQuantity,
    history,
    historyStatusFilter,
    historyTimeFilter,
    hoursList,
    invoiceBooking,
    isCancellingPayment,
    isCheckingPayPal,
    isBookingCartOpen,
    isSelectedDateTimeInPast,
    isTimeSlotPast,
    loadingEditTables,
    loadingSubmit,
    loadingTables,
    minutesList,
    monthNames,
    openCustomizeProductModal,
    openEditBookingModal,
    paymentErrorBanner,
    paymentMethod: checkoutPaymentMethod,
    paypalModalData,
    pendingBooking,
    pendingBookingId,
    pendingCancelBusy,
    bookingConfirmation,
    setBookingConfirmation,
    products,
    resumePendingBooking,
    retryingBookingId,
    searchKeyword,
    selectedAreaId,
    selectedDateObj,
    selectedHour,
    selectedMinute,
    selectedTable,
    selectedTables,
    setSelectedTables,
    groupGuests,
    setGroupGuests,
    totalSeats,
    validGuestCount,
    confirmTables,
    selectedVoucher,
    setActiveTab,
    setCancelModalBooking,
    setCancelReason,
    setCartItems,
    setCustomNote,
    setCustomSize,
    setCustomToppings,
    setCustomizingProduct,
    setEditAreaId,
    setEditBooking,
    setEditDateStr,
    setEditItems,
    setEditNote,
    setEditTableId,
    setEditTimeStr,
    setGeneralNote,
    setHistoryStatusFilter,
    setHistoryTimeFilter,
    setInvoiceBooking,
    setIsBookingCartOpen,
    setPaymentErrorBanner,
    setPaymentMethod,
    setSearchKeyword,
    setSelectedAreaId,
    setSelectedHour,
    setSelectedMinute,
    setSelectedTable,
    setSelectedVoucher,
    setShowClockModal,
    setStatusBanner,
    setWantPreorder,
    showClockModal,
    statusBanner,
    subTotal,
    submittingCancel,
    submittingEdit,
    tablesInArea,
    vouchers: applicableVouchers,
    matchingVouchers: voucherCatalog.list.filter((voucher) => voucherEligibleAmount(cartItems, voucher) > 0),
    voucherEligibleTotal,
    voucherCatalog,
    retryVouchers: () => setVoucherAttempt((attempt) => attempt + 1),
    wantPreorder
  };
}
