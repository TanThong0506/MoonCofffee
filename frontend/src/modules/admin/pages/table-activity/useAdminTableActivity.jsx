import { useActionDialog } from '../../../../components/ActionDialog';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { waiterApi, cashierApi, baristaApi, staffBookingApi, staffActivityApi } from '../../../../api/staff/staffModulesApi';
import { publicOrderApi } from '../../../../api/public/publicOrderApi';
import { publicProductApi } from '../../../../api/public/publicProductApi';
import { staffApi } from '../../../../api/staff/staffApi';
import { getBookingDay } from '../../../staff/pages/shared/bookingCalendarDates';
import { ChevronRight, Trash2, Square, CheckSquare } from 'lucide-react';
import { createStaffStompClient } from '../../../staff/pages/shared/staffSocket';
import { useStaffPayment } from '../../../staff/pages/shared/useStaffPayment';
import { requireId, requireSource } from '../../../../api/staff/staffActivityApi';
import { billKey, unwrap, extractArray, extractErrorMessage, formatVND, formatTime, isPaidStatus, normalizeProductItem, normalizeComboItem, ITEM_STATUS_BADGE, normalizeTableRecord } from './adminActivityUtils';

import { mapCartItemToPayload, useActivityOrderDraft } from './useActivityOrderDraft';

const nextItemAction = {
  AWAITING_CONFIRMATION: {
    label: 'Xác nhận món',
    update: (itemId, _staffId, source, orderId) => staffActivityApi.confirmItems(orderId, source, [itemId]),
  },
  PENDING: { label: 'Bắt đầu pha', update: baristaApi.startItem },
  PREPARING: { label: 'Làm xong', update: baristaApi.completeItem },
  COMPLETED: {
    label: 'Đã bưng',
    update: (id, staffId, source) => waiterApi.serveItem(id, source, staffId),
  },
};

export function useAdminTableActivity(staffId, { view, tableId, basePath }) {
  const ask = useActionDialog();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab')?.toUpperCase();
  const bookingPage = view === 'bookings';
  const activeTab = bookingPage
    ? 'BOOKINGS'
    : !view && requestedTab === 'TAKEAWAY' ? 'TAKEAWAY' : 'MAP';
  const selectedAreaName = activeTab === 'MAP' ? searchParams.get('area') : null;
  const areaQuery = (name) => name ? `?${new URLSearchParams({ area: name })}` : '';
  const setSelectedAreaName = (name) => navigate(`${basePath}${areaQuery(name)}`, { preventScrollReset: true });
  const closeTablePage = () => setSelectedAreaName(tableSession?.areaName || selectedAreaName);
  const setActiveTab = (next) => {
    if (next === activeTab && !tableId) return;
    const options = { preventScrollReset: true };
    if (next === 'BOOKINGS') navigate(`${basePath}/bookings`, options);
    else if (next === 'MAP') navigate(basePath, options);
    else if (next === 'TAKEAWAY') navigate(`${basePath}?tab=takeaway`, options);
  };

  // Dữ liệu nền từ Staff API
  const [tableMap, setTableMap] = useState({});
  const [bookings, setBookings] = useState([]);
  const [loadErrors, setLoadErrors] = useState({});
  const [takeawayOrders, setTakeawayOrders] = useState([]);
  const actionLock = useRef(new Set());
  const mapSequence = useRef(0), queueSequence = useRef(0), sessionSequence = useRef(0);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);
  const [updatingItems, setUpdatingItems] = useState(() => new Set());
  const [updatingBills, setUpdatingBills] = useState(() => new Set());
  const [wsConnected, setWsConnected] = useState(false);

  // Catalog & Khách hàng
  const [products, setProducts] = useState([]);
  const [combos, setCombos] = useState([]);
  const [menuCategories, setMenuCategories] = useState([]);
  const [customers, setCustomers] = useState([]);

  // Thông báo real-time từ WebSocket + rung chuông
  const [notifications, setNotifications] = useState([]);
  const [pendingCalls, setPendingCalls] = useState({});
  const [editingItem, setEditingItem] = useState(null);
  const [showNotifPopover, setShowNotifPopover] = useState(false);
  const [bellBurst, setBellBurst] = useState(false);
  const notifRef = useRef(null);

  // Toast thông báo thao tác
  const [toast, setToast] = useState({ show: false, message: '', type: 'info' });
  const showToast = useCallback((message, type = 'info') => {
    setToast({ show: true, message, type });
  }, []);

  const loadPendingCalls = useCallback(async () => {
    try {
      const calls = extractArray(await staffActivityApi.getPendingCalls());
      setPendingCalls(Object.fromEntries(calls.map((call) => [call.tableId, call])));
    } catch (error) {
      setLoadErrors((previous) => ({ ...previous, calls: extractErrorMessage(error, 'Chưa tải được các yêu cầu phục vụ.') }));
      return;
    }
    setLoadErrors((previous) => previous.calls ? { ...previous, calls: null } : previous);
  }, []);

  const acknowledgeTableCall = async (id) => {
    try {
      await staffActivityApi.acknowledgeCall(id);
      await loadPendingCalls();
      setNotifications((items) => items.filter((item) => item.type !== 'CALL_WAITER' || Number(item.tableId) !== Number(id)));
      showToast('Đã báo cho khách rằng nhân viên đang đến.', 'success');
      return true;
    } catch (error) {
      showToast(extractErrorMessage(error, 'Chưa nhận được yêu cầu phục vụ.'), 'error');
      return false;
    }
  };

  // Drawer Chi tiết Bàn
  const selectedTableId = tableId;
  const selectedTableIdRef = useRef(tableId);

  const [tableSession, setTableSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [customerKeyword, setCustomerKeyword] = useState('');
  const [customerSearch, setCustomerSearch] = useState(null);
  const customerSearchResults = customerSearch?.keyword === customerKeyword.trim() ? customerSearch.results : [];

  // Modal Xác Nhận Thanh Toán (Dùng chung cho Bàn, Bill lẻ, Mang về, Đặt bàn có món)
  const [paymentConfirmModal, setPaymentConfirmModal] = useState(null);
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);

  const orderDraft = useActivityOrderDraft(products);
  const { tableOrderCart, tableOrderMeta, setSubmittingTableOrder, resetDraft, setMenuSearchTerm } = orderDraft;

  // Đặt bàn (Đồng bộ staffBookingApi)
  const [showCreateBookingModal, setShowCreateBookingModal] = useState(false);
  const [bookingStatusFilter, setBookingStatusFilter] = useState('ALL');
  const [bookingDateFilter, setBookingDateFilter] = useState(getBookingDay);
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
  // FETCH DỮ LIỆU ĐỒNG BỘ VỚI STAFF MODULES API & STAFF BOOKING API
  // =========================================================================
  const loadBookingsAndMap = useCallback(
    async () => {
      if (!staffId) return;
      const bookingFetcher = staffBookingApi.getBookings(staffId, {
        date: '',
        status: '',
      });

      if (!staffId) return;
      const seq = ++mapSequence.current;
      const [bookingResult, mapResult] = await Promise.allSettled([
        bookingFetcher,
        waiterApi.getTableMap(staffId),
      ]);
      if (seq !== mapSequence.current) return;
      setLoadErrors(prev => ({...prev,
        booking: bookingResult.status === 'rejected' ? extractErrorMessage(bookingResult.reason, 'Không tải được lịch đặt bàn') : null,
        map: mapResult.status === 'rejected' ? extractErrorMessage(mapResult.reason, 'Không tải được sơ đồ bàn') : null,
      }));
      if (bookingResult.status === 'fulfilled') setBookings(extractArray(bookingResult.value));
      if (mapResult.status !== 'fulfilled') return;
      const mData = unwrap(mapResult.value);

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
    [staffId]
  );

  const loadOperationalQueues = useCallback(async () => {
    if (!staffId) return;
    const seq = ++queueSequence.current;
    try {
      const orders = extractArray(await staffActivityApi.getTakeawayOrders());
      if (seq !== queueSequence.current) return;
      setTakeawayOrders(orders);
      setLoadErrors((previous) => ({ ...previous, takeaway: null }));
    } catch (error) {
      if (seq !== queueSequence.current) return;
      setLoadErrors((previous) => ({
        ...previous,
        takeaway: extractErrorMessage(error, 'Không tải được đơn mang về.'),
      }));
    }
  }, [staffId]);

  const loadTableSession = useCallback(
    async (tableId, silent = false) => {
      if (!tableId || !staffId) return;
      const seq = ++sessionSequence.current;
      if (!silent) setSessionLoading(true);
      try {
        const res = await waiterApi.getTableDetail(tableId, staffId);
        const detail = unwrap(res);
        if (seq !== sessionSequence.current || Number(selectedTableIdRef.current) !== Number(tableId)) return;
        setLoadErrors(prev=>({...prev,session:null}));
        if (detail && typeof detail === 'object') {
          const normalized = normalizeTableRecord(detail);
          setTableSession(normalized);
        }
      } catch (e) {
        if(seq===sessionSequence.current) setLoadErrors(prev=>({...prev,session:extractErrorMessage(e,'Không tải được phiên bàn')}));
      } finally {
        if (seq===sessionSequence.current) setSessionLoading(false);
      }
    },
    [staffId]
  );

  const loadCatalog = useCallback(async () => {
    if (!staffId) return;
    try {
      const [menuRes, combosRes, custRes, categoriesRes] = await Promise.all([
        publicProductApi.getAllProducts(false).catch(() => null),
        typeof publicProductApi.getActiveCombos === 'function'
          ? publicProductApi.getActiveCombos().catch(() => null)
          : publicOrderApi.getActiveCombos().catch(() => null),
        typeof staffApi?.getCustomers === 'function'
          ? staffApi.getCustomers().catch(() => null)
          : Promise.resolve(null),
        publicProductApi.getMenuCategories().catch(() => null),
      ]);

      const rawProducts = extractArray(menuRes);
      const validProducts = rawProducts
        .filter((x) => !x.deletedAt)
        .map(normalizeProductItem);

      const rawCombos = extractArray(combosRes);
      const validCombos = rawCombos
        .filter((x) => !x.deletedAt)
        .map(normalizeComboItem);

      setMenuCategories((previous) => {
        const categories = categoriesRes === null ? previous : extractArray(categoriesRes);
        const byId = new Map(categories.filter((category) => category?.id != null && category.name)
          .map((category) => [String(category.id), category]));
        for (const product of validProducts) {
          const productCategories = product.categories?.length ? product.categories : [product.category];
          for (const category of productCategories) {
            if (category?.id != null && category.name && !byId.has(String(category.id))) {
              byId.set(String(category.id), category);
            }
          }
        }
        return [...byId.values()];
      });
      if (menuRes !== null) setProducts(validProducts);
      if (combosRes !== null) setCombos(validCombos);
      if (custRes !== null) setCustomers(extractArray(custRes));
      setLoadErrors((previous) => ({
        ...previous,
        catalog: menuRes === null || combosRes === null ? 'Chưa tải đủ thực đơn. Vui lòng thử lại.' : null,
      }));
    } catch (err) {
      console.error('Lỗi tải thực đơn:', err);
    }
  }, [staffId]);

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

  useEffect(() => {
    const kw = customerKeyword.trim();
    if (kw.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const res = await publicOrderApi.searchCustomers(kw);
        if (current) setCustomerSearch({ keyword: kw, results: extractArray(res) });
      } catch {
        if (current) setCustomerSearch(null);
      }
    }, 350);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [customerKeyword]);

  // WebSocket STOMP Real-time đồng bộ 4 kênh (Waiter + Cashier + Barista + Bookings)
  useEffect(() => {
    if (!staffId) return;
    let stompClient = null, syncTimer = null, bellTimer = null;
    const seen = new Map();

    const pushNotif = (data) => {
      if (!data?.message || data.type === 'ITEM_SERVED' || data.type === 'COMBO_SUB_ITEM_UPDATED') {
        return;
      }
      const key = [data.type,data.bookingId,data.tableId,data.orderId,data.itemId,data.message].join('|');
      const now=Date.now();
      if(now-(seen.get(key)||0)<1500)return;
      seen.set(key,now); if(seen.size>200)seen.delete(seen.keys().next().value);
      const item = {
        id: Date.now() + Math.random(),
        type: data.type || 'INFO',
        tableId: data.tableId || null,
        orderId: data.orderId || null,
        orderType: data.orderType || null,
        tableName: data.tableName || null,
        message: data.message,
        time: formatTime(new Date().toISOString()),
      };
      setNotifications((prev) => [item, ...prev].slice(0, 30));
      setBellBurst(true);
      clearTimeout(bellTimer);
      bellTimer = setTimeout(() => setBellBurst(false), 2400);
    };

    const syncAll = () => {
      if (syncTimer) return;
      syncTimer = setTimeout(() => {
        syncTimer=null;
        loadBookingsAndMap(); loadOperationalQueues(); loadPendingCalls();
        if (selectedTableIdRef.current) loadTableSession(selectedTableIdRef.current,true);
      }, 400);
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
              if (data.type === 'CALL_WAITER') setPendingCalls((previous) => ({ ...previous, [data.tableId]: data }));
              const closedCallTableId = data.type === 'TABLE_TRANSFERRED'
                ? data.fromTableId
                : ['CALL_WAITER_RESOLVED', 'TABLE_RELEASED'].includes(data.type) ? data.tableId : null;
              if (closedCallTableId) {
                setPendingCalls((previous) => {
                  const next = { ...previous };
                  delete next[closedCallTableId];
                  return next;
                });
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
              if (data.type === 'BOOKING_PAYMENT_REVIEW' && data.message) showToast(data.message, 'error');
              if (['BOOKING_APPROVED', 'BOOKING_PAID_APPROVED'].includes(data.type) && data.message) {
                showToast(data.message, 'success');
              }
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
          stompClient.subscribe('/topic/menu-updates', () => { loadCatalog(); syncAll(); });
        },
        onWebSocketClose: () => setWsConnected(false),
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
      clearTimeout(syncTimer);
      clearTimeout(bellTimer);
      if (stompClient) {
        try {
          stompClient.deactivate();
        } catch {
          // ignore
        }
      }
    };
  }, [staffId, loadBookingsAndMap, loadOperationalQueues, loadTableSession, loadCatalog, loadPendingCalls, showToast]);

  useEffect(() => { if (staffId) void loadPendingCalls(); }, [staffId, loadPendingCalls]);

  // Fallback polling định kỳ 15s
  useEffect(() => {
    if (!staffId) return;
    const timer = setInterval(() => {
      loadBookingsAndMap();
      loadOperationalQueues();
      void loadPendingCalls();
      if (selectedTableIdRef.current) {
        loadTableSession(selectedTableIdRef.current, true);
      }

    }, 15000);
    return () => clearInterval(timer);
  }, [staffId, loadBookingsAndMap, loadOperationalQueues, loadPendingCalls, loadTableSession]);

  // =========================================================================
  // COMPUTED & HELPERS
  // =========================================================================
  const allTablesFlat = useMemo(() => {
    return Object.entries(tableMap).flatMap(([areaName, list]) =>
      (Array.isArray(list) ? list : []).map((t) => normalizeTableRecord(t, areaName))
    );
  }, [tableMap]);

  const emptyTables = useMemo(() => allTablesFlat.filter((t) => t.status === 'EMPTY'), [allTablesFlat]);

  const today = getBookingDay();
  const getBookingsForTable = useCallback(
    (tableId) => {
      return bookings
        .filter((b) => {
          if (b.status === 'REJECTED' || b.status === 'CANCELLED') return false;
          const bTableId = b.tableId ?? b.table?.id;
          if (Number(bTableId) !== Number(tableId)) return false;
          return getBookingDay(b.bookingTime ?? null) === today;
        })
        .sort((a, b) => new Date(a.bookingTime) - new Date(b.bookingTime));
    },
    [bookings, today]
  );

  const areaMergedTables = useMemo(() => {
    if (!selectedAreaName) return [];
    const list = tableMap[selectedAreaName] || [];
    return list.map((t) => normalizeTableRecord(t, selectedAreaName));
  }, [selectedAreaName, tableMap]);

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


  // =========================================================================
  // HANDLERS: CẬP NHẬT TRẠNG THÁI MÓN TRỰC TIẾP TRÊN BILL BẰNG QUYỀN ADMIN
  // =========================================================================
  const updateBillItem = async (itemId, source, update, orderId) => {
    const key = `${source}-${itemId}`;
    if (actionLock.current.has(key)) return;

    actionLock.current.add(key);
    setUpdatingItems((items) => new Set(items).add(key));
    try {
      await update(requireId(itemId), staffId, requireSource(source), orderId);
      showToast('Đã cập nhật trạng thái món.', 'success');
    } catch (error) {
      showToast(extractErrorMessage(error, 'Không thể cập nhật món.'), 'error');
    } finally {
      try {
        await refreshActivity();
      } finally {
        actionLock.current.delete(key);
        setUpdatingItems((items) => {
          const next = new Set(items);
          next.delete(key);
          return next;
        });
      }
    }
  };

  // =========================================================================
  // HANDLERS: XÁC NHẬN THANH TOÁN (DÙNG CHUNG CHO BÀN, BILL LẺ, MANG VỀ, BOOKING)
  // =========================================================================
  const refreshActivity = async () => {
    await Promise.all([loadBookingsAndMap(), loadOperationalQueues(), loadPendingCalls(),
      ...(selectedTableIdRef.current ? [loadTableSession(selectedTableIdRef.current, true)] : [])]);
  };
  const staffPayment = useStaffPayment({
    showToast, onRefresh: refreshActivity,
    onPaymentError: message => setPaymentConfirmModal(current => current && { ...current, error: message }),
    onPaid: invoice => {
      setPaymentConfirmModal(current=>current&&Number(current.orderId)===Number(invoice.orderId)&&current.source==='ORDER_DETAIL'?null:current);
      if(invoice.paymentMethod==='CASH')setPaymentConfirmModal(null);
      setInvoiceModal(invoice);
      showToast(`Bill #${invoice.orderId} đã thanh toán (${invoice.paymentMethod}).`,'success');
    },
  });
  useEffect(()=>{if(staffPayment.open)setPaymentConfirmModal(null);},[staffPayment.open]);
  const openBillPayment = (bill, method='CASH', extra={}) => {
    try {requireId(bill?.orderId);requireSource(bill?.source);}catch(e){return showToast(e.message,'error');}
    if(bill.paymentStatus!=='UNPAID')return showToast('Chỉ thanh toán bill UNPAID; tải lại dữ liệu trước khi thao tác.','error');
    const amount=Number(bill.finalAmount ?? bill.totalAmount ?? 0);
    if(!Number.isFinite(amount)||amount<0)return showToast('Số tiền bill không hợp lệ.','error');
    setPaymentConfirmModal({targetType:extra.targetType||'TABLE_BILL',title:`Thanh toán • Bill #${bill.orderId}`,subtitle:extra.subtitle||'',
      orderId:bill.orderId,source:bill.source,tableId:extra.tableId??null,
      originalAmount:Number(bill.originalTotalAmount??bill.totalAmount??amount),discountAmount:Number(bill.discountAmount??0),amountToPay:amount,
      items:bill.items||[],method,cashReceived:'',email:'',error:'',
      paypalPending: bill.paypalPending ?? Boolean(bill.paypalOrderId), paypalOrderId: bill.paypalOrderId ?? null});
  };
  const openSingleBillPaymentConfirm = (bill, method = 'CASH') =>
    openBillPayment(bill, method, {
      tableId: selectedTableId, subtitle: tableSession?.tableName,
    });
  const openTablePaymentConfirm = async (table,method='CASH') => {
    if(!table?.id)return;
    try {
      const detail=normalizeTableRecord(unwrap(await waiterApi.getTableDetail(table.id,staffId)),table.areaName);
      const bills=detail.bills.filter(b=>b.paymentStatus==='UNPAID');
      if(bills.length!==1) {
        openTableDrawer(table.id, table.areaName);
        showToast(bills.length?'Chọn từng bill trong phiên bàn để thu đúng hóa đơn.':'Không có bill UNPAID để thu.','info');return;
      }
      openBillPayment(bills[0],method,{tableId:table.id,subtitle:detail.tableName});
    }catch(e){showToast(extractErrorMessage(e,'Không tải được hóa đơn'),'error');}
  };
  const openTakeawayPaymentConfirm = (order, method = 'CASH') =>
    openBillPayment(order, method, { targetType: 'TAKEAWAY', subtitle: 'Mang về' });
  const openBookingPaymentConfirm = (bk,method='CASH') => {
    if(bk.status!=='COMPLETED')return showToast('Booking CASH thanh toán khi khách nhận bàn. Booking PayPal chờ xác minh tự động.','error');
    openBillPayment({...bk,orderId:bk.orderDetailId,source:'ORDER_DETAIL',items:bk.orderedItems||bk.items},method,{targetType:'BOOKING',subtitle:`Đặt bàn #${bk.bookingId??bk.id}`});
  };
  const handleConfirmPaymentSubmit = async () => {
    if(!paymentConfirmModal||paymentSubmitting||staffPayment.busy)return;
    if((paymentConfirmModal.targetType==='TAKEAWAY'&&loadErrors.takeaway)||(paymentConfirmModal.targetType==='BOOKING'&&loadErrors.booking)||(paymentConfirmModal.targetType==='TABLE_BILL'&&(loadErrors.map||loadErrors.session)))return showToast('Hãy tải lại dữ liệu trước khi thu tiền.','error');
    const bill=paymentConfirmModal;
    const cash=Number(bill.cashReceived);
    if(bill.method==='CASH'&&(!bill.cashReceived.trim()||!Number.isFinite(cash)||cash<bill.amountToPay))return showToast('Số tiền thực nhận chưa đủ hoặc không hợp lệ.','error');
    const contact=String(bill.email||'').trim();
    if(contact&&!contact.includes('@')&&!/^\d{8,15}$/.test(contact))return showToast('Nhập email hoặc số điện thoại hợp lệ.','error');
    const customer=contact ? (contact.includes('@')?{customerEmail:contact}:{customerPhone:contact}) : {};
    if(actionLock.current.has('payment'))return;
    actionLock.current.add('payment');setPaymentSubmitting(true);
    setPaymentConfirmModal(current => current && { ...current, error: '' });
    try {
      // Re-read exact source + ID immediately before creating a QR or confirming receipt.
      let fresh;
      if(bill.targetType==='TAKEAWAY') fresh=extractArray(await staffActivityApi.getTakeawayOrders()).find(o=>o.source===bill.source&&Number(o.orderId)===Number(bill.orderId));
      else if(bill.tableId) fresh=normalizeTableRecord(unwrap(await waiterApi.getTableDetail(bill.tableId,staffId))).bills.find(o=>o.source===bill.source&&Number(o.orderId)===Number(bill.orderId));
      else if(bill.targetType==='BOOKING') {
        const list=extractArray(await staffBookingApi.getBookings(staffId,{}));
        const booking=list.find(o=>Number(o.orderDetailId)===Number(bill.orderId)&&o.status==='COMPLETED');
        if(booking)fresh={...booking,orderId:booking.orderDetailId,source:'ORDER_DETAIL'};
      }
      if(!fresh||fresh.paymentStatus!=='UNPAID'||Number(fresh.finalAmount??fresh.totalAmount)!==bill.amountToPay) {
        throw new Error('Đơn đã thay đổi. Mở lại hộp thoại để kiểm tra trước khi thu tiền.');
      }
      const paypalPending = fresh.paypalPending ?? Boolean(fresh.paypalOrderId);
      const paypalOrderId = paypalPending ? fresh.paypalOrderId ?? null : null;
      if (bill.method === 'CASH' && paypalPending
          && (!bill.paypalPending || paypalOrderId !== bill.paypalOrderId)) {
        setPaymentConfirmModal(current => current && {
          ...current, paypalPending, paypalOrderId,
          error: 'Đơn vừa cập nhật phiên PayPal. Kiểm tra lại trước khi xác nhận tiền mặt.',
        });
        return;
      }
      await staffPayment.pay({ ...bill, paypalPending, paypalOrderId }, bill.method, customer);
    }catch(e){showToast(extractErrorMessage(e,'Không xác minh được bill'),'error');await refreshActivity();}
    finally{actionLock.current.delete('payment');setPaymentSubmitting(false);}
  };

  // =========================================================================
  // HANDLERS: BOOKING (STAFF BOOKING API)
  // =========================================================================
  const handleUpdateBooking = async (bookingId, action) => {
    const targetBooking = bookings.find((b) => (b.bookingId ?? b.id) === bookingId);
    if(!targetBooking)return showToast('Không tìm thấy booking, hãy tải lại.','error');
    if(action==='approve' && (targetBooking.status!=='PENDING'||targetBooking.paymentMethod==='PAYPAL'))return showToast('Không duyệt thủ công Booking PayPal chưa thanh toán.','error');
    if(action==='reject' && isPaidStatus(targetBooking.paymentStatus))return showToast('Booking đã trả tiền: cần đối soát/hoàn tiền, chưa hỗ trợ hủy tại đây.','error');
    if (action === 'approve-cancel' && targetBooking.status !== 'CANCEL_REQUESTED') {
      return showToast('Đặt bàn này không còn yêu cầu hủy. Vui lòng tải lại lịch.', 'error');
    }
    if(action==='check-in' && (targetBooking.status!=='APPROVED'||(targetBooking.paymentMethod==='PAYPAL'&&targetBooking.paymentStatus!=='PAID')))return showToast('Booking chưa đủ điều kiện check-in.','error');
    const overrideTableId = bookingTableOverrides[bookingId]
      ? Number(bookingTableOverrides[bookingId])
      : null;

    if (action === 'check-in' && !targetBooking?.tableId && !overrideTableId) {
      showToast('Vui lòng chọn bàn trống cho khách check-in!', 'error');
      return;
    }

    let rejectReason = '';
    if (action === 'approve') {
      if (!(await ask({ title: 'Duyệt đặt bàn', message: `Xác nhận duyệt đặt bàn #${bookingId}?` }))) return;
    } else if (action === 'approve-cancel') {
      if (!(await ask({ title: 'Duyệt yêu cầu hủy đặt bàn', message: `Xác nhận hủy đặt bàn #${bookingId}?`, danger: true }))) return;
    } else if (action === 'reject') {
      const input = await ask({ title: 'Từ chối đặt bàn', field: 'Lý do từ chối (không bắt buộc)', multiline: true, maxLength: 250, confirmLabel: 'Từ chối', danger: true });
      if (input === null) return;
      rejectReason = input.trim();
    }

    setProcessingId(bookingId);
    try {
      if (action === 'approve') {
        await staffBookingApi.approveBooking(bookingId, staffId);
        showToast(`Đã duyệt đặt bàn #${bookingId}!`, 'success');
      } else if (action === 'approve-cancel') {
        await staffBookingApi.approveCancellation(bookingId, staffId);
        showToast(`Đã duyệt yêu cầu hủy đặt bàn #${bookingId}.`, 'success');
      } else if (action === 'reject') {
        await staffBookingApi.rejectBooking(bookingId, rejectReason, staffId);
        showToast(`Đã từ chối đặt bàn #${bookingId}.`, 'info');
      } else if (action === 'check-in-group') {
        if (!(await ask({ title: 'Check-in cả nhóm', message: 'Xác nhận nhận tất cả bàn còn lại của nhóm?' }))) return;
        await waiterApi.checkInGroup(bookingId);
        showToast('Đã check-in các bàn còn lại của nhóm.', 'success');
      } else if (action === 'check-in') {
        await waiterApi.checkInBooking(bookingId, staffId, overrideTableId);
        setBookingTableOverrides((prev) => {
          const next = { ...prev };
          delete next[bookingId];
          return next;
        });
        showToast(`Đã check-in khách đặt bàn #${bookingId}!`, 'success');
      }
      await loadBookingsAndMap();
    } catch (error) {
      showToast(extractErrorMessage(error, 'Có lỗi xảy ra khi xử lý đặt bàn!'), 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleCreateBooking = async () => {
    if(actionLock.current.has('booking-create'))return;
    if (!bookingForm.bookingTime || new Date(bookingForm.bookingTime).getTime()<=Date.now()) return showToast('Vui lòng chọn thời gian khách hẹn đến!', 'error');
    if (!bookingForm.customerId && !bookingForm.customerPhone.trim()) {
      return showToast('Vui lòng chọn tài khoản khách hàng hoặc nhập SĐT!', 'error');
    }
    const people=Number(bookingForm.numberOfPeople);
    if(!Number.isInteger(people)||people<1)return showToast('Số khách không hợp lệ.','error');
    const table=allTablesFlat.find(t=>Number(t.id)===Number(bookingForm.tableId));
    if(table?.capacity&&people>Number(table.capacity))return showToast('Số khách vượt sức chứa bàn.','error');
    actionLock.current.add('booking-create');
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
      if (!createdId) throw new Error('Chưa nhận được mã booking. Kiểm tra danh sách trước khi tạo lại.');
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
      showToast(`Đã tạo booking #${createdId} • ${created.status||'kiểm tra trạng thái trong danh sách'}`, 'success');
      await loadBookingsAndMap();
    } catch (e) {
      showToast(extractErrorMessage(e, 'Không thể tạo lịch đặt bàn!'), 'error');
    } finally { actionLock.current.delete('booking-create'); }
  };

  // =========================================================================
  // HANDLERS: BÀN, ORDER MÓN / COMBO, BƯNG MÓN
  // =========================================================================
  useEffect(() => {
    selectedTableIdRef.current=tableId;
    setTableSession(null);
    setCustomerKeyword('');
    resetDraft();
    setMenuSearchTerm('');
    if (tableId != null) loadTableSession(tableId, false);
  }, [tableId, loadTableSession, resetDraft, setMenuSearchTerm]);

  const openTableDrawer = (id, areaName = allTablesFlat.find((table) => table.id === Number(id))?.areaName) =>
    navigate(`${basePath}/tables/${id}${areaQuery(areaName)}`, { preventScrollReset: true });

  const handleCardClick = (table) => openTableDrawer(table.id, table.areaName);

  const handleSubmitTableOrder = async () => {
    const targetId = selectedTableId;
    if (!targetId || tableSession?.id !== targetId || loadErrors.session || !['EMPTY', 'OCCUPIED'].includes(tableSession.status)
      || tableOrderCart.length === 0 || actionLock.current.has('create-table')) return;
    actionLock.current.add('create-table');
    setSubmittingTableOrder(true);
    try {
      await staffActivityApi.createTableOrder(
        targetId,
        {
          tableId: targetId,
          orderType: 'DINE_IN',
          voucherCode: tableOrderMeta.voucherCode.trim() || null,
          items: tableOrderCart.map(mapCartItemToPayload),
        }
      );
      if (selectedTableIdRef.current === targetId) {
        resetDraft();
      }
      showToast('Đã gửi đơn gọi món xuống quầy Pha chế!', 'success');

      await Promise.all([
        loadBookingsAndMap(),
        loadOperationalQueues(),
        ...(selectedTableIdRef.current === targetId ? [loadTableSession(targetId, true)] : []),
      ]);
    } catch (e) {
      showToast(extractErrorMessage(e, 'Lỗi khi gửi đơn gọi món! Hãy kiểm tra bill trước khi thử lại.'), 'error');
    } finally {
      actionLock.current.delete('create-table');
      setSubmittingTableOrder(false);
    }
  };

  const handleCreateTakeaway = async (customerId) => {
    if (activeTab !== 'TAKEAWAY' || !tableOrderCart.length || actionLock.current.has('create-table')) return false;
    actionLock.current.add('create-table');
    setSubmittingTableOrder(true);
    try {
      const response = await staffActivityApi.createTakeawayOrder({
        orderType: 'TAKEAWAY',
        customerId: customerId || null,
        voucherCode: tableOrderMeta.voucherCode.trim() || null,
        items: tableOrderCart.map(mapCartItemToPayload),
      });
      if (selectedTableIdRef.current == null) {
        resetDraft();
      }
      await loadOperationalQueues();
      showToast('Đã tạo đơn mang về. Đơn đang chờ thanh toán.', 'success');
      return unwrap(response);
    } catch (error) {
      showToast(extractErrorMessage(error, 'Không thể tạo đơn mang về.'), 'error');
      return false;
    } finally {
      actionLock.current.delete('create-table');
      setSubmittingTableOrder(false);
    }
  };
  const runTakeawayEdit = async (action) => {
    if (activeTab !== 'TAKEAWAY' || actionLock.current.has('edit-takeaway') || staffPayment.busy || paymentSubmitting) return false;
    actionLock.current.add('edit-takeaway');
    setSubmittingTableOrder(true);
    try {
      await action();
      await loadOperationalQueues();
      showToast('Đã cập nhật đơn mang về.', 'success');
      return true;
    } catch (error) {
      showToast(extractErrorMessage(error, 'Không thể sửa đơn mang về.'), 'error');
      await loadOperationalQueues();
      return false;
    } finally {
      actionLock.current.delete('edit-takeaway');
      setSubmittingTableOrder(false);
    }
  };

  const handleAppendTakeaway = async (order, items) => {
    const saved = await runTakeawayEdit(() => staffActivityApi.appendTakeawayItems(
      order.orderId, order.source, items.map(mapCartItemToPayload)
    ));
    return saved ? order : false;
  };

  const handleAssignCustomer = async (customer) => {
    if (!selectedTableId || !customer?.id || loadErrors.session || tableSession?.status !== 'OCCUPIED') return false;
    try {
      await waiterApi.assignCustomerToTable(selectedTableId, customer.id);
      setCustomerKeyword('');
      showToast('Đã cập nhật khách cho bàn.', 'success');
      await refreshActivity();
      return true;
    } catch (error) {
      showToast(extractErrorMessage(error, 'Không thể cập nhật khách cho bàn này.'), 'error');
      return false;
    }
  };

  const handleApplyVoucher = async (bill, code) => {
    if (!selectedTableId || loadErrors.session) return;
    try {
      await staffActivityApi.applyVoucher(bill.orderId, bill.source, code);
      showToast('Đã áp dụng voucher.', 'success');
      await refreshActivity();
    } catch (error) {
      showToast(extractErrorMessage(error, 'Không thể áp voucher.'), 'error');
    }
  };

  const handleCancelPendingItem = async (item) => {
    const itemId = item.itemId || item.id;
    const reason = await ask({ title: 'Hủy món', message: item.productName, field: 'Lý do gửi cho khách',
      required: true, multiline: true, maxLength: 200, confirmLabel: 'Hủy món', danger: true });
    if (!reason) return;
    try {
      await staffActivityApi.cancelItem(itemId, requireSource(item.source), reason);
      showToast(`Đã xóa món "${item.productName}"!`, 'success');
      if (item.editableTakeawayItem) {
        await loadOperationalQueues();
      } else if (selectedTableId) {
        await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
      }
    } catch (e) {
      showToast(extractErrorMessage(e, 'Không thể xóa món này!'), 'error');
    }
  };

  const savePendingItem = async (changes) => {
    await staffActivityApi.updateItem(editingItem.itemId || editingItem.id, editingItem.source, changes);
    setEditingItem(null);
    await refreshActivity();
    showToast('Đã cập nhật số lượng và ghi chú món.', 'success');
  };

  const handleTransferTable = async () => {
    if(!tableSession||!selectedTableId||tableSession.status!=='OCCUPIED')return;
    const candidates=emptyTables.filter(t=>t.id!==selectedTableId);
    if (!candidates.length) return showToast('Hiện chưa có bàn trống để chuyển.', 'error');
    const answer = await ask({
      title: 'Chuyển bàn',
      field: 'Bàn trống',
      options: candidates.map((table) => ({
        value: table.id,
        label: [table.tableName, table.areaName].filter(Boolean).join(' · '),
      })),
      confirmLabel: 'Chuyển bàn',
    });
    if(!answer)return;
    const dest=candidates.find(t=>Number(t.id)===Number(answer));
    if(!dest)return showToast('Bàn đích không khả dụng.','error');
    try {await waiterApi.transferTable(selectedTableId,dest.id,staffId);openTableDrawer(dest.id, dest.areaName);await refreshActivity();showToast('Đã chuyển bàn.','success');}catch(e){showToast(extractErrorMessage(e,'Không thể chuyển bàn'),'error');}
  };

  const handleReleaseTable = async () => {
    if (!selectedTableId) return;
    if (tableSession?.canRelease !== true || loadErrors.session) {
      showToast(
        tableSession?.releaseBlockReason || 'Chưa xác nhận đủ điều kiện giải phóng bàn!',
        'error'
      );
      return;
    }
    try {
      await waiterApi.releaseTable(selectedTableId, staffId);
      showToast('Đã dọn dẹp và trả bàn về trạng thái trống!', 'success');
      await Promise.all([loadBookingsAndMap(), loadTableSession(selectedTableId, true)]);
    } catch (e) {
      showToast(extractErrorMessage(e, 'Không thể giải phóng bàn!'), 'error');
    }
  };

  const handleCheckInAtTable = async () => {
    if (!selectedTableId) return;
    try {
      const bookingId = tableSession?.activeBookingId || tableSession?.bookingInfo?.bookingId;
      if (bookingId) {
        await waiterApi.checkInBooking(bookingId, staffId, null);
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
  const handleApplyTakeawayVoucher = async (ord, code) => {
    const orderId=ord.orderId;
    try {
      await staffActivityApi.applyVoucher(orderId,ord.source,code);
      showToast(`Đã áp dụng mã ${code} cho đơn #${orderId}!`, 'success');
      await loadOperationalQueues();
    } catch (e) {
      showToast(extractErrorMessage(e, 'Mã voucher không hợp lệ!'), 'error');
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

  const isBellRinging = bellBurst;

  // =========================================================================
  // RENDER HELPER: DÒNG MÓN TRONG BILL VỚI TRẠNG THÁI & CẬP NHẬT QUYỀN ADMIN
  // =========================================================================
  const updateBillStage = async (bill, stage, takeaway) => {
    const keyForBill = billKey(bill);
    const activeItems = (bill.items || []).filter((item) => !item.readOnly && nextItemAction[item.status]);
    const targets = activeItems.filter((item) => item.status === stage);
    const keys = activeItems.map((item) => `${item.source || bill.source}-${item.itemId ?? item.id}`);
    if (!targets.length || keys.some((key) => actionLock.current.has(key))) return;
    keys.forEach((key) => actionLock.current.add(key));
    setUpdatingItems((items) => new Set([...items, ...keys]));
    setUpdatingBills((bills) => new Set(bills).add(keyForBill));
    try {
      const orderId = requireId(bill.orderId);
      const source = requireSource(bill.source);
      if (stage === 'AWAITING_CONFIRMATION') {
        await staffActivityApi.confirmItems(orderId, source, targets.map((item) => item.itemId ?? item.id));
      } else if (stage === 'PENDING') await baristaApi.confirmOrder(orderId, staffId, source);
      else if (stage === 'PREPARING') await baristaApi.completeOrder(orderId, staffId, source);
      else if (takeaway) await staffActivityApi.completeTakeaway(orderId, source);
      else {
        const servingItems = targets.map((item) => ({
          id: requireId(item.itemId ?? item.id), source: requireSource(item.source || source),
        }));
        for (const item of servingItems) await waiterApi.serveItem(item.id, item.source, staffId);
      }
      showToast(`Đã cập nhật ${targets.length} món trong đơn #${orderId}.`, 'success');
    } catch (error) {
      showToast(extractErrorMessage(error, 'Không thể cập nhật cả đơn.'), 'error');
    } finally {
      try {
        await refreshActivity();
      } finally {
        keys.forEach((key) => actionLock.current.delete(key));
        setUpdatingItems((items) => new Set([...items].filter((key) => !keys.includes(key))));
        setUpdatingBills((bills) => {
          const next = new Set(bills);
          next.delete(keyForBill);
          return next;
        });
      }
    }
  };

  const renderBillItemWithAdminStatus = (item, fallbackSource, key) => {
    const itemId = item.itemId ?? item.id;
    const source = item.source || fallbackSource;
    const status = String(item.status || '').toUpperCase();
    const badge = ITEM_STATUS_BADGE[status];
    const name = item.productName || 'Món';
    const updating = updatingItems.has(`${source}-${itemId}`);
    const available = itemId && source && !item.readOnly;
    const canUpdate = available && (item.tableActivityItem ? !loadErrors.session : !loadErrors.takeaway);
    const canEditTable = canUpdate && item.tableActivityItem && ['AWAITING_CONFIRMATION', 'PENDING'].includes(status)
      && !isPaidStatus(item.billPaymentStatus) && !item.paypalPending && tableSession?.status !== 'PAYMENT_REQUESTED';
    const canEdit = canEditTable || item.editableTakeawayItem;
    const editBusy = updating || item.billItemBusy || (item.editableTakeawayItem && orderDraft.submittingTableOrder);
    const action = canUpdate ? nextItemAction[status] : null;
    const quantity = item.quantity || 1;
    const productLabel = item.sizeName ? `${name} · ${item.sizeName}` : name;

    return (
      <div key={key} className="space-y-1.5">
        <div className="relative isolate rounded-lg border border-slate-800 bg-slate-900/70 px-2.5 py-1.5">
          {canEdit && <button type="button" aria-label={`Sửa số lượng hoặc ghi chú · ${productLabel}`}
            title={`Chỉnh sửa ${productLabel}`} disabled={editBusy}
            onClick={() => setEditingItem({ ...item, productName: name, source })}
            className="absolute inset-0 z-0 cursor-pointer rounded-lg hover:bg-slate-800/70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-amber-400 disabled:cursor-wait" />}
          <div className="pointer-events-none relative grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
            <span className={`text-sm font-bold leading-tight text-white ${canEdit ? 'truncate' : 'break-words'}`}>{productLabel}</span>
            <strong className="whitespace-nowrap text-right text-sm tabular-nums text-slate-100">
              {formatVND(item.subTotal ?? Number(item.price || 0) * quantity)}
            </strong>
            <div className="flex min-w-0 flex-wrap items-center gap-1 py-0.5 text-xs">
              <span className="font-semibold text-amber-300">×{quantity}</span>
              {quantity > 1 && <span className="text-slate-400">{formatVND(item.price)}/món</span>}
              {badge && <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${badge.cls}`}>{item.statusLabel ?? badge.label}</span>}
            </div>
            <div className="flex items-center justify-end gap-0.5">
              {action && <button type="button" disabled={updating || item.billItemBusy} aria-label={`${action.label} · ${name}`}
                onClick={() => updateBillItem(itemId, source, action.update, item.orderId)}
                className="pointer-events-auto inline-flex min-h-8 items-center gap-0.5 rounded-md px-1 text-xs font-bold text-sky-300 hover:bg-slate-800 focus-visible:outline-sky-400 disabled:opacity-60">
                {updating ? 'Đang cập nhật…' : action.label}
                <ChevronRight size={12} aria-hidden="true" />
              </button>}
              {canEdit && <button type="button" disabled={editBusy} aria-label={`Xóa món · ${name}`}
                onClick={() => handleCancelPendingItem({ ...item, productName: name, source })}
                className="pointer-events-auto grid size-8 place-items-center rounded-md text-rose-300 hover:bg-rose-500/20 focus-visible:outline-rose-400 disabled:opacity-60">
                <Trash2 size={14} aria-hidden="true" />
              </button>}
            </div>
          </div>
          {item.toppings?.length > 0 && (
            <p className="pointer-events-none relative text-xs text-slate-300">
              {item.toppings.map((topping) => `+ ${topping.toppingName} × ${topping.quantity || 1} (${formatVND(topping.price)})`).join(' · ')}
            </p>
          )}
          {item.note && <p className={`pointer-events-none relative break-words text-xs text-amber-200 ${canEdit ? 'line-clamp-1' : ''}`}>Ghi chú · {item.note}</p>}
        </div>

        {item.isCombo && item.comboItems?.length > 0 && (
          <ul className="ml-3 space-y-1 border-l-2 border-slate-700 pl-2.5 text-xs text-slate-300">
            {item.comboItems.map((part, index) => {
              const label = `${part.productName}${part.sizeName ? ` · ${part.sizeName}` : ''} × ${part.quantity}`;
              return (
                <li key={part.comboItemId ?? index}>
                  {canUpdate && status === 'PREPARING' && part.comboItemId ? (
                    <button type="button" aria-pressed={Boolean(part.isCompleted)} disabled={updating}
                      onClick={() => updateBillItem(itemId, source, (id, staff, itemSource) =>
                        baristaApi.toggleComboSubItem(id, part.comboItemId, staff, itemSource))}
                      className="flex items-center gap-1.5 py-1 text-left hover:text-white disabled:opacity-60">
                      {part.isCompleted ? <CheckSquare size={14} aria-hidden="true" /> : <Square size={14} aria-hidden="true" />}
                      <span className={part.isCompleted ? 'line-through' : ''}>{label}</span>
                    </button>
                  ) : <span>{label}</span>}
                </li>
              );
            })}
          </ul>
        )}

      </div>
    );
  };

 return { ...orderDraft, activeTab, setActiveTab, bookingPage: view === 'bookings', closeTablePage, updateBillStage, updatingBills, updatingItems, pendingCalls, acknowledgeTableCall, editingItem, setEditingItem, savePendingItem, loading, wsConnected, notifications, setNotifications, showNotifPopover, setShowNotifPopover, notifRef, toast, selectedTableId, setShowCreateBookingModal, loadBookingsAndMap, loadOperationalQueues, loadTableSession, loadCatalog, openTableDrawer, isBellRinging, bookings, loadErrors, refreshActivity, tableMap, selectedAreaName, setSelectedAreaName, allTablesFlat, getBookingsForTable, areaMergedTables, openTablePaymentConfirm, handleCardClick, takeawayOrders, customers, showToast, openTakeawayPaymentConfirm, handleApplyTakeawayVoucher, handleOpenInvoiceById, renderBillItemWithAdminStatus, processingId, bookingStatusFilter, setBookingStatusFilter, bookingDateFilter, setBookingDateFilter, bookingTableOverrides, setBookingTableOverrides, emptyTables, filteredBookingsList, openBookingPaymentConfirm, handleUpdateBooking, tableSession, sessionLoading, customerKeyword, setCustomerKeyword, customerSearchResults, openSingleBillPaymentConfirm, handleAssignCustomer, handleApplyVoucher, handleTransferTable, handleReleaseTable, handleCheckInAtTable, paymentConfirmModal, setPaymentConfirmModal, paymentSubmitting, handleConfirmPaymentSubmit, products, combos, menuCategories, handleSubmitTableOrder, handleCreateTakeaway, handleAppendTakeaway, showCreateBookingModal, bookingForm, setBookingForm, handleCreateBooking, invoiceModal, setInvoiceModal, staffPayment };
}
