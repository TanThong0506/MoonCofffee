import { getApiErrorMessage as extractErrorMessage } from '../../../../api/apiErrors';
import { getBookingDay } from '../shared/bookingCalendarDates';
import { useActionDialog } from '../../../../components/ActionDialog';
import { useOutletContext } from 'react-router-dom';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { cashierApi, staffBookingApi, staffActivityApi, waiterApi } from '../../../../api/staff/staffModulesApi';
import { getStaffBillAmount, useStaffPayment } from '../shared/useStaffPayment';
import { CheckCircle2, Clock, Ban, ShoppingCart, Coffee, PlusCircle } from 'lucide-react';
import { createStaffStompClient } from '../shared/staffSocket';
import { useLiveRefresh } from '../../../../api/useLiveRefresh';
import { isPaidStatus, CASHIER_ALLOWED_ROLES } from './cashierUtils';
import { staffApi } from '../../../../api/staff/staffApi';

function isPayableTableBill(bill) {
  return bill?.paymentStatus === 'UNPAID' && bill.items?.some((item) =>
    item.status !== 'CANCELLED' && item.status !== 'IN_CART');
}

export function useCashierActivity() {
  const ask = useActionDialog();
  const { featurePermissions = [] } = useOutletContext() ?? {};
  const [cashierId, setCashierId] = useState(null);
  const [currentUserRole, setCurrentUserRole] = useState('');
  const [cashierClockedIn, setCashierClockedIn] = useState(false);
  const [cashierShiftLoading, setCashierShiftLoading] = useState(false);
  const [areasData, setAreasData] = useState([]);
  const [activeArea, setActiveArea] = useState('ALL');
  const [tableStatusFilter, setTableStatusFilter] = useState('ALL');

  const [selectedTable, setSelectedTable] = useState(null);
  const selectedTableRef = useRef(null);
  useEffect(() => {
    selectedTableRef.current = selectedTable;
  }, [selectedTable]);

  const [orderDetails, setOrderDetails] = useState(null);
  const [officialInvoice, setOfficialInvoice] = useState(null);

  const [loading, setLoading] = useState(true);
  const [orderLoading, setOrderLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const checkoutLock = useRef(false);

  const [createOrderMode,setCreateOrderMode] = useState(null);
  const [customerIdentifier, setCustomerIdentifier] = useState('');

  const [showPrintModal, setShowPrintModal] = useState(false);

  // STATE ĐƠN MANG VỀ
  const [showTakeawayModal, setShowTakeawayModal] = useState(false);
  const [takeawayOrders, setTakeawayOrders] = useState([]);
  const [takeawayLoading, setTakeawayLoading] = useState(false);
  const [takeawayError, setTakeawayError] = useState('');

  const [showHistoryModal, setShowHistoryModal] = useState(false);

  // Tổng kết doanh thu trong ca
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [revenueSummary, setRevenueSummary] = useState(null);
  const [shiftLoading, setShiftLoading] = useState(false);
  const shiftSummaryRequest = useRef(0);

  // STATE QUẢN LÝ SỔ QUỸ: PHIẾU THU & PHIẾU CHI
  const [showCashVoucherModal, setShowCashVoucherModal] = useState(false);
  const [cashVoucherTab, setCashVoucherTab] = useState('CREATE');
  const [voucherFormType, setVoucherFormType] = useState('PAYMENT');
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutReason, setPayoutReason] = useState('');
  const [voucherNote, setVoucherNote] = useState('');
  const [payoutFile, setPayoutFile] = useState(null);

  const [cashVouchersList, setCashVouchersList] = useState([]);
  const [cashVouchersLoading, setCashVouchersLoading] = useState(false);
  const [cashVouchersError, setCashVouchersError] = useState('');
  const cashVouchersRequest = useRef(0);
  const [voucherStatusFilter, setVoucherStatusFilter] = useState('');
  const [voucherTypeFilter, setVoucherTypeFilter] = useState('');

  // STATE QUẢN LÝ ĐẶT BÀN (BOOKING - /api/v1/staff/bookings)
  const [showBookingModal, setShowBookingModal] = useState(false);
  const [bookings, setBookings] = useState([]);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [bookingFilter, setBookingFilter] = useState('ALL');
  const [bookingDateFilter, setBookingDateFilter] = useState(getBookingDay);
  const [bookingError, setBookingError] = useState('');
  const [bookingTableOverrides, setBookingTableOverrides] = useState({});

  const [notifications, setNotifications] = useState([]);
  const [showNotificationMenu, setShowNotificationMenu] = useState(false);
  const notifMenuRef = useRef(null);

  const [toast, setToast] = useState({ show: false, message: '', type: 'info' });

  const showToast = useCallback((message, type = 'info') => {
    setToast({ show: true, message, type });
  }, []);

  useEffect(() => {
    if (!cashierId || currentUserRole !== 'CASHIER') {
      setCashierClockedIn(false);
      setCashierShiftLoading(false);
      return undefined;
    }

    let active = true;
    const refreshShift = async () => {
      if (active) setCashierShiftLoading(true);
      try {
        const response = await staffApi.getMySchedule(cashierId);
        const schedules = response?.result || response?.data?.data || response?.data || response || [];
        const rows = Array.isArray(schedules) ? schedules : schedules?.schedules ?? [];
        const clockedIn = rows.some((shift) => shift.canCheckOut === true || shift.status === 'IN_PROGRESS' ||
          Boolean(shift.actualCheckIn ?? shift.checkInTime) && !(shift.actualCheckOut ?? shift.checkOutTime));
        if (active) setCashierClockedIn(clockedIn);
      } catch {
        if (active) setCashierClockedIn(false);
      } finally {
        if (active) setCashierShiftLoading(false);
      }
    };

    void refreshShift();
    const interval = window.setInterval(refreshShift, 30_000);
    window.addEventListener('focus', refreshShift);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshShift);
    };
  }, [cashierId, currentUserRole, showBookingModal]);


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
    const storedUser =
      localStorage.getItem('user_info') || localStorage.getItem('user');
    if (storedUser) {
      try {
        const parsed = JSON.parse(storedUser);
        const id =
          parsed?.id ||
          parsed?.userId ||
          parsed?.staffId ||
          parsed?.user?.id ||
          parsed?.user?.userId;
        setCashierId(id);

        const rawRole =
          parsed?.role?.roleName ||
          parsed?.roleName ||
          parsed?.role ||
          parsed?.user?.role?.roleName ||
          parsed?.user?.role ||
          '';
        const normalizedRole = String(rawRole)
          .toUpperCase()
          .replace(/^ROLE_/, '');
        setCurrentUserRole(normalizedRole);
      } catch {
        // Bỏ qua lỗi parse
      }
    }
  }, []);

  const hasCashierPrivilege =
    Boolean(cashierId) && CASHIER_ALLOWED_ROLES.includes(currentUserRole);
  const canViewCashVouchers = featurePermissions.includes('CASH_VOUCHER_VIEW');
  const canCreateCashVouchers = featurePermissions.includes('CASH_VOUCHER_CREATE');

  const buildCustomerPayload = (rawInput = '') => {
    const trimmed = String(rawInput || '').trim();
    if (!trimmed) return {};
    if (trimmed.includes('@')) return {customerEmail: trimmed};
    if (/^\d{8,15}$/.test(trimmed.replace(/[\s.-]/g, ''))) return {customerPhone: trimmed.replace(/[\s.-]/g, '')};
    if (/^\d+$/.test(trimmed)) return {customerId:Number(trimmed)};
    throw new Error('Nhập ID, email hoặc số điện thoại hợp lệ.');
  };

  // =========================================================================
  // 1. LẤY SƠ ĐỒ BÀN, ĐƠN MANG VỀ, BOOKING CHỜ DUYỆT & PHIẾU THU/CHI
  // =========================================================================
  const fetchTakeawayOrders = useCallback(
    async (silent = true, overrideId = null) => {
      const id = overrideId || cashierId;
      if (!id) return;
      try {
        if (!silent) setTakeawayLoading(true);
        const res = await staffActivityApi.getTakeawayOrders();
        const list = res?.data?.data || res?.data || res || [];
        setTakeawayOrders(Array.isArray(list) ? list : []);
        setTakeawayError('');
      } catch (err) {
        setTakeawayError(extractErrorMessage(err, 'Không thể tải danh sách đơn mang về.'));
      } finally {
        if (!silent) setTakeawayLoading(false);
      }
    },
    [cashierId]
  );

  const fetchBookings = useCallback(async (silent = false, overrideId = null) => {
    const id = overrideId || cashierId;
    if (!id) return;
    if (!silent) setBookingLoading(true);
    try {
      const res = await staffBookingApi.getBookings(id);
      const list = res?.data?.data || res?.data || res;
      if (!Array.isArray(list)) throw new Error('Dữ liệu lịch đặt bàn không hợp lệ.');
      setBookings(list);
      setBookingError('');
    } catch (err) {
      setBookingError(extractErrorMessage(err, 'Không thể tải lịch đặt bàn.'));
    } finally {
      if (!silent) setBookingLoading(false);
    }
  }, [cashierId]);

  const fetchCashVouchers = useCallback(
    async (statusVal = voucherStatusFilter, typeVal = voucherTypeFilter, silent = false) => {
      const request = ++cashVouchersRequest.current;
      if (!silent) setCashVouchersLoading(true);
      try {
        const res = await cashierApi.getCashVouchers({ status: statusVal, voucherType: typeVal });
        if (request !== cashVouchersRequest.current) return;
        const list = res?.data?.data || res?.data || res || [];
        setCashVouchersList(Array.isArray(list) ? list : []);
        setCashVouchersError('');
      } catch (err) {
        if (request !== cashVouchersRequest.current) return;
        setCashVouchersList([]);
        setCashVouchersError(extractErrorMessage(err, 'Không thể tải danh sách phiếu thu / chi.'));
      } finally {
        if (request === cashVouchersRequest.current) setCashVouchersLoading(false);
      }
    },
    [voucherStatusFilter, voucherTypeFilter]
  );

  useLiveRefresh(() => fetchCashVouchers(voucherStatusFilter, voucherTypeFilter, true), {
    enabled: canViewCashVouchers && showCashVoucherModal && cashVoucherTab === 'LIST',
    intervalMs: 15000,
  });

  const fetchAreas = useCallback(
    async (isSilent = false) => {
      let currentId = cashierId;
      if (!currentId) {
        const storedUser =
          localStorage.getItem('user_info') || localStorage.getItem('user');
        if (storedUser) {
          try {
            const parsed = JSON.parse(storedUser);
            currentId =
              parsed?.id ||
              parsed?.userId ||
              parsed?.staffId ||
              parsed?.user?.id;
          } catch {
            // Bỏ qua
          }
        }
      }

      if (!currentId) {
        setLoading(false);
        return;
      }

      try {
        if (!isSilent) setLoading(true);
        const res = await cashierApi.getTableMap(currentId);
        const rawData = res?.data?.data || res?.data || res?.result || res;

        const mapTableItem = (t) => ({
          id: t?.id || t?.tableId,
          tableName: t?.tableName || t?.name || `Bàn ${t?.id}`,
          status: t?.status || t?.tableStatus || 'EMPTY',
          paymentStatus: t?.paymentStatus || null,
          activeOrderId: t?.activeOrderId || t?.orderId || null,
          totalAmount: Number(t?.totalAmount ?? t?.totalPrice ?? 0),
          sessionTotalAmount: Number(
            t?.sessionTotalAmount ?? t?.totalAmount ?? 0
          ),
          paidAmount: Number(t?.paidAmount ?? 0),
          unpaidAmount: Number(t?.unpaidAmount ?? 0),
          totalBillsCount: Array.isArray(t?.bills)
            ? t.bills.filter((bill) => isPaidStatus(bill.paymentStatus)).length
            : Number(t?.totalBillsCount ?? 0),
          unpaidBillsCount: Number(t?.unpaidBillsCount ?? 0),
          unservedItemsCount: Number(t?.unservedItemsCount ?? 0),
          canRelease: t?.canRelease !== false,
          customerId: t?.customerId || t?.bookingInfo?.customerId || null,
          customerName: t?.customerName || null,
          customerPhone: t?.customerPhone || null,
          customerEmail: t?.customerEmail || null,
          waiterId: t?.waiterId || null,
          waiterName: t?.waiterName || null,
          bookingInfo: t?.bookingInfo || null,
        });

        let cleanedAreas = [];

        if (Array.isArray(rawData)) {
          cleanedAreas = rawData.map((area, idx) => {
            const rawTables =
              area?.tables || area?.tableList || area?.listTable || [];
            return {
              id: area?.id || idx,
              name: area?.areaName || area?.name || `Khu ${idx + 1}`,
              tables: Array.isArray(rawTables)
                ? rawTables.map(mapTableItem)
                : [],
            };
          });
        } else if (typeof rawData === 'object' && rawData !== null) {
          cleanedAreas = Object.keys(rawData).map((zoneName, idx) => {
            const rawTables = Array.isArray(rawData[zoneName])
              ? rawData[zoneName]
              : [];
            return {
              id: `zone-${idx}`,
              name: zoneName,
              tables: rawTables.map(mapTableItem),
            };
          });
        }

        setAreasData(cleanedAreas);

        setSelectedTable((prev) => {
          if (!prev) return null;
          for (const a of cleanedAreas) {
            const found = a.tables.find((tb) => tb.id === prev.id);
            if (found) {
              if (found.status === 'EMPTY' || found.status === 'OUT_OF_SERVICE') {
                setOrderDetails(null);
              }
              return found;
            }
          }
          return prev;
        });

        fetchTakeawayOrders(true, currentId);
        fetchBookings(true, currentId);
      } catch (err) {
        if (!isSilent) {
          setAreasData([]);
          showToast(
            extractErrorMessage(err, 'Bạn chưa chấm công vào ca!'),
            'error'
          );
        }
      } finally {
        if (!isSilent) setLoading(false);
      }
    },
    [
      cashierId,
      fetchTakeawayOrders,
      fetchBookings,
      fetchCashVouchers,
      showToast,
    ]
  );

  useEffect(() => {
    if (cashierId) {
      fetchAreas();
    }
  }, [cashierId, fetchAreas]);

  // =========================================================================
  // 2. LẤY CHI TIẾT TOÀN BỘ HÓA ĐƠN CỦA BÀN TRONG PHIÊN
  // =========================================================================
  const fetchTableOrderDetails = useCallback(
    async (tableId, isSilent = false) => {
      if (!tableId || !cashierId) return;
      const isSelected = () => Number(selectedTableRef.current?.id) === Number(tableId);
      if (!isSelected()) return;
      try {
        if (!isSilent) setOrderLoading(true);
        const res = await cashierApi.getTableOrder(tableId, cashierId);
        const detail =
          res?.data?.data || res?.data || res?.result || res || null;
        if (isSelected()) setOrderDetails(detail);

      } catch (err) {
        if (!isSelected()) return;
        setOrderDetails(null);
        if (!isSilent) {
          showToast(
            extractErrorMessage(err, 'Bàn này chưa có đơn hàng hoạt động!'),
            'info'
          );
        }
      } finally {
        if (!isSilent && isSelected()) setOrderLoading(false);
      }
    },
    [cashierId, showToast]
  );

  const handleSelectTable = async (table) => {
    selectedTableRef.current = table;
    setSelectedTable(table);
    setOrderLoading(false);
    setOrderDetails(null);
    setOfficialInvoice(null);
    setCustomerIdentifier('');

    const tableId = table?.id || table?.tableId;
    if (!tableId || !cashierId) return;
    if (table?.status === 'EMPTY' || table?.status === 'OUT_OF_SERVICE') return;
    await fetchTableOrderDetails(tableId, false);
  };

  const syncCashierOperations = useCallback(() => {
    void fetchAreas(true);
    void fetchBookings(true, cashierId);
    void fetchTakeawayOrders(true, cashierId);
    const active = selectedTableRef.current;
    if (active?.id) void fetchTableOrderDetails(active.id, true);
  }, [cashierId, fetchAreas, fetchBookings, fetchTakeawayOrders, fetchTableOrderDetails]);
  useLiveRefresh(syncCashierOperations, { enabled: Boolean(cashierId), intervalMs: 15000 });

  useEffect(() => {
    if (!cashierId) return;
    let stompClient = null;
    try {
      stompClient = createStaffStompClient({
        onConnect: () => {
          syncCashierOperations();
          const syncSelectedTableIfMatch = (tableIdFromMsg) => {
            const curr = selectedTableRef.current;
            if (curr && (!tableIdFromMsg || Number(curr.id) === Number(tableIdFromMsg))) {
              fetchTableOrderDetails(curr.id, true);
            }
            fetchAreas(true);
          };

          stompClient.subscribe('/topic/cashiers', (message) => {
            if (!message?.body) return;
            try {
              const data = JSON.parse(message.body);
              const eventType = String(data.type || 'INFO').toUpperCase();

              if (canViewCashVouchers && eventType.startsWith('CASH_VOUCHER_')) {
                fetchCashVouchers(voucherStatusFilter, voucherTypeFilter, true);
                return;
              }

              if (data.message) {
                const newNotif = {
                  id: Date.now() + Math.random(),
                  type: eventType,
                  message: data.message,
                  tableId: data.tableId || null,
                  orderId: data.orderId || null,
                  time: new Date().toLocaleTimeString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                };
                setNotifications((prev) => [newNotif, ...prev].slice(0, 30));
                showToast(newNotif.message, 'info');
              }

              if (
                eventType === 'TABLE_RELEASED' &&
                selectedTableRef.current?.id === data.tableId
              ) {
                setSelectedTable(null);
                setOrderDetails(null);
                setCustomerIdentifier('');
                fetchAreas(true);
                return;
              }

              if (eventType.startsWith('BOOKING_')) {
                fetchBookings(true, cashierId);
              }
              if (eventType.startsWith('TAKEAWAY_') || ['ORDER_PAID', 'PAYMENT_REQUESTED', 'PAYMENT_CANCELLED', 'PAYMENT_FAILED'].includes(eventType)) {
                fetchTakeawayOrders(true, cashierId);
              }

              syncSelectedTableIfMatch(data.tableId);
            } catch {
              fetchAreas(true);
            }
          });

          stompClient.subscribe('/topic/bookings', () => {
            fetchBookings(true, cashierId);
            fetchAreas(true);
          });

          stompClient.subscribe('/topic/bartender', (message) => {
            if (!message?.body) return;
            try {
              const data = JSON.parse(message.body);
              if (!data.tableId || data.orderType === 'TAKEAWAY') fetchTakeawayOrders(true, cashierId);
              syncSelectedTableIfMatch(data.tableId);
            } catch {
              syncSelectedTableIfMatch(null);
            }
          });

          stompClient.subscribe('/topic/waiters', (message) => {
            if (!message?.body) return;
            try {
              const data = JSON.parse(message.body);
              if (
                data.type === 'TABLE_RELEASED' &&
                selectedTableRef.current?.id === data.tableId
              ) {
                setSelectedTable(null);
                setOrderDetails(null);
                setCustomerIdentifier('');
                fetchAreas(true);
                return;
              }
              syncSelectedTableIfMatch(data.tableId);
            } catch {
              syncSelectedTableIfMatch(null);
            }
          });
        },
      });
      stompClient.activate();
    } catch {
      // Bỏ qua lỗi khởi tạo socket
    }

    return () => {
      if (stompClient) {
        try {
          stompClient.deactivate();
        } catch {
          // Bỏ qua
        }
      }
    };
  }, [
    cashierId,
    syncCashierOperations,
    bookingDateFilter,
    voucherStatusFilter,
    voucherTypeFilter,
    fetchAreas,
    fetchTableOrderDetails,
    fetchCashVouchers,
    canViewCashVouchers,
    fetchBookings,
    showToast,
  ]);

  const handleConfirmNotification = (id) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const handleClearAllNotifications = () => {
    setNotifications([]);
  };

  // =========================================================================
  // 4. ÁP VOUCHER, GẮN KHÁCH & THANH TOÁN TỪNG ĐƠN TẠI BÀN
  // =========================================================================
  const sessionBills = Array.isArray(orderDetails?.bills)
    ? orderDetails.bills
    : [];
  const payableBills = sessionBills.filter(isPayableTableBill);
  const unpaidBill = payableBills.length === 1 ? payableBills[0] : null;

  const orderItems = Array.isArray(orderDetails?.items)
    ? orderDetails.items
    : [];

  const validItemsForBill = orderItems.filter((item) => {
    const st = String(item?.status || '').toUpperCase();
    const isBillPaid = isPaidStatus(item?.billPaymentStatus);
    return !isBillPaid && st !== 'CANCELLED' && st !== 'IN_CART';
  });

  const unservedCount =
    typeof orderDetails?.unservedItemsCount === 'number'
      ? orderDetails.unservedItemsCount
      : validItemsForBill.filter(
          (item) => String(item?.status || '').toUpperCase() !== 'SERVED'
        ).length;

  const handleApplyVoucher = async (bill, voucherCode) => {
    if (!hasCashierPrivilege || !bill || !voucherCode) return;

    try {
      setActionLoading(true);
      await staffActivityApi.applyVoucher(bill.orderId, bill.source, voucherCode);
      showToast(`Đã áp dụng mã ${voucherCode} cho hóa đơn #${bill.orderId}.`, 'success');
      if (selectedTable?.id) {
        await fetchTableOrderDetails(selectedTable.id, true);
      }
      fetchAreas(true);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Mã Voucher không hợp lệ!'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAssignCustomerToTable = async (customer = null) => {
    if (!hasCashierPrivilege || !selectedTable?.id) return;
    if (!customer?.id && !customerIdentifier.trim()) {
      showToast('Vui lòng nhập Email hoặc SĐT khách hàng!', 'error');
      return;
    }

    try {
      setActionLoading(true);
      const customerPayload = customer?.id ? { customerId: Number(customer.id) } : buildCustomerPayload(customerIdentifier);
      await staffActivityApi.assignCustomer(selectedTable.id, customerPayload);
      setCustomerIdentifier('');

      showToast(
        `Đã gắn tài khoản khách hàng vào ${selectedTable.tableName}!`,
        'success'
      );
      await fetchTableOrderDetails(selectedTable.id, true);
      await fetchAreas(true);
    } catch (err) {
      showToast(
        extractErrorMessage(err, 'Không tìm thấy tài khoản khách hàng!'),
        'error'
      );
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckout = async (method, chosenBill = unpaidBill) => {
    if (!hasCashierPrivilege || actionLoading || staffPayment.busy || checkoutLock.current) return;
    const tableId = selectedTable?.id;
    if (!tableId || !chosenBill) {
      showToast('Chọn đơn chưa thanh toán cần thu tiền.', 'error');
      return;
    }
    checkoutLock.current = true;
    setActionLoading(true);
    try {
      const res = await cashierApi.getTableOrder(tableId, cashierId);
      const detail = res?.data?.data ?? res?.data ?? res?.result ?? res;
      if (Number(selectedTableRef.current?.id) !== Number(tableId)) return;
      setOrderDetails(detail);
      const fresh = detail?.bills?.find((bill) => isPayableTableBill(bill)
        && bill.source === chosenBill.source && Number(bill.orderId) === Number(chosenBill.orderId));
      const amount = getStaffBillAmount(fresh);
      if (amount == null || amount !== getStaffBillAmount(chosenBill)) {
        throw new Error('Đơn hoặc số tiền vừa thay đổi. Kiểm tra lại đơn đang hiển thị trước khi thu tiền.');
      }
      // Thành viên đã gắn được lấy từ đơn. Ô nhập tìm khách chỉ dùng khi bấm Gắn khách.
      await staffPayment.pay(fresh, method);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Lỗi khi thanh toán đơn hàng!'), 'error');
    } finally {
      checkoutLock.current = false;
      setActionLoading(false);
    }
  };

  const handlePreviewInvoice = async (specificOrderId = null) => {
    const targetOrderId =
      specificOrderId ||
      sessionBills.find((bill) => isPaidStatus(bill.paymentStatus))?.orderId;

    if (!targetOrderId) {
      showToast('Phiên bàn chưa có hóa đơn đã thanh toán.', 'error');
      return;
    }
    try {
      setActionLoading(true);
      const res = await cashierApi.getInvoice(targetOrderId);
      const invoice = res?.data?.data || res?.data || res?.result || res;
      setOfficialInvoice(invoice);
      setShowPrintModal(true);
    } catch (err) {
      showToast(
        extractErrorMessage(err, 'Không thể lấy dữ liệu hóa đơn!'),
        'error'
      );
    } finally {
      setActionLoading(false);
    }
  };

  // =========================================================================
  // 5. THANH TOÁN ĐƠN MANG VỀ
  // =========================================================================
  const handleOpenTakeawayModal = () => {
    setShowTakeawayModal(true);
    void fetchTakeawayOrders(false);
  };

  // =========================================================================
  // 7. TỔNG KẾT DOANH THU TRONG CA
  // =========================================================================
  const fetchShiftDashboardData = async (silent = false) => {
    if (!cashierId) return;
    const request = ++shiftSummaryRequest.current;
    try {
      if (!silent) {
        setShiftLoading(true);
        setRevenueSummary(null);
      }
      const [shift, vouchersRes] = await Promise.all([
        cashierApi.getCurrentShiftInvoices(),
        canViewCashVouchers ? cashierApi.getCashVouchers() : null,
      ]);
      if (request !== shiftSummaryRequest.current) return;

      const invoices = shift.invoices ?? [];

      const vouchersRaw =
        vouchersRes?.data?.data || vouchersRes?.data || vouchersRes || [];
      const vouchers = Array.isArray(vouchersRaw) ? vouchersRaw : [];

      const paidInvoices = invoices.filter((inv) =>
        isPaidStatus(inv.paymentStatus)
      );

      const totalOrderRevenue = paidInvoices.reduce(
        (sum, inv) => sum + Number(inv.finalAmount ?? inv.totalAmount ?? 0),
        0
      );
      const cashRevenue = paidInvoices
        .filter((inv) => inv.paymentMethod === 'CASH')
        .reduce(
          (sum, inv) => sum + Number(inv.finalAmount ?? inv.totalAmount ?? 0),
          0
        );
      const paypalRevenue = paidInvoices
        .filter(
          (inv) => String(inv.paymentMethod || '').toUpperCase() === 'PAYPAL'
        )
        .reduce(
          (sum, inv) => sum + Number(inv.finalAmount ?? inv.totalAmount ?? 0),
          0
        );

      const openedAt = new Date(shift.openedAt);
      const cutoff = shift.asOf ? new Date(shift.asOf) : new Date();
      const shiftVouchers = vouchers.filter((voucher) => {
        const createdAt = new Date(voucher.createdAt);
        return voucher.createdAt && createdAt >= openedAt && createdAt <= cutoff;
      });

      const approvedReceipts = shiftVouchers
        .filter(
          (v) =>
            String(v.voucherType).toUpperCase() === 'RECEIPT' &&
            String(v.status).toUpperCase() === 'APPROVED'
        )
        .reduce((sum, v) => sum + Number(v.amount || 0), 0);

      const approvedPayments = shiftVouchers
        .filter(
          (v) =>
            String(v.voucherType).toUpperCase() === 'PAYMENT' &&
            String(v.status).toUpperCase() === 'APPROVED'
        )
        .reduce((sum, v) => sum + Number(v.amount || 0), 0);

      const netCashFlow =
        cashRevenue + approvedReceipts - approvedPayments;

      setRevenueSummary({
        paidOrdersCount: paidInvoices.length,
        totalOrderRevenue,
        cashRevenue,
        paypalRevenue,
        approvedReceipts: canViewCashVouchers ? approvedReceipts : null,
        approvedPayments: canViewCashVouchers ? approvedPayments : null,
        netCashFlow: canViewCashVouchers ? netCashFlow : null,
      });

    } catch (err) {
      if (request !== shiftSummaryRequest.current) return;
      setRevenueSummary(null);
      if (!silent) showToast(extractErrorMessage(err, 'Không thể tổng hợp số liệu ca!'), 'error');
    } finally {
      if (request === shiftSummaryRequest.current) setShiftLoading(false);
    }
  };

  useLiveRefresh(() => fetchShiftDashboardData(true), { enabled: showShiftModal, intervalMs: 15000 });

  const handleOpenShiftModal = () => {
    setShowShiftModal(true);
    fetchShiftDashboardData();
  };

  // =========================================================================
  // 8. THAO TÁC PHIẾU THU / PHIẾU CHI
  // =========================================================================
  const handleOpenCashVoucherModal = (defaultTab = 'LIST') => {
    if (!canViewCashVouchers && !canCreateCashVouchers) return;
    setCashVoucherTab(canViewCashVouchers ? defaultTab : 'CREATE');
    setShowCashVoucherModal(true);
    if (canViewCashVouchers) fetchCashVouchers(voucherStatusFilter, voucherTypeFilter, false);
  };

  const handleCreateCashVoucher = async (e) => {
    e.preventDefault();
    if (!canCreateCashVouchers || actionLoading) return;
    if (!payoutAmount || Number(payoutAmount) <= 0) {
      showToast('Vui lòng nhập số tiền hợp lệ!', 'error');
      return;
    }
    if (!payoutReason.trim()) {
      showToast('Vui lòng nhập lý do / nội dung phiếu!', 'error');
      return;
    }
    if (voucherFormType === 'PAYMENT' && !payoutFile) {
      showToast('Phiếu chi bắt buộc phải đính kèm ảnh chứng từ!', 'error');
      return;
    }

    try {
      setActionLoading(true);
      const formData = new FormData();
      formData.append('voucherType', voucherFormType);
      formData.append('title', payoutReason.trim());
      formData.append('amount', payoutAmount);
      if (voucherNote.trim()) {
        formData.append('note', voucherNote.trim());
      }
      if (payoutFile) {
        formData.append('receiptImage', payoutFile);
      }

      await cashierApi.createCashVoucher(formData);
      const label = voucherFormType === 'RECEIPT' ? 'Phiếu thu' : 'Phiếu chi';
      showToast(
        `Đã lập ${label}. Đang chờ Admin, Chủ quán hoặc Quản lý duyệt.`,
        'success'
      );

      setPayoutAmount('');
      setPayoutReason('');
      setVoucherNote('');
      setPayoutFile(null);
      if (canViewCashVouchers) {
        setCashVoucherTab('LIST');
        fetchCashVouchers(voucherStatusFilter, voucherTypeFilter, false);
      } else {
        setShowCashVoucherModal(false);
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Lỗi khi lập phiếu thu/chi!'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  // =========================================================================
  // 9. QUẢN LÝ ĐẶT BÀN (STAFF BOOKING API - /api/v1/staff/bookings)
  // =========================================================================
  const handleOpenBookingModal = () => {
    setShowBookingModal(true);
    fetchBookings(false, cashierId);
  };

  const handleBookingAction = async (bookingId, actionType) => {
    if (!cashierId || !bookingId) return;
    if (currentUserRole === 'CASHIER' && !cashierClockedIn) {
      showToast('Thu ngân cần chấm công vào ca trước khi xử lý lịch đặt bàn.', 'error');
      return;
    }

    const targetBooking = bookings.find(
      (item) => Number(item.bookingId ?? item.id) === Number(bookingId)
    );
    const overrideTableId = bookingTableOverrides[bookingId]
      ? Number(bookingTableOverrides[bookingId])
      : null;

    if (
      actionType === 'check-in' &&
      !targetBooking?.tableId &&
      !overrideTableId
    ) {
      showToast('Vui lòng chọn bàn trống cho khách check-in!', 'error');
      return;
    }

    let rejectReason = '';
    if (['approve','check-in'].includes(actionType) && targetBooking?.paymentMethod==='PAYPAL' && targetBooking?.paymentStatus!=='PAID') {showToast('Booking PayPal chưa được máy chủ xác nhận thanh toán.','error');return;}
    if (actionType === 'reject') {
      const inputReason = await ask({ title: 'Từ chối đặt bàn', field: 'Lý do từ chối (không bắt buộc)', multiline: true, maxLength: 250, confirmLabel: 'Từ chối', danger: true });
      if (inputReason === null) return;
      rejectReason = inputReason.trim();
    }

    try {
      setActionLoading(true);
      if (actionType === 'approve') {
        await staffBookingApi.approveBooking(bookingId, cashierId);
        showToast(`Đã duyệt yêu cầu đặt bàn #${bookingId}!`, 'success');
      } else if (actionType === 'reject') {
        await staffBookingApi.rejectBooking(bookingId, rejectReason, cashierId);
        showToast(`Đã từ chối yêu cầu đặt bàn #${bookingId}!`, 'info');
      } else if (actionType === 'approve-cancel') {
        if (!(await ask({ title: `Xác nhận hủy lịch đặt bàn #${bookingId}?` }))) return;
        await staffBookingApi.approveCancellation(bookingId, cashierId);
        showToast(`Đã hủy lịch đặt bàn #${bookingId}.`, 'success');
      } else if (actionType === 'check-in-group') {
        if (!(await ask({ title: 'Check-in cả nhóm', message: 'Xác nhận nhận tất cả bàn còn lại của nhóm?' }))) return;
        await waiterApi.checkInGroup(bookingId);
        showToast('Đã check-in các bàn còn lại của nhóm.', 'success');
      } else if (actionType === 'check-in') {
        await staffBookingApi.checkInBooking(
          bookingId,
          cashierId,
          overrideTableId
        );
        setBookingTableOverrides((prev) => {
          const next = { ...prev };
          delete next[bookingId];
          return next;
        });
        showToast('Khách đã nhận bàn thành công!', 'success');
      }
      await fetchBookings(false, cashierId);
      fetchAreas(true);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Lỗi xử lý đặt bàn!'), 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const renderItemStatusBadge = (status) => {
    const st = String(status || '').toUpperCase();
    switch (st) {
      case 'SERVED':
        return (
          <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-300 inline-flex items-center gap-1">
            <CheckCircle2 size={11} />
            <span>Đã bưng</span>
          </span>
        );
      case 'COMPLETED':
        return (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 border border-blue-300 inline-flex items-center gap-1">
            <Coffee size={11} />
            <span>Pha xong - Chờ bưng</span>
          </span>
        );
      case 'PREPARING':
        return (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 border border-amber-200 inline-flex items-center gap-1">
            <Clock size={11} className="animate-spin" />
            <span>Đang pha chế</span>
          </span>
        );
      case 'AWAITING_CONFIRMATION':
      case 'PENDING':
        return (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 inline-flex items-center gap-1">
            <Clock size={11} />
            <span>{st === 'AWAITING_CONFIRMATION' ? 'Chờ phục vụ xác nhận' : 'Chờ pha chế'}</span>
          </span>
        );
      case 'IN_CART':
        return (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 border border-purple-200 inline-flex items-center gap-1">
            <ShoppingCart size={11} />
            <span>Giỏ nháp</span>
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 border border-rose-200 inline-flex items-center gap-1 line-through">
            <Ban size={11} />
            <span>Đã hủy</span>
          </span>
        );
      default:
        return (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
            <span>{status || 'Mới gọi'}</span>
          </span>
        );
    }
  };

  const renderToppingsLine = (toppings) => {
    if (!Array.isArray(toppings) || toppings.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1 mt-1">
        {toppings.map((tp, tIdx) => (
          <span
            key={`tp-${tp.toppingId || tIdx}`}
            className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200"
          >
            <PlusCircle size={9} />
            <span>
              {tp.toppingName}
              {tp.quantity > 1 ? ` x${tp.quantity}` : ''}
            </span>
          </span>
        ))}
      </div>
    );
  };

  const safeAreas = Array.isArray(areasData) ? areasData : [];
  const allTables = safeAreas.flatMap((area) =>
    Array.isArray(area?.tables) ? area.tables : []
  );
  const emptyTables = allTables.filter((t) => t.status === 'EMPTY');

  const areaFilteredTables =
    activeArea === 'ALL'
      ? allTables
      : safeAreas.find((a) => a?.name === activeArea)?.tables || [];

  const displayedTables = areaFilteredTables.filter((t) => {
    if (tableStatusFilter === 'ALL') return true;
    if (tableStatusFilter === 'BILLING') {
      return t.status === 'PAYMENT_REQUESTED' || t.status === 'BILLING';
    }
    if (tableStatusFilter === 'OCCUPIED') {
      return ['IN_USE', 'OCCUPIED', 'SERVED'].includes(t.status);
    }
    return t.status === tableStatusFilter;
  });

  const billingCount = areaFilteredTables.filter(
    (t) => t.status === 'PAYMENT_REQUESTED' || t.status === 'BILLING'
  ).length;
  const occupiedCount = areaFilteredTables.filter((t) =>
    ['IN_USE', 'OCCUPIED', 'SERVED'].includes(t.status)
  ).length;
  const reservedCount = areaFilteredTables.filter(
    (t) => t.status === 'RESERVED'
  ).length;
  const emptyCount = areaFilteredTables.filter(
    (t) => t.status === 'EMPTY'
  ).length;

  const hasUnpaidBills =
    (orderDetails?.unpaidBillsCount ?? selectedTable?.unpaidBillsCount ?? 0) >
      0 || validItemsForBill.length > 0;

  const isOrderPaid =
    !hasUnpaidBills &&
    ((orderDetails?.totalBillsCount ?? selectedTable?.totalBillsCount ?? 0) >
      0 ||
      isPaidStatus(
        orderDetails?.paymentStatus || selectedTable?.paymentStatus
      ));

  const sessionTotalAmount = Number(
    orderDetails?.sessionTotalAmount ?? selectedTable?.sessionTotalAmount ?? 0
  );
  const paidAmount = Number(
    orderDetails?.paidAmount ?? selectedTable?.paidAmount ?? 0
  );
  const unpaidAmount = Number(
    orderDetails?.unpaidAmount ??
      selectedTable?.unpaidAmount ??
      orderDetails?.finalAmount ??
      0
  );

  const activeBookingInfo =
    orderDetails?.bookingInfo || selectedTable?.bookingInfo || null;

  const unreadCount = notifications.length;
  const pendingBookingsCount = bookings.filter(
    (b) => String(b.status || '').toUpperCase() === 'PENDING'
  ).length;

  const filteredBookings = bookings.filter((b) => {
    const bid = b.bookingId ?? b.id;
    if (!bid || (bookingDateFilter && getBookingDay(b.bookingTime ?? null) !== bookingDateFilter)) return false;
    if (bookingFilter === 'ALL') return true;
    return String(b.status).toUpperCase() === bookingFilter;
  });

  const staffPayment = useStaffPayment({
    showToast,
    onPaid: (invoice) => {
      setOfficialInvoice(invoice);
      setShowPrintModal(true);
      showToast(`Đã thanh toán hóa đơn #${invoice.orderId}.`, 'success');
    },
    onRefresh: () => {
      fetchAreas(true);
      fetchTakeawayOrders(true);
      if (selectedTableRef.current?.id) fetchTableOrderDetails(selectedTableRef.current.id, true);
    },
  });

  return { payableBills, cashierId, currentUserRole, cashierClockedIn, cashierShiftLoading, activeArea, setActiveArea, tableStatusFilter, setTableStatusFilter, selectedTable, selectedTableRef, orderDetails, officialInvoice, loading, orderLoading, actionLoading, createOrderMode, setCreateOrderMode, customerIdentifier, setCustomerIdentifier, showPrintModal, setShowPrintModal, showTakeawayModal, setShowTakeawayModal, takeawayOrders, takeawayLoading, takeawayError, showHistoryModal, setShowHistoryModal, showShiftModal, setShowShiftModal, revenueSummary, shiftLoading, showCashVoucherModal, setShowCashVoucherModal, cashVoucherTab, setCashVoucherTab, voucherFormType, setVoucherFormType, payoutAmount, setPayoutAmount, payoutReason, setPayoutReason, voucherNote, setVoucherNote, payoutFile, setPayoutFile, cashVouchersList, cashVouchersLoading, cashVouchersError, voucherStatusFilter, setVoucherStatusFilter, voucherTypeFilter, setVoucherTypeFilter, showBookingModal, setShowBookingModal, bookings, bookingLoading, bookingError, bookingFilter, setBookingFilter, bookingDateFilter, setBookingDateFilter, bookingTableOverrides, setBookingTableOverrides, notifications, showNotificationMenu, setShowNotificationMenu, notifMenuRef, toast, showToast, hasCashierPrivilege, canViewCashVouchers, canCreateCashVouchers, fetchTakeawayOrders, fetchBookings, fetchCashVouchers, fetchAreas, fetchTableOrderDetails, handleSelectTable, handleConfirmNotification, handleClearAllNotifications, sessionBills, unpaidBill, orderItems, validItemsForBill, unservedCount, handleApplyVoucher, handleAssignCustomerToTable, handleCheckout, handlePreviewInvoice, handleOpenTakeawayModal, handleOpenShiftModal, handleOpenCashVoucherModal, handleCreateCashVoucher, handleOpenBookingModal, handleBookingAction, renderItemStatusBadge, renderToppingsLine, safeAreas, allTables, emptyTables, areaFilteredTables, displayedTables, billingCount, occupiedCount, reservedCount, emptyCount, hasUnpaidBills, isOrderPaid, sessionTotalAmount, paidAmount, unpaidAmount, activeBookingInfo, unreadCount, pendingBookingsCount, filteredBookings, staffPayment };
}
