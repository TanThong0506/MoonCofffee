import { formatVND as formatMoneyVnd } from '../../../../utils/money';
import { unwrapCatalogList } from '../../../customer/components/catalogProducts';
import { cartStockError } from '../../../../utils/catalogStock';
import { useActionDialog } from '../../../../components/ActionDialog';
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { waiterApi, staffActivityApi } from '../../../../api/staff/staffModulesApi';
import { useStaffPayment } from '.././shared/useStaffPayment';
import { publicOrderApi } from '../../../../api/public/publicOrderApi';
import { publicProductApi } from '../../../../api/public/publicProductApi';
import { createStaffStompClient } from '../shared/staffSocket';
import { extractErrorMessage, resolveAuthenticatedStaffId, UNSERVED_STATUSES, normalizeTableData } from './waiterUtils';

export function useWaiterActivity() {
  const ask = useActionDialog();
  // --- 1. STATE QUẢN LÝ TỔNG QUAN ---
  const [waiterId, setWaiterId] = useState(null);
  const [zonesData, setZonesData] = useState({});
  const [activeZone, setActiveZone] = useState('');
  const [selectedTable, setSelectedTable] = useState(null);
  const selectedTableRef = useRef(null);

  useEffect(() => {
    selectedTableRef.current = selectedTable;
  }, [selectedTable]);

  // --- 2. STATE TRẠNG THÁI LOADING & KẾT NỐI ---
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);

  // --- 3. STATE BÁO LỖI & XÁC NHẬN TRỰC TIẾP TRÊN LAYOUT ---
  const [layoutError, setLayoutError] = useState(null);
  const [orderError, setOrderError] = useState('');
  const [menuError, setMenuError] = useState('');
  const [confirmModal, setConfirmModal] = useState({
    show: false,
    title: '',
    message: '',
    confirmText: 'Xác nhận',
    variant: 'warning',
    onConfirm: null,
  });

  // --- 4. STATE TÌM & GÁN KHÁCH HÀNG ---
  const [customerKeyword, setCustomerKeyword] = useState('');
  const [customerResults, setCustomerResults] = useState([]);
  const [searchingCustomer, setSearchingCustomer] = useState(false);
  const [assigningCustomer, setAssigningCustomer] = useState(false);

  // --- 5. STATE VOUCHER ---
  const [applyingVoucher, setApplyingVoucher] = useState(false);

  // --- 6. STATE GỌI MÓN (TẠI BÀN + MANG VỀ + COMBO) ---
  const [products, setProducts] = useState([]);
  const [combos, setCombos] = useState([]);
  const [categories, setCategories] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [orderCart, setOrderCart] = useState([]);

  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedCombo, setSelectedCombo] = useState(null);
  const [selectedSizeObj, setSelectedSizeObj] = useState(null);
  const [selectedToppings, setSelectedToppings] = useState([]);
  const [itemNote, setItemNote] = useState('');
  const [itemQuantity, setItemQuantity] = useState(1);

  // --- 7. STATE DANH SÁCH ĐẶT BÀN & CHECK-IN BOOKING ---
  const [manualBookingId, setManualBookingId] = useState('');
  const [isBookingDrawerOpen, setIsBookingDrawerOpen] = useState(false);
  const [upcomingBookings, setUpcomingBookings] = useState([]);
  const [bookingsLoading, setBookingsLoading] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingOverrideTables, setBookingOverrideTables] = useState({});

  // --- 8. STATE ĐƠN MANG VỀ (TAKEAWAY DRAWER) & CẢNH BÁO GỌI PHỤC VỤ ---
  const [isTakeawayDrawerOpen, setIsTakeawayDrawerOpen] = useState(false);
  const [takeawayOrders, setTakeawayOrders] = useState([]);
  const [takeawayLoading, setTakeawayLoading] = useState(false);
  const [takeawayError, setTakeawayError] = useState('');
  const [tableCallAlerts, setTableCallAlerts] = useState({});

  // --- 9. STATE THÔNG BÁO & TOAST ---
  const [notifications, setNotifications] = useState([]);
  const [showNotificationMenu, setShowNotificationMenu] = useState(false);
  const notifMenuRef = useRef(null);
  const [toast, setToast] = useState({
    show: false,
    message: '',
    type: 'info',
  });

  // ==========================================
  // HÀM TIỆN ÍCH & SIDE EFFECTS
  // ==========================================
  const showToast = useCallback((message, type = 'info') => {
    setToast({ show: true, message, type });
  }, []);

  const reportLayoutError = useCallback(
    (title, err, fallbackMsg, retryFn = null) => {
      const detailedMsg = extractErrorMessage(err, fallbackMsg);
      setLayoutError({
        title,
        message: detailedMsg,
        time: new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
        retryFn,
      });
      showToast(detailedMsg, 'error');
    },
    [showToast]
  );

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target)) {
        setShowNotificationMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    const id = resolveAuthenticatedStaffId();
    setWaiterId(id);
    if (!id) { setLoading(false); showToast('Không tìm thấy phiên nhân viên, vui lòng đăng nhập lại.', 'error'); }
  }, []);

  const fetchUpcomingBookings = useCallback(
    async (silent = false) => {
      if (!waiterId) return;
      try {
        if (!silent) setBookingsLoading(true);
        const res = await waiterApi.getUpcomingBookings(waiterId);
        const list = res?.data?.data || res?.data || res || [];
        if (!Array.isArray(list)) throw new Error('Dữ liệu lịch đặt bàn không hợp lệ.');
        setUpcomingBookings(list);
        setBookingError('');
      } catch (err) {
        setBookingError(extractErrorMessage(err, 'Không thể tải lịch đặt bàn.'));
      } finally {
        if (!silent) setBookingsLoading(false);
      }
    },
    [waiterId]
  );

  const fetchTakeawayOrders = useCallback(
    async (silent = false) => {
      if (!waiterId || typeof waiterApi.getTakeawayOrders !== 'function') return;
      try {
        if (!silent) setTakeawayLoading(true);
        const res = await waiterApi.getTakeawayOrders(waiterId);
        const list = res?.data?.data || res?.data || res || [];
        setTakeawayOrders(Array.isArray(list) ? list : []);
        setTakeawayError('');
      } catch (err) {
        setTakeawayError(extractErrorMessage(err, 'Không thể tải danh sách đơn mang về.'));
      } finally {
        if (!silent) setTakeawayLoading(false);
      }
    },
    [waiterId]
  );

  const fetchSelectedTableDetail = useCallback(
    async (tableId, silent = true) => {
      if (!waiterId || !tableId) return;
      try {
        if (!silent) setDetailLoading(true);
        const res = await waiterApi.getTableDetail(tableId, waiterId);
        const detail = res?.data?.data || res?.data || res;
        if (detail && (detail.tableId || detail.id)) {
          setSelectedTable((prev) => {
            if (!prev || prev.id !== tableId) return prev;
            return normalizeTableData(detail, prev);
          });
        }
      } catch (err) {
        if (!silent) {
          reportLayoutError(
            'Không thể tải chi tiết hóa đơn bàn',
            err,
            'Không thể đồng bộ chi tiết các hóa đơn của bàn này!'
          );
        }
      } finally {
        if (!silent) setDetailLoading(false);
      }
    },
    [waiterId, reportLayoutError]
  );

  const fetchTableMap = useCallback(
    async (isSilent = false) => {
      if (!waiterId) return;
      try {
        if (!isSilent) setLoading(true);
        const res = await waiterApi.getTableMap(waiterId);

        setLayoutError((prev) =>
          prev?.title === 'Không thể tải sơ đồ bàn' ? null : prev
        );

        const rawData =
          res?.data?.data || res?.data || res?.result || res || {};
        const formattedZones = {};

        if (Array.isArray(rawData)) {
          rawData.forEach((area, idx) => {
            const areaName =
              area.areaName ||
              area.name ||
              area.zoneName ||
              `Khu vực ${idx + 1}`;
            const tableList =
              area.tables ||
              area.tableList ||
              area.listTable ||
              area.coffeeTables ||
              [];
            formattedZones[areaName] = Array.isArray(tableList)
              ? tableList.map((t) => normalizeTableData({ ...t, areaName }))
              : [];
          });
        } else if (typeof rawData === 'object' && rawData !== null) {
          Object.keys(rawData).forEach((zoneName) => {
            const tableList = rawData[zoneName];
            if (Array.isArray(tableList)) {
              formattedZones[zoneName] = tableList.map((t) =>
                normalizeTableData({ ...t, areaName: zoneName })
              );
            }
          });
        }

        setZonesData(formattedZones);
        setActiveZone((previous) => Object.hasOwn(formattedZones, previous) ? previous : '');

        setSelectedTable((prevSelected) => {
          if (!prevSelected) return null;
          for (const zone of Object.keys(formattedZones)) {
            const match = formattedZones[zone]?.find(
              (t) => t.id === prevSelected.id
            );
            if (match) {
              return normalizeTableData(match, prevSelected);
            }
          }
          return null;
        });
      } catch (err) {
        if (!isSilent) {
          setZonesData({});
          reportLayoutError(
            'Không thể tải sơ đồ bàn',
            err,
            'Chưa chấm công vào ca hoặc lỗi kết nối sơ đồ bàn!',
            () => fetchTableMap(false)
          );
        }
      } finally {
        if (!isSilent) setLoading(false);
      }
    },
    [waiterId, reportLayoutError]
  );

  const refreshPendingCalls = useCallback(async () => {
    try {
      const response = await staffActivityApi.getPendingCalls();
      const calls = response?.data ?? response;
      if (!Array.isArray(calls)) return;
      setTableCallAlerts(Object.fromEntries(calls.map((call) => [call.tableId, {
        message: call.message,
        time: call.createdAt?.slice(11, 16) || '',
      }])));
    } catch {
      // Giữ yêu cầu hiện có khi mất kết nối tạm thời.
    }
  }, []);

  useEffect(() => {
    if (!waiterId) return;
    fetchTableMap();
    fetchUpcomingBookings(true);
    fetchTakeawayOrders(true);

    const interval = setInterval(() => {
      fetchTableMap(true);
      fetchUpcomingBookings(true);
      fetchTakeawayOrders(true);
      void refreshPendingCalls();
      if (selectedTableRef.current?.id) {
        fetchSelectedTableDetail(selectedTableRef.current.id, true);
      }
    }, 15000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchTableMap(true);
        fetchUpcomingBookings(true);
        fetchTakeawayOrders(true);
        void refreshPendingCalls();
        if (selectedTableRef.current?.id) {
          fetchSelectedTableDetail(selectedTableRef.current.id, true);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [
    waiterId,
    fetchTableMap,
    fetchUpcomingBookings,
    fetchTakeawayOrders,
    fetchSelectedTableDetail,
    refreshPendingCalls,
  ]);

  // WebSocket đồng bộ real-time
  useEffect(() => {
    if (!waiterId) return;
    let stompClient = null;

    try {
      stompClient = createStaffStompClient({
        onConnect: () => {
          setWsConnected(true);
          const syncActiveTableIfNeeded = (tableIdFromMsg) => {
            fetchTableMap(true);
            fetchUpcomingBookings(true);
            fetchTakeawayOrders(true);
            const currentId = selectedTableRef.current?.id;
            if (currentId && (!tableIdFromMsg || currentId === tableIdFromMsg)) {
              fetchSelectedTableDetail(currentId, true);
            }
          };

          stompClient.subscribe('/topic/waiters', (message) => {
            if (!message?.body) return;
            try {
              const data = JSON.parse(message.body);
              const eventType = data.type || data.action || 'NOTIFICATION';

              if (eventType === 'CALL_WAITER' && data.tableId) {
                setTableCallAlerts((prev) => ({
                  ...prev,
                  [data.tableId]: {
                    message:
                      data.message || 'Khách tại bàn đang gọi nhân viên hỗ trợ!',
                    time: new Date().toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  },
                }));
              }

              const closedCallTableId = eventType === 'TABLE_TRANSFERRED'
                ? data.fromTableId
                : ['CALL_WAITER_RESOLVED', 'TABLE_RELEASED'].includes(eventType) ? data.tableId : null;
              if (closedCallTableId) {
                setTableCallAlerts((prev) => {
                  const next = { ...prev };
                  delete next[closedCallTableId];
                  return next;
                });
              }
              if (eventType === 'TABLE_RESERVED') void refreshPendingCalls();

              if (
                eventType === 'TABLE_RELEASED' &&
                selectedTableRef.current?.id === data.tableId
              ) {
                setSelectedTable(null);
                showToast('Bàn đang xem vừa được dọn dẹp hoặc trả về trống!', 'info');
              }

              if (data.message && eventType !== 'ITEM_SERVED') {
                const newNotif = {
                  id: Date.now() + Math.random(),
                  message: data.message,
                  time: new Date().toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                };
                setNotifications((prev) => [newNotif, ...prev].slice(0, 30));
                showToast(newNotif.message, 'info');
              }

              syncActiveTableIfNeeded(data.tableId);
            } catch {
              // Bỏ qua
            }
          });

          stompClient.subscribe('/topic/bartender', (message) => {
            if (!message?.body) return;
            try {
              const data = JSON.parse(message.body);
              syncActiveTableIfNeeded(data.tableId);
            } catch {
              syncActiveTableIfNeeded(null);
            }
          });

          stompClient.subscribe('/topic/cashiers', (message) => {
            if (!message?.body) return;
            try {
              const data = JSON.parse(message.body);
              syncActiveTableIfNeeded(data.tableId);
            } catch {
              syncActiveTableIfNeeded(null);
            }
          });
          void refreshPendingCalls();
        },
        onDisconnect: () => setWsConnected(false),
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
          // Bỏ qua
        }
      }
    };
  }, [
    waiterId,
    fetchTableMap,
    fetchUpcomingBookings,
    fetchTakeawayOrders,
    fetchSelectedTableDetail,
    showToast,
    refreshPendingCalls,
  ]);

  // ==========================================
  // 1. TÌM KHÁCH HÀNG REAL-TIME
  // ==========================================
  useEffect(() => {
    const keyword = customerKeyword.trim();
    if (keyword.length < 2) {
      setCustomerResults([]);
      setSearchingCustomer(false);
      return;
    }

    setSearchingCustomer(true);
    const timer = setTimeout(async () => {
      try {
        const res = await publicOrderApi.searchCustomers(keyword);
        const raw = res?.data?.data || res?.data || res || [];
        setCustomerResults(Array.isArray(raw) ? raw : []);
      } catch {
        setCustomerResults([]);
      } finally {
        setSearchingCustomer(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [customerKeyword]);

  const resetTableOrder = () => {
    setOrderCart([]);
    setOrderError('');
    setSearchTerm('');
    setSelectedProduct(null);
    setSelectedCombo(null);
  };

  const handleCloseTable = () => {
    setSelectedTable(null);
    resetTableOrder();
  };

  const handleSelectZone = (zone) => {
    setActiveZone(zone);
    handleCloseTable();
  };

  const handleSelectTable = (table) => {
    resetTableOrder();
    setSelectedTable(table);
    setLayoutError(null);
    setCustomerKeyword('');
    setCustomerResults([]);
    setManualBookingId('');

    fetchSelectedTableDetail(table.id, false);

  };

  const handleAcknowledgeCall = async (tableId) => {
    if (!tableId) return;
    try {
      if (typeof waiterApi.acknowledgeTableCall === 'function') {
        await waiterApi.acknowledgeTableCall(tableId, waiterId);
      }
      setTableCallAlerts((prev) => {
        const next = { ...prev };
        delete next[tableId];
        return next;
      });
      showToast('Đã xác nhận hỗ trợ khách tại bàn!', 'success');
    } catch (err) {
      reportLayoutError(
        'Không thể xác nhận hỗ trợ',
        err,
        'Lỗi xác nhận gọi phục vụ tại bàn!'
      );
    }
  };

  const handleAssignCustomerToTable = async (customer) => {
    if (!selectedTable || !customer?.id) return;
    try {
      setLayoutError(null);
      setAssigningCustomer(true);
      await waiterApi.assignCustomerToTable(selectedTable.id, customer.id, waiterId);

      setSelectedTable((prev) =>
        prev
          ? {
              ...prev,
              customerId: customer.id,
              customerName:
                customer.fullName || customer.name || 'Khách thành viên',
              customerPhone: customer.phone || '',
              customerEmail: customer.email || '',
            }
          : prev
      );
      setCustomerKeyword('');
      setCustomerResults([]);
      showToast(
        `Đã gán khách "${customer.fullName || customer.email}" vào ${
          selectedTable.name
        }!`,
        'success'
      );

      fetchTableMap(true);
      fetchSelectedTableDetail(selectedTable.id, true);
    } catch (err) {
      reportLayoutError(
        `Không thể gán khách hàng vào ${selectedTable.name}`,
        err,
        'Bàn cần có đơn đang hoạt động (chưa xuất bill) để gán khách hàng!'
      );
    } finally {
      setAssigningCustomer(false);
    }
  };

  const handleApplyVoucher = async (bill, selectedVoucherCode) => {
    if (!selectedTable?.id || !selectedVoucherCode) {
      reportLayoutError(
        'Chưa chọn mã giảm giá',
        'Vui lòng chọn một mã Voucher khả dụng trước khi áp dụng!',
        'Vui lòng chọn mã Voucher!'
      );
      return;
    }
    try {
      setLayoutError(null);
      setApplyingVoucher(true);
      if (!bill) throw new Error('Không tìm thấy bill chưa thanh toán.');
      await waiterApi.applyVoucherToTable(selectedTable.id, selectedVoucherCode, waiterId, bill);

      setSelectedTable((prev) =>
        prev
          ? {
              ...prev,
              voucherCode: selectedVoucherCode,
            }
          : prev
      );
      showToast(`Đã áp dụng mã ${selectedVoucherCode}!`, 'success');
      fetchTableMap(true);
      fetchSelectedTableDetail(selectedTable.id, true);
    } catch (err) {
      reportLayoutError(
        `Không thể áp dụng mã ${selectedVoucherCode}`,
        err,
        'Mã giảm giá không hợp lệ hoặc đơn hàng chưa đạt giá trị tối thiểu!'
      );
    } finally {
      setApplyingVoucher(false);
    }
  };

  // ==========================================
  // 3. XỬ LÝ MENU (MÓN LẺ + COMBO) & GỌI MÓN (TẠI BÀN & MANG VỀ)
  // ==========================================
  const fetchMenuProducts = useCallback(async () => {
    setMenuLoading(true);
    setMenuError('');
    try {
      const [productResult, categoryResult, comboResult] = await Promise.allSettled([
        publicProductApi.getAllProducts(),
        publicProductApi.getMenuCategories(),
        publicProductApi.getActiveCombos(),
      ]);

      if (productResult.status === 'fulfilled') setProducts(unwrapCatalogList(productResult.value));
      if (categoryResult.status === 'fulfilled') setCategories(unwrapCatalogList(categoryResult.value));
      if (comboResult.status === 'fulfilled') setCombos(unwrapCatalogList(comboResult.value));

      const failed = [productResult, categoryResult, comboResult].find((result) => result.status === 'rejected');
      if (failed) {
        setMenuError(extractErrorMessage(failed.reason, 'Chưa tải đủ thực đơn. Vui lòng thử lại.'));
      }
    } finally {
      setMenuLoading(false);
    }
  }, []);

  const selectedTableId = selectedTable?.id;
  const blockedOrderMessage = {
    RESERVED: 'Bàn đang giữ chỗ. Check-in cho khách để gọi thêm món.',
    PAYMENT_REQUESTED: 'Bàn đang chờ thanh toán.',
    OUT_OF_SERVICE: 'Bàn đang tạm ngưng phục vụ.',
  }[selectedTable?.status];
  const canOrder = Boolean(selectedTableId && !blockedOrderMessage);

  useEffect(() => {
    if (canOrder) void fetchMenuProducts();
  }, [canOrder, selectedTableId, fetchMenuProducts]);

  const handleAddToCart = (product, sizeObj, toppingsList, qty, note) => {
    const sizeName = sizeObj?.sizeName || sizeObj?.name || 'Tiêu chuẩn';
    const baseUnitPrice = Number(sizeObj?.price ?? product.price ?? 0);
    const toppingSum = (toppingsList || []).reduce(
      (s, t) => s + Number(t.price || 0) * (t.quantity || 1),
      0
    );
    const unitPrice = baseUnitPrice + toppingSum;
    const toppingKey = (toppingsList || [])
      .map((t) => t.toppingId)
      .sort()
      .join(',');

    const addLine = (prev) => {
      const existIdx = prev.findIndex(
        (i) =>
          !i.isCombo &&
          i.productId === product.id &&
          i.sizeName === sizeName &&
          (i.toppingKey || '') === toppingKey
      );
      if (existIdx > -1) {
        return prev.map((item, index) => index === existIdx
          ? { ...item, quantity: item.quantity + qty, note: note || item.note } : item);
      }
      return [
        ...prev,
        {
          isCombo: false,
          productId: product.id,
          comboId: null,
          productName: product.name,
          price: unitPrice,
          sizeName,
          toppings: toppingsList || [],
          toppingKey,
          quantity: qty,
          note,
        },
      ];
    };
    if (!saveOrderCart(addLine(orderCart))) return;
    setSelectedProduct(null);
    setSelectedToppings([]);
  };

  const handleAddComboToCart = (combo, qty = 1, note = '') => {
    if (combo.isAvailable === false || combo.availableQuantity === 0 ||
        (combo.availableQuantity != null && qty > combo.availableQuantity)) {
      setOrderError('Combo không khả dụng hoặc không đủ số lượng.');
      return;
    }
    const comboId = combo.comboId ?? combo.id;
    const unitPrice = Number(combo.comboPrice ?? combo.price ?? 0);

    const addLine = (prev) => {
      const existIdx = prev.findIndex(
        (i) =>
          i.isCombo &&
          i.comboId === comboId &&
          (i.note || '') === (note || '')
      );
      if (existIdx > -1) {
        return prev.map((item, index) => index === existIdx ? { ...item, quantity: item.quantity + qty } : item);
      }
      return [
        ...prev,
        {
          isCombo: true,
          productId: null,
          comboId,
          productName: combo.name,
          price: unitPrice,
          sizeName: 'Combo',
          toppings: [],
          toppingKey: '',
          quantity: qty,
          note,
        },
      ];
    };
    if (!saveOrderCart(addLine(orderCart))) return;
    setSelectedCombo(null);
  };

  const updateCartQty = (index, delta) => {
    const updated = orderCart.map((item, itemIndex) => itemIndex === index
      ? { ...item, quantity: item.quantity + delta } : item).filter((item) => item.quantity > 0);
    if (delta > 0) saveOrderCart(updated);
    else {
      setOrderCart(updated);
      setOrderError('');
    }
  };

  const saveOrderCart = (updated) => {
    const error = cartStockError(updated, products, combos);
    setOrderError(error);
    if (error) return false;
    setOrderCart(updated);
    return true;
  };

  const totalCartAmount = useMemo(
    () => orderCart.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [orderCart]
  );

  const handleSubmitOrder = async () => {
    if (!selectedTable) {
      setOrderError('Chưa chọn bàn để gửi đơn!');
      return;
    }
    if (orderCart.length === 0) {
      setOrderError('Giỏ hàng đang rỗng! Vui lòng chọn ít nhất 1 món.');
      return;
    }
    if (placingOrder) return;
    if (!canOrder) {
      setOrderError(blockedOrderMessage);
      return;
    }
    const stockError = cartStockError(orderCart, products, combos);
    if (stockError) {
      setOrderError(stockError);
      return;
    }

    setPlacingOrder(true);
    setOrderError('');

    try {
      const mappedItems = orderCart.map((i) => ({
        productId: i.isCombo ? null : i.productId,
        comboId: i.isCombo ? i.comboId : null,
        isCombo: Boolean(i.isCombo),
        quantity: i.quantity,
        price: i.price,
        sizeName: i.sizeName,
        note: i.note,
        toppings: i.isCombo
          ? []
          : (i.toppings || []).map((t) => ({
              toppingId: t.toppingId,
              quantity: t.quantity || 1,
            })),
      }));

      const payload = {
        tableId: selectedTable.id,
        customerId: selectedTable.customerId || null,
        customerEmail: selectedTable.customerEmail || null,
        voucherCode: selectedTable.voucherCode || null,
        items: mappedItems,
      };

      await waiterApi.orderForTable(selectedTable.id, payload, waiterId);
      showToast(`Đã gọi món thành công cho ${selectedTable.name}!`, 'success');
      if (selectedTableRef.current?.id === selectedTable.id) setOrderCart([]);
      void fetchMenuProducts();
      fetchTableMap(true);
      fetchSelectedTableDetail(selectedTable.id, true);
    } catch (err) {
      const msg = extractErrorMessage(err, 'Không thể gửi đơn gọi món cho bàn này!');
      if (selectedTableRef.current?.id === selectedTable.id) setOrderError(msg);
      reportLayoutError(`Lỗi gọi món cho ${selectedTable.name}`, err, msg);
    } finally {
      setPlacingOrder(false);
    }
  };

  // ==========================================
  // 4. XỬ LÝ ACTION BÀN / MÓN / BOOKING / TAKEAWAY
  // ==========================================
  const executeTableAction = async (
    actionFn,
    successMsg,
    errorTitle = 'Thao tác thất bại'
  ) => {
    try {
      setLayoutError(null);
      setActionLoading(true);
      const res = await actionFn();
      showToast(res?.data?.message || successMsg, 'success');
      if (successMsg.includes('dọn dẹp')) {
        setSelectedTable(null);
      } else if (selectedTableRef.current?.id) {
        fetchSelectedTableDetail(selectedTableRef.current.id, true);
      }
      fetchTableMap(true);
      fetchUpcomingBookings(true);
      fetchTakeawayOrders(true);
    } catch (err) {
      reportLayoutError(errorTitle, err, 'Thao tác thất bại!');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckInBooking = (
    explicitBookingId = null,
    overrideTableId = null,
    wholeGroup = false
  ) => {
    const bookingIdToUse =
      explicitBookingId ||
      selectedTable?.activeBookingId ||
      Number(manualBookingId);

    if (!bookingIdToUse && !selectedTable?.id) {
      reportLayoutError(
        'Thiếu thông tin đặt bàn',
        'Vui lòng chọn bàn đặt trước hoặc nhập mã Booking ID để check-in!',
        'Thiếu mã đặt bàn!'
      );
      return;
    }

    executeTableAction(
      async () => {
        if (wholeGroup) return waiterApi.checkInGroup(bookingIdToUse);
        if (bookingIdToUse) {
          return await waiterApi.checkInBooking(bookingIdToUse, waiterId, overrideTableId || null);
        }
        return await waiterApi.checkInBookingAtTable(selectedTable.id, waiterId);
      },
      wholeGroup ? 'Đã check-in các bàn còn lại của nhóm.' : bookingIdToUse
        ? `Đã check-in khách đặt bàn #${bookingIdToUse} vào bàn (trạng thái Order)!`
        : `Đã check-in khách đặt bàn vào ${selectedTable?.name} (trạng thái Order)!`,
      'Không thể check-in đặt bàn'
    );
  };

  const handleConfirmItems = (bill, items) => executeTableAction(
    () => staffActivityApi.confirmItems(bill.orderId, bill.source, items.map((item) => item.itemId ?? item.id)),
    'Đã xác nhận món và gửi tới pha chế.',
    'Không thể xác nhận món'
  );

  const handleCancelItem = async (item) => {
    if (!item.source) {showToast('Thiếu nguồn món, hãy tải lại.','error');return;}
    const itemId = item.itemId || item.id;
    const source = item.source || null;
    const itemName = item.productName || item.product?.name || 'món này';

    const reason = await ask({ title: 'Hủy món', message: itemName, field: 'Lý do gửi cho khách',
      required: true, multiline: true, maxLength: 200, confirmLabel: 'Hủy món', danger: true });
    if (!reason) return;
    executeTableAction(() => waiterApi.cancelItem(itemId, source, reason),
      `Đã hủy món "${itemName}".`, `Không thể hủy món "${itemName}"`);
  };

  const handleServeItem = (item) => {
    if (!item.source) {showToast('Thiếu nguồn món, hãy tải lại.','error');return;}
    const itemId = item.itemId || item.id;
    const source = item.source || null;
    executeTableAction(
      () => waiterApi.serveItem(itemId, source, waiterId),
      `Đã xác nhận bưng/giao món "${item.productName || ''}"!`,
      `Không thể xác nhận giao món "${item.productName || ''}"`
    );
  };

  const handleCompleteTakeawayOrder = (orderId, source) => {
    executeTableAction(
      () => waiterApi.completeTakeawayOrder(orderId, waiterId, source),
      `Đã xác nhận giao hoàn tất đơn Mang Về #${orderId}!`,
      `Không thể hoàn tất đơn Mang Về #${orderId}`
    );
  };

  const handleRequestPayment = (bill) => {
    if (!selectedTable || !bill?.orderId || selectedTable.status === 'PAYMENT_REQUESTED') return;
    const billableItems = (bill.items || []).filter((item) => !['CANCELLED', 'IN_CART'].includes(item.status));
    if (!billableItems.length) {
      showToast('Đơn chưa có món đã gửi để thanh toán.', 'error');
      return;
    }
    const sendRequest = () => executeTableAction(
      () => staffActivityApi.requestCash(selectedTable.id, bill.orderId, bill.source),
      `${selectedTable.name} đã gửi yêu cầu thanh toán tiền mặt.`,
      'Không gửi được yêu cầu thanh toán tiền mặt'
    );
    if (billableItems.some((item) => UNSERVED_STATUSES.includes(item.status))) {
      setConfirmModal({
        show: true,
        title: 'Yêu cầu thanh toán tiền mặt',
        message: `Đơn #${bill.orderId} vẫn còn món chưa phục vụ. Bạn muốn gửi yêu cầu thanh toán?`,
        confirmText: 'Gửi yêu cầu',
        variant: 'warning',
        onConfirm: () => {
          setConfirmModal((previous) => ({ ...previous, show: false }));
          sendRequest();
        },
      });
      return;
    }
    sendRequest();
  };

  const handleCancelCash = (bill) => {
    if (!selectedTable || !bill?.cashRequested || bill.source !== 'ORDER_DETAIL') return;
    return executeTableAction(
      () => staffActivityApi.cancelCash(selectedTable.id, bill.orderId),
      'Đã hủy yêu cầu thu tiền mặt.',
      'Không hủy được yêu cầu thu tiền mặt'
    );
  };

  const handleTransferTable = async () => {
    if (!selectedTable?.id) return;
    const free = Object.values(zonesData).flat().filter(t=>t.status==='EMPTY' && Number(t.id)!==Number(selectedTable.id));
    if (!free.length) {showToast('Không có bàn trống để chuyển.','info');return;}
    const raw = await ask({
      title: 'Chuyển bàn',
      message: 'Toàn bộ món và hóa đơn sẽ chuyển sang bàn đích.',
      field: 'Bàn trống',
      options: free.map((table) => ({ value: table.id, label: table.name || table.tableName })),
    });
    if (!raw) return;
    const target = free.find((table) => Number(table.id) === Number(raw));
    if (!target) return;
    executeTableAction(()=>waiterApi.transferTable(selectedTable.id,target.id,waiterId),'Đã chuyển bàn thành công!','Không thể chuyển bàn');
  };

  const handleReleaseTable = () => {
    if (!selectedTable) return;

    if (selectedTable.canRelease === false) {
      reportLayoutError(
        `Chưa thể dọn ${selectedTable.name}`,
        selectedTable.releaseBlockReason ||
          'Bàn vẫn còn hóa đơn chưa thanh toán hoặc món chưa phục vụ xong!',
        'Bàn chưa đủ điều kiện giải phóng!'
      );
      return;
    }

    executeTableAction(
      () => waiterApi.releaseTable(selectedTable.id, waiterId),
      'Đã dọn dẹp và giải phóng bàn thành công!',
      `Không thể giải phóng ${selectedTable.name}`
    );
  };

  // ==========================================
  // 5. DỮ LIỆU TÍNH TOÁN (MEMO)
  // ==========================================
  const allEmptyTables = useMemo(() => {
    const empty = [];
    Object.keys(zonesData).forEach((zoneName) => {
      (zonesData[zoneName] || []).forEach((t) => {
        if (t.status === 'EMPTY') {
          empty.push({ ...t, zoneLabel: zoneName });
        }
      });
    });
    return empty;
  }, [zonesData]);

  const zoneTables = useMemo(
    () => zonesData[activeZone] || [],
    [zonesData, activeZone]
  );

  const unreadCount = notifications.length;
  const approvedBookingsCount = useMemo(
    () =>
      upcomingBookings.filter(
        (b) => b.status === 'APPROVED' || b.status === 'PENDING'
      ).length,
    [upcomingBookings]
  );

  const activeTakeawayCount = useMemo(
    () =>
      takeawayOrders.filter(
        (o) => !['COMPLETED', 'CANCELLED', 'SERVED'].includes(o.status)
      ).length,
    [takeawayOrders]
  );

  const isSelectedTableInUse = [
    'IN_USE',
    'OCCUPIED',
    'SERVED',
    'PAYMENT_REQUESTED',
  ].includes(selectedTable?.status);
  const isSelectedTablePaymentRequested =
    selectedTable?.status === 'PAYMENT_REQUESTED';
  const hasUnpaidBills = (selectedTable?.unpaidBillsCount || 0) > 0;
  const canReleaseSelected = selectedTable?.canRelease !== false;

  const hasOpenOrderTable = useMemo(() => {
    if (!selectedTable) return false;
    if (Array.isArray(selectedTable.bills) && selectedTable.bills.length > 0) {
      return selectedTable.bills.some((b) => b.source === 'ORDER_TABLE');
    }
    return (
      isSelectedTableInUse &&
      !isSelectedTablePaymentRequested &&
      hasUnpaidBills
    );
  }, [
    selectedTable,
    isSelectedTableInUse,
    isSelectedTablePaymentRequested,
    hasUnpaidBills,
  ]);

  const staffPayment = useStaffPayment({showToast,onPaid:invoice=>showToast(invoice.cashChange != null ? `Đã thu hóa đơn #${invoice.orderId}. Tiền thối ${formatMoneyVnd(Number(invoice.cashChange))}.` : `Đã thanh toán hóa đơn #${invoice.orderId}.`, 'success'),onRefresh:()=>{fetchTableMap(true);fetchTakeawayOrders(true);if(selectedTableRef.current?.id)fetchSelectedTableDetail(selectedTableRef.current.id,true);}});
  const activeCallAlert = selectedTable
    ? tableCallAlerts[selectedTable.id]
    : null;
  return { zonesData, activeZone, handleSelectZone, handleCloseTable, selectedTable, loading, detailLoading, actionLoading, menuLoading, placingOrder, wsConnected, layoutError, setLayoutError, orderError, setOrderError, confirmModal, setConfirmModal, customerKeyword, setCustomerKeyword, customerResults, setCustomerResults, searchingCustomer, assigningCustomer, applyingVoucher, products, combos, categories, menuError, fetchMenuProducts, canOrder, blockedOrderMessage, searchTerm, setSearchTerm, orderCart, selectedProduct, setSelectedProduct, selectedCombo, setSelectedCombo, selectedSizeObj, setSelectedSizeObj, selectedToppings, setSelectedToppings, itemNote, setItemNote, itemQuantity, setItemQuantity, manualBookingId, setManualBookingId, isBookingDrawerOpen, setIsBookingDrawerOpen, upcomingBookings, bookingsLoading, bookingError, bookingOverrideTables, setBookingOverrideTables, isTakeawayDrawerOpen, setIsTakeawayDrawerOpen, takeawayOrders, takeawayLoading, takeawayError, showToast, tableCallAlerts, notifications, setNotifications, showNotificationMenu, setShowNotificationMenu, notifMenuRef, toast, fetchUpcomingBookings, fetchTakeawayOrders, fetchSelectedTableDetail, fetchTableMap, handleSelectTable, handleAcknowledgeCall, handleAssignCustomerToTable, handleApplyVoucher, handleAddToCart, handleAddComboToCart, updateCartQty, totalCartAmount, handleSubmitOrder, handleCheckInBooking, handleConfirmItems, handleCancelItem, handleServeItem, handleCompleteTakeawayOrder, handleRequestPayment, handleCancelCash, handleTransferTable, handleReleaseTable, allEmptyTables, zoneTables, unreadCount, approvedBookingsCount, activeTakeawayCount, isSelectedTableInUse, isSelectedTablePaymentRequested, hasUnpaidBills, canReleaseSelected, hasOpenOrderTable, staffPayment, activeCallAlert };
}
