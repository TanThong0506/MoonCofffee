import { useLocation } from 'react-router-dom';
import { useCustomerProfile } from '../hooks/useCustomerProfile';
import { formatTimeHHMM, unwrapApiData, DEFAULT_PRODUCT_IMAGE, buildToppingsSignature } from '../shared/orderUtils';
import { useState, useRef, useEffect, useCallback, useContext } from 'react';
import { CustomerAuthContext } from '../../../../auth/customerAuthContext';
import { TAKEAWAY_CART_STORAGE_KEY } from './takeawayConstants';
import { forgetTakeawayOrder, getTakeawayStage, readTakeawayOrders, storeTakeawayOrder, TAKEAWAY_ORDER_PREFIX } from './takeawayOrders';
import publicOrderApi from '../../../../../api/public/publicOrderApi';
import { useOrderWebSocket } from '../hooks/useOrderWebSocket';
import { useLiveRefresh } from '../../../../../api/useLiveRefresh';
import { cartStockError } from '../../../../../utils/catalogStock';
import { saveTakeawayAccess } from '../../../../../api/public/takeawayOrderApi';

export const useTakeawayOrder = () => {
  const location = useLocation();
  const openAuth = useContext(CustomerAuthContext);

  const { userProfile, staffAccount, loadingProfile } = useCustomerProfile();


  const [isCartOpen, setIsCartOpen] = useState(false);
  const [orders, setOrders] = useState(readTakeawayOrders);
  const ordersRef = useRef(orders);
  const callbackOrderId = Number(new URLSearchParams(location.search).get('orderId'));
  const callbackOrder = orders.find(order => Number(order.id) === callbackOrderId);
  const [selectedOrderId, setSelectedOrderId] = useState(callbackOrderId || null);
  const currentOrder = orders.find(order => Number(order.id) === Number(selectedOrderId)) ?? callbackOrder ?? orders[0];

  useEffect(() => {
    if (callbackOrderId) setSelectedOrderId(callbackOrderId);
  }, [callbackOrderId]);

  const replaceOrders = useCallback((next) => {
    ordersRef.current = next;
    setOrders(next);
  }, []);

  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === null || event.key.startsWith(TAKEAWAY_ORDER_PREFIX)) replaceOrders(readTakeawayOrders());
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [replaceOrders]);

  const [localCart, setLocalCart] = useState(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem(TAKEAWAY_CART_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [selectedComboModal, setSelectedComboModal] = useState(null);
  const [selectedProductModal, setSelectedProductModal] = useState(null);

  const [searchTerm, setSearchTerm] = useState('');

  const [flyingItems, setFlyingItems] = useState([]);
  const [cartBump, setCartBump] = useState(false);
  const circleCartRef = useRef(null);

  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const submittingRef = useRef(false);

  const [notifications, setNotifications] = useState([]);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [bellRinging, setBellRinging] = useState(false);
  const notifDropdownRef = useRef(null);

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

  const updateTrackedOrder = useCallback((order) => {
    const previous = ordersRef.current.find(item => Number(item.id) === Number(order?.id));
    if (!previous || (previous.paymentStatus === 'PAID' && order.paymentStatus !== 'PAID')) return;
    const previousStage = getTakeawayStage(previous);
    const stage = getTakeawayStage(order);
    if (['SERVED', 'CANCELLED'].includes(previousStage) && previousStage !== stage) return;
    if (JSON.stringify(previous) === JSON.stringify(order)) return;

    replaceOrders(ordersRef.current.map(item => item === previous ? order : item));
    storeTakeawayOrder(order);
    const previousCancelled = new Set((previous.cancelledItems ?? []).map((item) => item.itemId));
    for (const item of order.cancelledItems ?? []) {
      if (!previousCancelled.has(item.itemId)) {
        pushNotification(`Đơn #${order.id} · Quán đã hủy món`, `${item.productName} · ${item.reason}`, 'ITEM_CANCELLED');
      }
    }
    const messages = {
      PREPARING: 'Pha chế đã bắt đầu làm món.',
      READY: 'Đã pha xong. Nhân viên sẽ giao món.',
      SERVED: 'Nhân viên đã giao món.',
      CANCELLED: 'Đơn đã hủy.',
    };
    const message = messages[stage]
      ?? (previous.paymentStatus !== 'PAID' && order.paymentStatus === 'PAID' ? 'Đã thanh toán và chuyển tới pha chế.' : null);
    if (stage !== previousStage && message) {
      pushNotification(`Đơn #${order.id}`, `Đơn #${order.id} · ${message}`, 'ORDER_UPDATE');
    }
  }, [pushNotification, replaceOrders]);

  const syncInFlight = useRef(new Map());
  const syncOrder = useCallback(async (id, fromSocket = false) => {
    const orderId = Number(id);
    const running = syncInFlight.current.get(orderId);
    if (running) {
      if (fromSocket) running.needsRefresh = true;
      return;
    }
    const request = { needsRefresh: false };
    syncInFlight.current.set(orderId, request);
    try {
      do {
        request.needsRefresh = false;
        const trackedOrder = ordersRef.current.find(order => Number(order.id) === orderId);
        if (!trackedOrder || ['SERVED', 'CANCELLED'].includes(getTakeawayStage(trackedOrder))) return;
        try {
          const data = unwrapApiData(await publicOrderApi.getOrderById(orderId));
          if (Number(data?.id) === orderId && ordersRef.current.includes(trackedOrder)) updateTrackedOrder(data);
        } catch { /* Keep the tracked bill on transient connection errors. */ }
      } while (request.needsRefresh);
    }
    finally { syncInFlight.current.delete(orderId); }
  }, [updateTrackedOrder]);

  const syncTrackedOrders = useCallback(() => {
    for (const order of ordersRef.current) {
      if (!['SERVED', 'CANCELLED'].includes(getTakeawayStage(order))) void syncOrder(order.id);
    }
  }, [syncOrder]);
  useEffect(() => { syncTrackedOrders(); }, [syncTrackedOrders]);
  useLiveRefresh(syncTrackedOrders, { intervalMs: 4000 });

  // WebSocket lắng nghe /topic/order/{orderId} cho đơn mang về
  useOrderWebSocket({
    topics: orders.filter(order => !['SERVED', 'CANCELLED'].includes(getTakeawayStage(order)))
      .map(order => `/topic/order/${order.id}`),
    onMessage: (frame) => {
      const destination = frame.headers?.destination;
      if (destination?.startsWith('/topic/order/')) void syncOrder(destination.split('/').pop(), true);
    },
    onConnectionChange: (connected) => {
      if (!connected) return;
      syncTrackedOrders();
    },
  });

  useEffect(() => {
    try {
      if (localCart.length > 0) {
        localStorage.setItem(TAKEAWAY_CART_STORAGE_KEY, JSON.stringify(localCart));
      } else {
        localStorage.removeItem(TAKEAWAY_CART_STORAGE_KEY);
      }
    } catch {
      // Bỏ qua
    }
  }, [localCart]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target)) {
        setIsNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleAddToCart = (newItem, sourceRect) => {
    if (submittingRef.current) return;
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
    if (submittingRef.current) return;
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
    if (submittingRef.current) return;
    setLocalCart((prev) => prev.filter((_, i) => i !== idxToRemove));
  };

  const sendTakeawayCart = async (targetOrderId) => {
    if (localCart.length === 0 || submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmittingOrder(true);
    try {
      const res = targetOrderId
        ? await publicOrderApi.appendTakeawayItems(targetOrderId, localCart)
        : await publicOrderApi.placeTakeawayOrder({ items: localCart });
      const order = unwrapApiData(res);
      if (!order?.id || (targetOrderId && Number(order.id) !== Number(targetOrderId))) {
        throw new Error('Chưa xác nhận được đơn. Vui lòng kiểm tra lại.');
      }
      if (targetOrderId) {
        updateTrackedOrder(order);
      } else {
        saveTakeawayAccess(order.id, res.accessToken);
        storeTakeawayOrder(order);
        replaceOrders([order, ...ordersRef.current]);
      }
      setSelectedOrderId(order.id);

      setLocalCart([]);
      showToast('info', targetOrderId ? `Đã thêm món vào đơn #${order.id}.` : `Đã gửi đơn #${order.id} tới quán.`);
    } catch (error) {
      const msg =
        error?.response?.data?.message || error?.message || 'Không thể gửi đơn. Vui lòng thử lại!';
      showToast('error', msg);
    } finally {
      submittingRef.current = false;
      setIsSubmittingOrder(false);
    }
  };
  const handleSubmitTakeawayOrder = () => sendTakeawayCart(null);
  const handleAppendTakeawayOrder = () => sendTakeawayCart(currentOrder?.id);

  const hideTrackedOrder = (id) => {
    forgetTakeawayOrder(id);
    replaceOrders(ordersRef.current.filter(order => Number(order.id) !== Number(id)));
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
  return {
    userProfile,
    staffAccount,
    loadingProfile,
    handleGoAuth: openAuth,
    isCartOpen,
    setIsCartOpen,
    currentOrder,
    orders,
    setSelectedOrderId,
    localCart,
    selectedComboModal,
    setSelectedComboModal,
    selectedProductModal,
    setSelectedProductModal,
    searchTerm,
    setSearchTerm,
    flyingItems,
    cartBump,
    circleCartRef,
    isSubmittingOrder,
    notifications,
    setNotifications,
    isNotifOpen,
    bellRinging,
    notifDropdownRef,
    toast,
    showToast,
    syncOrder,
    updateTrackedOrder,
    handleAddToCart,
    handleFlyComplete,
    handleUpdateLocalQty,
    handleRemoveFromLocalCart,
    handleSubmitTakeawayOrder,
    handleAppendTakeawayOrder,
    hideTrackedOrder,
    unreadCount,
    handleToggleNotif,
    totalCartItemsCount: totalLocalQty,
  };
};
