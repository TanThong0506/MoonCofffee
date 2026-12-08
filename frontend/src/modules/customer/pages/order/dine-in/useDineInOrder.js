import { STORE_NAME } from '../../../../../config/storeBrand';
import { useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { QR_TABLE_STORAGE_KEY } from './dineInConstants';
import { useEffect, useState, useRef, useCallback, useContext } from 'react';
import { CustomerAuthContext } from '../../../../auth/customerAuthContext';
import { useCustomerProfile } from '../hooks/useCustomerProfile';
import { formatTimeHHMM, formatFullDateTime, unwrapApiData, ITEM_STATUS_CONFIG, DEFAULT_PRODUCT_IMAGE, buildToppingsSignature } from '../shared/orderUtils';
import { useOrderPayment } from '../payment/useOrderPayment';
import publicOrderApi from '../../../../../api/public/publicOrderApi';
import { useOrderWebSocket } from '../hooks/useOrderWebSocket';
import { cartStockError } from '../../../../../utils/catalogStock';
import { isPaidStatus } from '../../../../../api/paymentStatus';

export const useDineInOrder = ({ tableId: propTableId, bookingId }) => {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const openAuth = useContext(CustomerAuthContext);

  const firstParamValue = Object.values(params || {})[0];
  const urlTableCandidate =
    propTableId ??
    params.tableId ??
    params.id ??
    searchParams.get('tableId') ??
    searchParams.get('table') ??
    firstParamValue;

  const savedQrTableId =
    typeof window !== 'undefined' ? (localStorage.getItem(QR_TABLE_STORAGE_KEY) || localStorage.getItem('smartcoffee_active_qr_table_id')) : null;

  const resolvedTableId = Number(urlTableCandidate ?? savedQrTableId);
  const isMissingTable = !resolvedTableId || Number.isNaN(resolvedTableId);

  useEffect(() => {
    if (!bookingId && resolvedTableId && !Number.isNaN(resolvedTableId)) {
      try {
        localStorage.setItem(QR_TABLE_STORAGE_KEY, String(resolvedTableId));
      } catch {
        // Bỏ qua
      }
    }
  }, [bookingId, resolvedTableId]);

  const { userProfile, staffAccount, loadingProfile, getCustomerEmail } = useCustomerProfile();


  const handleReleaseSavedQrTable = () => {
    if (!bookingId) {
      try {
        localStorage.removeItem(QR_TABLE_STORAGE_KEY);
        localStorage.removeItem('smartcoffee_active_qr_table_id');
      } catch {
        // Bỏ qua
      }
    }
    setTableInfo(null);
    setCurrentOrder(null);
    navigate('/order/takeaway', { replace: true });
  };

  const orderStorageKey = bookingId ? `booking_${bookingId}` : `table_${resolvedTableId}`;
  const cartStorageKey = `smartcoffee_draft_cart_${orderStorageKey}`;
  const billsStorageKey = `smartcoffee_paid_bills_${orderStorageKey}`;

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [tableInfo, setTableInfo] = useState(null);
  const [currentOrder, setCurrentOrder] = useState(null);

  const [localCart, setLocalCart] = useState(() => {
    if (typeof window === 'undefined' || isMissingTable) return [];
    try {
      const saved = localStorage.getItem(cartStorageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [paidBills, setPaidBills] = useState(() => {
    if (typeof window === 'undefined' || isMissingTable) return [];
    try {
      const saved = localStorage.getItem(billsStorageKey);
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const feedbackReceiptOrderId = Number(location.state?.feedbackReceiptOrderId);
  const restoredFeedbackLocationRef = useRef(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [selectedReceiptOrderId, setSelectedReceiptOrderId] = useState(null);
  const [isPrintingReceipt, setIsPrintingReceipt] = useState(false);

  const [selectedComboModal, setSelectedComboModal] = useState(null);

  const [selectedProductModal, setSelectedProductModal] = useState(null);
  const [addToppingTargetItem, setAddToppingTargetItem] = useState(null);
  const [isAddingItemToppings, setIsAddingItemToppings] = useState(false);

  const [searchTerm, setSearchTerm] = useState('');

  const [flyingItems, setFlyingItems] = useState([]);
  const [cartBump, setCartBump] = useState(false);
  const circleCartRef = useRef(null);

  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const submittingOrderRef = useRef(false);
  const [cancellingItemId, setCancellingItemId] = useState(null);

  const currentOrderRef = useRef(null);
  const tableInfoRef = useRef(null);
  const shownReceiptOrderIdsRef = useRef(new Set());

  useEffect(() => {
    currentOrderRef.current = currentOrder;
  }, [currentOrder]);

  useEffect(() => {
    tableInfoRef.current = tableInfo;
  }, [tableInfo]);

  const [isCallStaffOpen, setIsCallStaffOpen] = useState(false);
  const [isCallingStaff, setIsCallingStaff] = useState(false);
  const [callCooldown, setCallCooldown] = useState(0);

  const [wsConnected, setWsConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [bellRinging, setBellRinging] = useState(false);
  const notifDropdownRef = useRef(null);
  const prevItemStatusMapRef = useRef(new Map());

  const [toast, setToast] = useState(null);
  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  const pushNotification = useCallback(
    (title, message, type = 'INFO') => {
      const newNotif = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        message,
        type,
        time: formatTimeHHMM(),
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev].slice(0, 30));
      setBellRinging(true);
      setTimeout(() => setBellRinging(false), 900);
    },
    []
  );

  const clearSessionBills = useCallback(() => {
    setPaidBills([]);
    setIsReceiptModalOpen(false);
    setSelectedReceiptOrderId(null);
    shownReceiptOrderIdsRef.current = new Set();
    try {
      localStorage.removeItem(billsStorageKey);
    } catch {
      // Bỏ qua
    }
  }, [billsStorageKey]);

  const upsertPaidBill = useCallback(
    (billObj, autoOpenModal = false) => {
      const targetOrderId = Number(billObj?.orderId || billObj?.id);
      if (!targetOrderId) return;

      const tInfo = tableInfoRef.current;
      const normalizedBill = {
        ...billObj,
        source: 'ORDER_DETAIL',
        orderId: targetOrderId,
        id: targetOrderId,
        isPaid: true,
        paymentStatus: 'PAID',
        tableName:
          billObj.tableName ||
          tInfo?.tableName ||
          tInfo?.fullTableName ||
          `Bàn #${resolvedTableId}`,
        areaName: billObj.areaName || tInfo?.areaName || '',
        paidAt:
          billObj.paidAt ||
          (billObj.paymentTime ? formatFullDateTime(billObj.paymentTime) : formatFullDateTime()),
      };

      setPaidBills((prev) => {
        const filtered = prev.filter((b) => Number(b.orderId || b.id) !== targetOrderId);
        const updated = [normalizedBill, ...filtered];
        try {
          localStorage.setItem(billsStorageKey, JSON.stringify(updated));
        } catch {
          // Bỏ qua
        }
        return updated;
      });

      if (autoOpenModal && !shownReceiptOrderIdsRef.current.has(targetOrderId)) {
        shownReceiptOrderIdsRef.current.add(targetOrderId);
        setSelectedReceiptOrderId(targetOrderId);
        setIsReceiptModalOpen(true);
      }
    },
    [resolvedTableId, billsStorageKey]
  );

  const observedBillsRef = useRef(null);
  const fetchTableDataRef = useRef(null);
  const paymentRef = useRef(null);

  const triggerPaidReceipt = useCallback(
    (orderSnapshot, fallbackOrderId = null, fallbackTableName = null, paymentMethod = 'PAYPAL') => {
      if (orderSnapshot?.paymentStatus !== 'PAID') return;
      const targetOrderId = fallbackOrderId || orderSnapshot?.id;
      if (!targetOrderId || Number(orderSnapshot.id) !== Number(targetOrderId)) return;
      const tInfo = tableInfoRef.current;

      const receiptObj = {
        orderId: targetOrderId,
        isPaid: true,
        paymentStatus: 'PAID',
        tableName:
          tInfo?.tableName ||
          tInfo?.fullTableName ||
          fallbackTableName ||
          `Bàn #${resolvedTableId}`,
        areaName: tInfo?.areaName || '',
        items: orderSnapshot?.items || [],
        originalTotalAmount: orderSnapshot?.originalTotalAmount ?? orderSnapshot?.totalAmount ?? 0,
        discountAmount: orderSnapshot?.discountAmount || 0,
        voucherCode: orderSnapshot?.voucherCode || null,
        totalAmount: orderSnapshot?.totalAmount || 0,
        paymentMethod: orderSnapshot?.paymentMethod || paymentMethod,
        paidAt: formatFullDateTime(),
      };

      if (targetOrderId) {
        upsertPaidBill(receiptObj, true);
      }
      paymentRef.current?.setPaypalModalData(null);
      if (paymentRef.current?.pendingPayPalOrderIdRef) {
        paymentRef.current.clearPendingPayment?.();
      }
      paymentRef.current?.setPaymentErrorBanner(null);
    },
    [resolvedTableId, upsertPaidBill]
  );

  // Tích hợp module thanh toán dùng chung (OrderPaymentModule_3)
  const payment = useOrderPayment({
    mode: 'DINE_IN',
    tableId: resolvedTableId,
    tableStatus: tableInfo?.status,
    currentOrder,
    setCurrentOrder,
    localCart,
    getCustomerEmail,
    pushNotification,
    showToast,
    onSyncAfterPayment: () => fetchTableDataRef.current?.(),
    onTriggerPaidReceipt: triggerPaidReceipt,
  });

  useEffect(() => {
    paymentRef.current = payment;
  }, [payment]);

  const fetchTableData = useCallback(async () => {
    if (isMissingTable) return;

    try {
      const [infoRes, orderRes] = await Promise.allSettled([
        publicOrderApi.getTableInfo(resolvedTableId),
        publicOrderApi.getCurrentTableOrder(resolvedTableId),
      ]);

      let resolvedStatus = tableInfoRef.current?.status || null;

      if (infoRes.status === 'fulfilled') {
        const infoData = unwrapApiData(infoRes.value);
        if (infoData && (infoData.tableId || infoData.id)) {
          setTableInfo(infoData);
          resolvedStatus = infoData.status;
        }
      }

      if (['EMPTY', 'RESERVED', 'OUT_OF_SERVICE'].includes(resolvedStatus)) {
        observedBillsRef.current = null;
        setCurrentOrder(null);
        clearSessionBills();
        return;
      }

      let latestPaidList = [];
      try {
        const paidRes = await publicOrderApi.getSessionBillsOfTable(resolvedTableId);
        const billsList = unwrapApiData(paidRes);
        if (Array.isArray(billsList)) {
          latestPaidList = billsList.map((b) => ({
            ...b,
            orderId: b.id,
            isPaid: isPaidStatus(b.paymentStatus),
            paidAt: b.paymentTime
              ? formatFullDateTime(b.paymentTime)
              : b.startTime
              ? formatFullDateTime(b.startTime)
              : formatFullDateTime(),
          }));

          const previous = observedBillsRef.current;
          const paidIds = new Set(latestPaidList.filter(b => b.isPaid).map(b => Number(b.orderId)));
          observedBillsRef.current = paidIds;
          if (previous) {
            const newlyPaid = latestPaidList.find(b => b.isPaid && !previous.has(Number(b.orderId)));
            if (newlyPaid && !shownReceiptOrderIdsRef.current.has(Number(newlyPaid.orderId))) {
              shownReceiptOrderIdsRef.current.add(Number(newlyPaid.orderId));
              setSelectedReceiptOrderId(Number(newlyPaid.orderId));
              setIsReceiptModalOpen(true);
              pushNotification('Thanh toán thành công', `Bill #${newlyPaid.orderId} đã thanh toán.`, 'PAYMENT');
            }
          }
          setPaidBills(latestPaidList);
          try {
            if (latestPaidList.length > 0) {
              localStorage.setItem(billsStorageKey, JSON.stringify(latestPaidList));
            } else {
              localStorage.removeItem(billsStorageKey);
            }
          } catch {
            // Bỏ qua
          }
        }
      } catch {
        // Giữ nguyên state hiện tại nếu lỗi mạng tạm thời
      }

      const pendingId = paymentRef.current?.pendingPayPalOrderIdRef?.current;
      if (pendingId && latestPaidList.length > 0) {
        const paidMatch = latestPaidList.find(
          (b) => b.isPaid && Number(b.orderId) === Number(pendingId)
        );
        if (paidMatch) {
          paymentRef.current?.setPaypalModalData(null);
          paymentRef.current.clearPendingPayment?.();
          paymentRef.current?.setPaymentErrorBanner(null);
          if (!shownReceiptOrderIdsRef.current.has(Number(paidMatch.orderId))) {
            shownReceiptOrderIdsRef.current.add(Number(paidMatch.orderId));
            setSelectedReceiptOrderId(Number(paidMatch.orderId));
            setIsReceiptModalOpen(true);
          }
        }
      }

      if (orderRes.status === 'fulfilled') {
        const orderData = unwrapApiData(orderRes.value);
        const validOrder = orderData?.id && orderData.paymentStatus !== 'PAID' && orderData.items?.length ? orderData : null;

        const prevOrder = currentOrderRef.current;
        if (!validOrder && prevOrder && prevOrder.id) {
          const matchedPaid = latestPaidList.find((b) => b.isPaid && Number(b.orderId) === Number(prevOrder.id));
          if (matchedPaid) {
            triggerPaidReceipt(matchedPaid, matchedPaid.orderId, null, matchedPaid.paymentMethod || (pendingId ? 'PAYPAL' : 'CASH'));
          }
        }

        const prevMap = prevItemStatusMapRef.current;
        const nextMap = new Map();

        if (validOrder?.items) {
          validOrder.items.forEach((item) => {
            const trackKey = `active-${item.id}`;
            const labelName = item.comboName || item.productName;
            if (prevMap.size > 0) {
              const oldStatus = prevMap.get(trackKey);
              if (oldStatus && oldStatus !== item.status) {
                const statusLabel = ITEM_STATUS_CONFIG[item.status]?.label || item.status;
                pushNotification('Cập nhật món', `${labelName} → ${statusLabel}`, 'ORDER_STATUS');
              }
            }
            nextMap.set(trackKey, item.status);
          });
        }

        latestPaidList.forEach((bill) => {
          (bill.items || []).forEach((item) => {
            const trackKey = `bill-${bill.orderId}-${item.id}`;
            const labelName = item.comboName || item.productName;
            if (prevMap.size > 0) {
              const oldStatus = prevMap.get(trackKey);
              if (oldStatus && oldStatus !== item.status) {
                const statusLabel = ITEM_STATUS_CONFIG[item.status]?.label || item.status;
                pushNotification('Cập nhật món', `${labelName} → ${statusLabel}`, 'ORDER_STATUS');
              }
            }
            nextMap.set(trackKey, item.status);
          });
        });

        prevItemStatusMapRef.current = nextMap;
        setCurrentOrder(validOrder);

      }
    } catch (error) {
      console.error('Lỗi tải dữ liệu bàn:', error);
    }
  }, [
    isMissingTable,
    resolvedTableId,
    billsStorageKey,
    userProfile,
    getCustomerEmail,
    clearSessionBills,
    pushNotification,
    triggerPaidReceipt,
  ]);

  useEffect(() => {
    fetchTableDataRef.current = fetchTableData;
  }, [fetchTableData]);

  const handleRequestPrintReceipt = async (orderId = null, printAll = false) => {
    if (isMissingTable || isPrintingReceipt) return;
    setIsPrintingReceipt(true);
    try {
      await publicOrderApi.requestPrintReceipt(resolvedTableId, orderId, printAll);
      showToast(
        'success',
        printAll
          ? 'Đã gửi yêu cầu in GỘP tất cả hóa đơn trong phiên tới thu ngân!'
          : `Đã gửi yêu cầu in Hóa đơn #${orderId || ''} tới thu ngân!`
      );
    } catch (error) {
      showToast('error', error?.response?.data?.message || 'Không thể gửi yêu cầu in hóa đơn!');
    } finally {
      setIsPrintingReceipt(false);
    }
  };

  useEffect(() => {
    if (isMissingTable) return;
    try {
      if (localCart.length > 0) {
        localStorage.setItem(cartStorageKey, JSON.stringify(localCart));
      } else {
        localStorage.removeItem(cartStorageKey);
      }
    } catch {
      // Bỏ qua
    }
  }, [localCart, cartStorageKey, isMissingTable]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (callCooldown <= 0) return;
    const timer = setInterval(() => {
      setCallCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [callCooldown]);

  useEffect(() => {
    if (isMissingTable) return;
    fetchTableData();
    const interval = setInterval(fetchTableData, 8000);

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        fetchTableData();
      }
    };

    window.addEventListener('pageshow', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('pageshow', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [isMissingTable, fetchTableData]);

  // WebSocket đồng bộ trạng thái món & PayPal tại bàn
  useOrderWebSocket({
    topic: isMissingTable ? null : `/topic/table/${resolvedTableId}`,
    onMessage: (frame) => {
          try {
            const payload = JSON.parse(frame.body);
            const msg =
              payload.message || payload.content || 'Đơn hàng của bạn vừa có cập nhật mới!';
            const title = payload.title || 'Thông báo từ quán';

            if (payload.type === 'TABLE_RELEASED') {
              clearSessionBills();
              setCurrentOrder(null);
              fetchTableData();
              return;
            }

            if (payload.type === 'TABLE_UPDATED') {
              if (payload.message) pushNotification(title, payload.message, payload.type);
              void fetchTableData();
              return;
            }

            if (['PAYMENT_FAILED', 'PAYPAL_FAILED', 'PAYMENT_CANCELLED',
              'ORDER_PAID', 'PAYMENT_COMPLETED', 'PAYMENT_SUCCESS'].includes(payload.type)) {
              // Socket chỉ báo có thay đổi. Không tự đánh dấu PAID từ dữ liệu sự kiện.
              const pendingId = paymentRef.current?.pendingPayPalOrderIdRef?.current;
              if (pendingId && Number(payload.orderId) === Number(pendingId)) {
                void paymentRef.current?.refreshPendingPayment?.(false);
              }
              void fetchTableData();
              return;
            }
            pushNotification(title, msg, payload.type || 'SOCKET');

            fetchTableData();
          } catch {
            if (frame.body) {
              pushNotification('Thông báo từ quán', frame.body, 'SOCKET');
              fetchTableData();
            }
          }
    },
    onConnectionChange: (connected) => {
      setWsConnected(connected);
      if (connected) void fetchTableData();
    },
  });

  const handleAddToCart = (newItem, sourceRect) => {
    if (tableInfoRef.current?.reservation?.isAvailable === false) {
      showToast('error', tableInfoRef.current.reservation.message);
      return;
    }
    const stockError = cartStockError([...localCart, newItem]);
    if (stockError) {
      showToast('error', stockError);
      return false;
    }
    const targetEl = circleCartRef.current;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (sourceRect && targetEl && !reducedMotion) {
      const targetRect = targetEl.getBoundingClientRect();
      const flyId = `${Date.now()}-${Math.random()}`;
      setFlyingItems((prev) => [
        ...prev,
        {
          id: flyId,
          image: newItem.cartImage || DEFAULT_PRODUCT_IMAGE,
          startX: sourceRect.left + sourceRect.width / 2,
          startY: sourceRect.top + sourceRect.height / 2,
          endX: targetRect.left + targetRect.width / 2,
          endY: targetRect.top + targetRect.height / 2,
        },
      ]);
    } else if (!reducedMotion) {
      setCartBump(true);
      setTimeout(() => setCartBump(false), 500);
    }

    const newToppingSig = buildToppingsSignature(newItem.toppings);

    setLocalCart((prev) => {
      const existingIdx = prev.findIndex((item) => {
        if (newItem.isCombo || item.isCombo) {
          return (
            Boolean(item.isCombo) === Boolean(newItem.isCombo) &&
            Number(item.comboId) === Number(newItem.comboId) &&
            (item.note || '') === (newItem.note || '')
          );
        }
        return (
          item.productId === newItem.productId &&
          item.sizeName === newItem.sizeName &&
          (item.note || '') === (newItem.note || '') &&
          buildToppingsSignature(item.toppings) === newToppingSig
        );
      });
      if (existingIdx > -1) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          availableQuantity: newItem.availableQuantity,
          comboItems: newItem.comboItems,
          quantity: updated[existingIdx].quantity + newItem.quantity,
        };
        return updated;
      }
      return [...prev, newItem];
    });
  };

  const handleFlyComplete = (flyId) => {
    setFlyingItems((prev) => prev.filter((item) => item.id !== flyId));
    setCartBump(true);
    setTimeout(() => setCartBump(false), 500);
  };

  const handleUpdateLocalQty = (idx, delta) => {
    const revised = localCart
      .map((item, i) => (i === idx ? { ...item, quantity: item.quantity + delta } : item))
      .filter((item) => item.quantity > 0);
    const stockError = delta > 0 && cartStockError(revised);
    if (stockError) {
      showToast('error', stockError);
      return;
    }
    setLocalCart(revised);
  };

  const handleRemoveFromLocalCart = (idxToRemove) => {
    setLocalCart((prev) => prev.filter((_, i) => i !== idxToRemove));
  };

  const handleSubmitOrder = async (paymentMethod = null) => {
    if (isMissingTable) {
      showToast('error', 'Vui lòng quét mã QR tại bàn hoặc chuyển sang chế độ Đặt mang về!');
      return;
    }
    if (localCart.length === 0 || submittingOrderRef.current) return;
    if (tableInfo?.reservation?.isAvailable === false) {
      showToast('error', tableInfo.reservation.message);
      return;
    }

    if (tableInfo?.status === 'PAYMENT_REQUESTED') {
      showToast(
        'error',
        'Bàn đang chờ thanh toán. Hãy hủy yêu cầu nếu muốn gọi thêm món!'
      );
      return;
    }

    submittingOrderRef.current = true;
    setIsSubmittingOrder(true);
    payment.setPaymentErrorBanner(null);
    try {
      const email = getCustomerEmail();
      const res = await publicOrderApi.placeOrder(
        {
          tableId: resolvedTableId,
          customerEmail: email,
          items: localCart,
        },
        email
      );

      const createdOrder = unwrapApiData(res);
      if (!createdOrder?.id) throw new Error('Máy chủ chưa xác nhận tạo đơn. Vui lòng kiểm tra lại đơn hàng.');
      if (createdOrder && createdOrder.id) {
        setCurrentOrder(createdOrder);
      }

      setLocalCart([]);
      localStorage.removeItem(cartStorageKey);
      showToast('success', `Đã gửi món cho ${tableLabel}. Vui lòng chờ phục vụ xác nhận.`);
      if (paymentMethod) {
        await payment.handleRequestPayment(paymentMethod, () => setIsCartOpen(false), createdOrder);
      } else {
        await fetchTableData();
      }
    } catch (error) {
      const msg =
        error?.response?.data?.message || error?.message || 'Không thể gửi đơn. Vui lòng thử lại!';
      showToast('error', msg);
    } finally {
      submittingOrderRef.current = false;
      setIsSubmittingOrder(false);
    }
  };

  const handleConfirmAddToppingsToOrderedItem = async (orderItemId, toppingRequests) => {
    if (!canModifyCurrentItems) { showToast('error', 'Bill đang khóa hoặc không xác định được nguồn món.'); return; }
    if (!orderItemId || !toppingRequests?.length || isAddingItemToppings) return;
    setIsAddingItemToppings(true);
    try {
      const res = await publicOrderApi.addToppingsToOrderItem(orderItemId, toppingRequests);
      const updatedOrder = unwrapApiData(res);
      if (updatedOrder && updatedOrder.id) {
        setCurrentOrder(updatedOrder);
      }
      setAddToppingTargetItem(null);
      showToast('success', 'Đã thêm topping vào món thành công!');
      await fetchTableData();
    } catch (error) {
      const msg = error?.response?.data?.message || 'Không thể thêm topping lúc này!';
      showToast('error', msg);
    } finally {
      setIsAddingItemToppings(false);
    }
  };

  const handleCancelApiItem = async (orderItemId) => {
    if (!canModifyCurrentItems) { showToast('error', 'Bill đang khóa hoặc không xác định được nguồn món.'); return; }
    setCancellingItemId(orderItemId);
    try {
      await publicOrderApi.cancelOrderItem(orderItemId);
      showToast('success', 'Đã hủy mục khỏi đơn hàng');
      await fetchTableData();
    } catch (error) {
      const msg = error?.response?.data?.message || 'Món đã được pha chế, không thể hủy!';
      showToast('error', msg);
    } finally {
      setCancellingItemId(null);
    }
  };

  const handleApplyVoucher = async (code) => {
    const res = await publicOrderApi.applyVoucher(resolvedTableId, code);
    const updatedOrder = unwrapApiData(res);
    if (updatedOrder?.id) {
      setCurrentOrder(updatedOrder);
    } else {
      await fetchTableData();
    }
    showToast('success', `Đã áp dụng mã ${code}`);
  };

  const handleConfirmCallStaff = async (message) => {
    if (isMissingTable || isCallingStaff) return;
    setIsCallingStaff(true);
    try {
      await publicOrderApi.callStaff(resolvedTableId, message);
      setCallCooldown(30);
      setIsCallStaffOpen(false);
      showToast('success', 'Đã gửi yêu cầu gọi phục vụ. Vui lòng chờ nhân viên xác nhận.');
    } catch (error) {
      const msg =
        error?.response?.data?.message || 'Bạn vừa gọi nhân viên, vui lòng đợi giây lát!';
      const match = msg.match(/(\d+)\s*giây/);
      if (match) setCallCooldown(Number(match[1]));
      showToast('error', msg);
    } finally {
      setIsCallingStaff(false);
    }
  };

  const canModifyCurrentItems = Boolean(currentOrder?.id) && currentOrder.source === 'ORDER_TABLE' && tableInfo?.status === 'OCCUPIED';
  const activeCurrentBill =
    !isMissingTable &&
    currentOrder &&
    currentOrder.id &&
    (currentOrder.items || []).some((i) => i.status !== 'CANCELLED')
      ? { ...currentOrder, orderId: currentOrder.id, isPaid: isPaidStatus(currentOrder.paymentStatus), paymentStatus: currentOrder.paymentStatus || 'UNPAID', canModifyItems: canModifyCurrentItems }
      : null;

  const sessionBills = !isMissingTable
    ? [
        ...(activeCurrentBill ? [activeCurrentBill] : []),
        ...paidBills
          .filter((b) => {
            const billId = Number(b.orderId || b.id);
            return !activeCurrentBill || activeCurrentBill.source !== (b.source || 'ORDER_DETAIL') || billId !== Number(activeCurrentBill.orderId);
          })
          .map((b) => ({
            ...b,
            orderId: b.orderId || b.id,
            isPaid: isPaidStatus(b.paymentStatus),
            canModifyItems: false,
          })),
      ]
    : [];

  useEffect(() => {
    if (!feedbackReceiptOrderId || restoredFeedbackLocationRef.current === location.key) return;
    if (!['OCCUPIED', 'PAYMENT_REQUESTED'].includes(tableInfo?.status)) return;
    const hasReceipt = paidBills.some((bill) =>
      bill.source === 'ORDER_DETAIL' &&
      isPaidStatus(bill.paymentStatus) &&
      Number(bill.id ?? bill.orderId) === feedbackReceiptOrderId
    );
    if (!hasReceipt) return;
    restoredFeedbackLocationRef.current = location.key;
    setSelectedReceiptOrderId(feedbackReceiptOrderId);
    setIsReceiptModalOpen(true);
  }, [feedbackReceiptOrderId, location.key, paidBills, tableInfo?.status]);

  const handleOpenPaidBillsModal = (billId = null) => {
    if (sessionBills.length === 0) return;
    const targetId = billId || sessionBills[0]?.orderId || sessionBills[0]?.id || null;
    setSelectedReceiptOrderId(targetId);
    setIsReceiptModalOpen(true);
    fetchTableData();
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleToggleNotif = () => {
    setIsNotifOpen((prev) => {
      const next = !prev;
      if (next) {
        setNotifications((list) => list.map((n) => ({ ...n, read: true })));
      }
      return next;
    });
  };

  const totalLocalQty = localCart.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const totalOrderedQty = (currentOrder?.items || [])
    .filter((item) => item.status !== 'CANCELLED')
    .reduce((sum, item) => sum + (item.quantity || 1), 0);
  const totalCartItemsCount = totalLocalQty + totalOrderedQty;

  const isOutOfService = tableInfo?.status === 'OUT_OF_SERVICE';

  const tableLabel = isMissingTable
    ? 'Chưa quét mã bàn'
    : tableInfo?.tableName || tableInfo?.fullTableName || `Bàn #${resolvedTableId}`;

  const areaLabel = isMissingTable
    ? 'Vui lòng quét QR tại bàn hoặc đặt mang về'
    : tableInfo?.areaName || `Không gian ${STORE_NAME}`;
  return {
    navigate,
    isMissingTable,
    resolvedTableId,
    userProfile,
    staffAccount,
    loadingProfile,
    handleGoAuth: openAuth,
    handleReleaseSavedQrTable,
    isCartOpen,
    setIsCartOpen,
    tableInfo,
    currentOrder,
    localCart,
    isReceiptModalOpen,
    setIsReceiptModalOpen,
    selectedReceiptOrderId,
    feedbackReceiptOrderId,
    setSelectedReceiptOrderId,
    isPrintingReceipt,
    selectedComboModal,
    setSelectedComboModal,
    selectedProductModal,
    setSelectedProductModal,
    addToppingTargetItem,
    setAddToppingTargetItem,
    isAddingItemToppings,
    searchTerm,
    setSearchTerm,
    flyingItems,
    cartBump,
    circleCartRef,
    isSubmittingOrder,
    cancellingItemId,
    isCallStaffOpen,
    setIsCallStaffOpen,
    isCallingStaff,
    callCooldown,
    wsConnected,
    notifications,
    setNotifications,
    isNotifOpen,
    bellRinging,
    notifDropdownRef,
    toast,
    payment,
    handleRequestPrintReceipt,
    handleAddToCart,
    handleFlyComplete,
    handleUpdateLocalQty,
    handleRemoveFromLocalCart,
    handleSubmitOrder,
    handleConfirmAddToppingsToOrderedItem,
    handleCancelApiItem,
    loadVoucherOptions: () => publicOrderApi.getAvailableVouchers(resolvedTableId),
    handleApplyVoucher,
    handleConfirmCallStaff,
    activeCurrentBill,
    canModifyCurrentItems,
    sessionBills,
    handleOpenPaidBillsModal,
    unreadCount,
    handleToggleNotif,
    totalCartItemsCount,
    isOutOfService,
    tableLabel,
    areaLabel
  };
};
