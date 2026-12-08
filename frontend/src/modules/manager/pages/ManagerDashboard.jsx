import ActionNotice from '../../../components/ActionNotice';
import { vnd as sharedVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import CashVoucherReceipt, { CashVoucherRows } from '../../../components/CashVoucherReceipt';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { adminDashboardApi } from '../../../api/admin/adminDashboardApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { adminCashVoucherApi } from '../../../api/admin/adminCashVoucherApi';
import {
  TrendingUp, DollarSign, ShoppingBag, Trophy, Calendar,
  Eye, X, Loader2, ChevronLeft, ChevronRight,
  Wallet, Plus, Edit3, Check, ShieldAlert
} from 'lucide-react';
import { DashboardRevenueCharts } from '../../../components/DashboardRevenueCharts';
import { Link, useOutletContext } from 'react-router-dom';
import ManagerSalesDashboard from './ManagerSalesDashboard';
import ManagerCashVouchers from './ManagerCashVouchers';

const DENY_MESSAGE = 'Bạn không được phân quyền để làm việc này!';

const extractPermList = (source) => {
  if (!Array.isArray(source)) return [];
  return source
    .map((p) => (typeof p === 'string' ? p : p?.permissionCode || p?.code || p?.authority || p?.name || ''))
    .filter(Boolean)
    .map((p) => String(p).toUpperCase().replace(/^ROLE_/, '').trim());
};

const getFallbackAuthInfo = () => {
  try {
    const rawUser =
      localStorage.getItem('user_info') ||
      localStorage.getItem('user') ||
      localStorage.getItem('currentUser') ||
      localStorage.getItem('userInfo') ||
      localStorage.getItem('authUser');
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};

    let role =
      parsedUser?.roleName ||
      parsedUser?.role?.roleName ||
      parsedUser?.role ||
      localStorage.getItem('role') ||
      '';

    let tokenRoles = [];
    let tokenAuthorities = [];
    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('accessToken');

    if (token && token.split('.').length === 3) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (!role) {
        role =
          payload?.roleName ||
          payload?.role ||
          (Array.isArray(payload?.roles) ? payload.roles[0] : '') ||
          (Array.isArray(payload?.authorities)
            ? payload.authorities.find((a) => String(a).startsWith('ROLE_')) || ''
            : '');
      }
      if (Array.isArray(payload?.roles)) {
        tokenRoles = payload.roles.map((r) => String(r).toUpperCase().replace(/^ROLE_/, '').trim());
      }
      if (Array.isArray(payload?.authorities)) {
        tokenAuthorities = payload.authorities.map((a) => String(a).toUpperCase().trim());
        tokenAuthorities
          .filter((a) => a.startsWith('ROLE_'))
          .forEach((a) => tokenRoles.push(a.replace(/^ROLE_/, '').trim()));
      }
    }

    const normalizedRole = String(role).toUpperCase().replace(/^ROLE_/, '').trim();
    if (normalizedRole) tokenRoles.unshift(normalizedRole);

    const permissions = Array.from(
      new Set([
        ...extractPermList(parsedUser?.permissions),
        ...extractPermList(parsedUser?.permissionCodes),
        ...extractPermList(parsedUser?.role?.permissions),
        ...extractPermList(parsedUser?.authorities),
        ...tokenAuthorities
          .filter((a) => !a.startsWith('ROLE_'))
          .map((a) => String(a).toUpperCase().trim()),
      ])
    );

    return {
      user: parsedUser,
      roles: Array.from(new Set(tokenRoles)),
      permissions,
    };
  } catch {
    return { user: {}, roles: [], permissions: [] };
  }
};

// Utils functions
const toLocalDateStr = (d = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const parseLocalDate = (dateStr) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const formatDateVN = (dateStr) => {
  if (!dateStr) return '---';
  const [year, month, day] = dateStr.split('-');
  return `${day}/${month}/${year}`;
};

// Chuẩn hóa response từ API
const extractApiData = (res, isObject = false) => {
  if (isObject) {
    return res?.data?.data || res?.data || res || {};
  }
  return Array.isArray(res)
    ? res
    : Array.isArray(res?.data)
    ? res.data
    : Array.isArray(res?.data?.data)
    ? res.data.data
    : [];
};

export default function ManagerDashboard() {
  const workspace = useOutletContext();
  if (workspace?.isManager) return <ManagerSalesDashboard />;
  return <OwnerDashboard />;
}

function OwnerDashboard() {
  const outletContext = useOutletContext() || {};
  const { user, hasPermission: contextHasPermission } = outletContext;
  const fallbackAuth = useMemo(() => getFallbackAuthInfo(), []);

  const currentUserObj = user || fallbackAuth.user || {};

  const isFullAccessRole = useMemo(() => {
    const roleCandidates = [
      outletContext.rawRole,
      typeof currentUserObj?.role === 'string'
        ? currentUserObj.role
        : currentUserObj?.role?.roleName || currentUserObj?.roleName,
      ...(Array.isArray(currentUserObj?.roles)
        ? currentUserObj.roles.map((r) => (typeof r === 'string' ? r : r?.roleName || r?.name))
        : []),
      ...(Array.isArray(currentUserObj?.authorities)
        ? currentUserObj.authorities.map((a) => (typeof a === 'string' ? a : a?.authority))
        : []),
      ...(fallbackAuth.roles || []),
    ]
      .filter(Boolean)
      .map((r) => String(r).toUpperCase().replace(/^ROLE_/, '').trim());

    return (
      Boolean(outletContext.isAdmin) ||
      roleCandidates.some((r) => ['ADMIN', 'SUPER_ADMIN'].includes(r))
    );
  }, [
    outletContext.rawRole,
    outletContext.isAdmin,
    outletContext.isOwner,
    outletContext.isManager,
    currentUserObj,
    fallbackAuth.roles,
  ]);

  const allGrantedPermissions = useMemo(() => {
    if (Array.isArray(outletContext.permissions)) return new Set(extractPermList(outletContext.permissions));
    return new Set([
      ...extractPermList(outletContext.userPermissions),
      ...extractPermList(currentUserObj?.permissions),
      ...extractPermList(currentUserObj?.permissionCodes),
      ...extractPermList(currentUserObj?.role?.permissions),
      ...extractPermList(currentUserObj?.authorities),
      ...(fallbackAuth.permissions || []),
    ]);
  }, [outletContext.permissions, outletContext.userPermissions, currentUserObj, fallbackAuth.permissions]);

  const hasPermission = useCallback(
    (required) => {
      if (isFullAccessRole) return true;
      const targets = (Array.isArray(required) ? required : [required]).map((t) =>
        String(t).toUpperCase().trim()
      );

      if (typeof contextHasPermission === 'function') {
        return targets.some((code) => contextHasPermission(code));
      }

      return targets.some((code) => allGrantedPermissions.has(code));
    },
    [isFullAccessRole, contextHasPermission, allGrantedPermissions]
  );

  // Quyền từng phân hệ trên Dashboard
  const canViewRevenue = hasPermission(['REVENUE_VIEW']);
  const canViewInvoices = hasPermission('INVOICE_VIEW');
  const canViewVoucher = !outletContext.isManager && hasPermission('CASH_VOUCHER_VIEW');
  const canCreateVoucher = hasPermission(['CASH_VOUCHER_CREATE']);
  const canUpdateVoucher = hasPermission(['CASH_VOUCHER_UPDATE']);
  const canApproveVoucher = hasPermission(['CASH_VOUCHER_APPROVE']);
  const canDeleteVoucher = hasPermission(['CASH_VOUCHER_DELETE']);

  const getWeekDates = (baseDate) => {
    const current = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
    const day = current.getDay();
    const diffToMonday = current.getDate() - (day === 0 ? 6 : day - 1);

    const monday = new Date(current);
    monday.setDate(diffToMonday);

    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);

    return {
      startDate: toLocalDateStr(monday),
      endDate: toLocalDateStr(sunday)
    };
  };

  const todayStr = toLocalDateStr(new Date());

  const [selectedPickerDate, setSelectedPickerDate] = useState(todayStr);
  const [dateRange, setDateRange] = useState(() => getWeekDates(new Date()));

  // Dashboard Data
  const [summary, setSummary] = useState(null);
  const [todaySummary, setTodaySummary] = useState(null);
  const [topProducts, setTopProducts] = useState([]);
  const [chartData, setChartData] = useState([]);

  // Cash Voucher Data
  const [vouchers, setVouchers] = useState([]);
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [processingVoucherId, setProcessingVoucherId] = useState(null);

  // Loadings
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [loadingChart, setLoadingChart] = useState(false);

  // Interactions & Modals
  const [selectedDate, setSelectedDate] = useState(null);

  // Voucher Modals
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [editingVoucherId, setEditingVoucherId] = useState(null);
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [voucherForm, setVoucherForm] = useState({
    voucherType: 'RECEIPT',
    title: '',
    amount: '',
    note: ''
  });

  // UI Utils (Alerts & Custom Prompts/Confirms)
  const [alert, setAlert] = useState({ isOpen: false, type: 'success', message: '' });
  const [confirmModal, setConfirmModal] = useState({
    isOpen: false,
    message: '',
    onConfirm: null
  });
  const [promptModal, setPromptModal] = useState({
    isOpen: false,
    message: '',
    defaultValue: '',
    onConfirm: null
  });

  // Refs chống Race Condition
  const fetchDashboardIdRef = useRef(0);
  const [dashboardError, setDashboardError] = useState('');
  const fetchVouchersIdRef = useRef(0);

  const showAlert = (type, message) => {
    setAlert({ isOpen: true, type, message });
  };

  // Lớp bảo vệ hành động: chặn và báo lỗi nếu cố tình thao tác khi không có quyền
  const guardPermission = (permCode) => {
    if (!hasPermission(permCode)) {
      showAlert('error', DENY_MESSAGE);
      return false;
    }
    return true;
  };

  const handleApiError = (error, fallbackMsg) => {
    if (error?.response?.status === 403) {
      showAlert('error', DENY_MESSAGE);
      return;
    }
    showAlert(
      'error',
      error?.response?.data?.error || error?.response?.data?.message || fallbackMsg
    );
  };

  const handleDatePickerChange = (e) => {
    const newDateStr = e.target.value;
    if (!newDateStr) return;
    setSelectedPickerDate(newDateStr);
    setDateRange(getWeekDates(parseLocalDate(newDateStr)));
    setSelectedDate(null);
  };

  const handlePrevWeek = () => {
    const d = parseLocalDate(selectedPickerDate);
    d.setDate(d.getDate() - 7);
    const newStr = toLocalDateStr(d);
    setSelectedPickerDate(newStr);
    setDateRange(getWeekDates(d));
    setSelectedDate(null);
  };

  const handleNextWeek = () => {
    const d = parseLocalDate(selectedPickerDate);
    d.setDate(d.getDate() + 7);
    const newStr = toLocalDateStr(d);
    setSelectedPickerDate(newStr);
    setDateRange(getWeekDates(d));
    setSelectedDate(null);
  };

  const handleCurrentWeek = () => {
    const today = new Date();
    const todayString = toLocalDateStr(today);
    setSelectedPickerDate(todayString);
    setDateRange(getWeekDates(today));
    setSelectedDate(null);
  };

  const loadDashboardData = async () => {
    if (!canViewRevenue) {
      setDashboardError('');
      setSummary(null);
      setTodaySummary(null);
      setTopProducts([]);
      setChartData([]);
      return;
    }

    const fetchId = ++fetchDashboardIdRef.current;

    setDashboardError('');
    setLoadingSummary(true);
    setLoadingChart(true);

    try {
      const [resSummary, resToday, resTop, resChart] = await Promise.allSettled([
        adminDashboardApi.getSummary(dateRange.startDate, dateRange.endDate),
        adminDashboardApi.getSummary(todayStr, todayStr),
        adminDashboardApi.getTopProducts(dateRange.startDate, dateRange.endDate),
        adminDashboardApi.getRevenueChart(dateRange.startDate, dateRange.endDate)
      ]);

      if (fetchId !== fetchDashboardIdRef.current) return;

      const failedRequest = [resSummary, resToday, resTop, resChart]
        .find((result) => result.status === 'rejected');
      if (failedRequest) {
        setDashboardError(getApiErrorMessage(failedRequest.reason, 'Không thể tải đầy đủ doanh thu và biểu đồ.'));
      }
      if (resSummary.status === 'fulfilled') setSummary(extractApiData(resSummary.value, true));
      if (resToday.status === 'fulfilled') setTodaySummary(extractApiData(resToday.value, true));

      if (resTop.status === 'fulfilled') {
        const topData = extractApiData(resTop.value);
        setTopProducts(topData.filter((item) => Number(item.totalQuantity) > 0).slice(0, 3));
      }

      setChartData(resChart.status === 'fulfilled' ? extractApiData(resChart.value) : []);
    } catch (err) {
      if (fetchId === fetchDashboardIdRef.current) {
        setDashboardError(getApiErrorMessage(err, 'Không thể tải tổng quan hoạt động.'));
      }
    } finally {
      if (fetchId === fetchDashboardIdRef.current) {
        setLoadingSummary(false);
        setLoadingChart(false);
      }
    }
  };

  useEffect(() => {
    loadDashboardData();
  }, [dateRange, canViewRevenue]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedDayChart = chartData.find(({ date }) => date === selectedDate);
  const visibleTopProducts = selectedDayChart
    ? [...(selectedDayChart.drinksSold ?? [])].filter((item) => Number(item.totalQuantity) > 0)
        .sort((first, second) => Number(second.totalQuantity) - Number(first.totalQuantity)).slice(0, 3)
    : topProducts;
  const showVouchers = canViewVoucher;
  const activeStartDate = selectedDayChart ? selectedDayChart.date : dateRange.startDate;
  const activeEndDate = selectedDayChart ? selectedDayChart.date : dateRange.endDate;

  const fetchVouchers = async () => {
    const fetchId = ++fetchVouchersIdRef.current;
    setVouchers([]);
    if (!showVouchers) {
      setLoadingVouchers(false);
      return;
    }
    setLoadingVouchers(true);
    try {
      const resList = await adminCashVoucherApi.getAll({
        startDate: activeStartDate,
        endDate: activeEndDate
      });
      if (fetchId !== fetchVouchersIdRef.current) return;
      setVouchers(extractApiData(resList));
    } catch (error) {
      console.error('Lỗi lấy dữ liệu thu chi:', error);
      if (fetchId === fetchVouchersIdRef.current) setVouchers([]);
    } finally {
      if (fetchId === fetchVouchersIdRef.current) setLoadingVouchers(false);
    }
  };

  useEffect(() => {
    fetchVouchers();
  }, [activeStartDate, activeEndDate, showVouchers]); // eslint-disable-line react-hooks/exhaustive-deps

  const openCreateVoucherModal = () => {
    if (!guardPermission(['CASH_VOUCHER_CREATE'])) return;
    setEditingVoucherId(null);
    setVoucherForm({ voucherType: 'RECEIPT', title: '', amount: '', note: '' });
    setIsVoucherModalOpen(true);
  };

  const openEditVoucherModal = (v) => {
    if (!guardPermission(['CASH_VOUCHER_UPDATE'])) return;
    setEditingVoucherId(v.id);
    setVoucherForm({
      voucherType: v.voucherType || 'RECEIPT',
      title: v.title || '',
      amount: v.amount || '',
      note: v.note || ''
    });
    setSelectedVoucher(null);
    setIsVoucherModalOpen(true);
  };

  const handleSaveVoucher = async (e) => {
    e.preventDefault();
    const requiredPerm = editingVoucherId
      ? ['CASH_VOUCHER_UPDATE']
      : ['CASH_VOUCHER_CREATE'];
    if (!guardPermission(requiredPerm)) return;

    try {
      const dataToSubmit = {
        ...voucherForm,
        amount: Number(voucherForm.amount),
      };
      if (editingVoucherId) {
        await adminCashVoucherApi.update(editingVoucherId, dataToSubmit);
        showAlert('success', `Cập nhật phiếu #${editingVoucherId} thành công!`);
      } else {
        const response = await adminCashVoucherApi.create(dataToSubmit);
        showAlert(
          'success',
          (response?.data ?? response)?.status === 'PENDING' ? 'Đã lập phiếu và gửi chờ duyệt.' : 'Đã lập và duyệt phiếu.'
        );
      }
      setIsVoucherModalOpen(false);
      setEditingVoucherId(null);
      setVoucherForm({ voucherType: 'RECEIPT', title: '', amount: '', note: '' });
      fetchVouchers();
      loadDashboardData();
    } catch (error) {
      handleApiError(error, 'Có lỗi xảy ra khi lưu phiếu!');
    }
  };

  const handleApproveVoucher = async (id) => {
    if (!guardPermission(['CASH_VOUCHER_APPROVE'])) return;
    setProcessingVoucherId(id);
    try {
      await adminCashVoucherApi.approve(id);
      showAlert('success', `Đã duyệt phiếu #${id}!`);
      setSelectedVoucher(null);
      fetchVouchers();
      loadDashboardData();
    } catch (error) {
      handleApiError(error, 'Lỗi khi duyệt phiếu!');
    } finally {
      setProcessingVoucherId(null);
    }
  };

  const handleRejectVoucher = (id) => {
    if (!guardPermission(['CASH_VOUCHER_APPROVE'])) return;
    setPromptModal({
      isOpen: true,
      message: 'Nhập lý do từ chối phiếu này:',
      defaultValue: 'Chứng từ chưa rõ ràng',
      onConfirm: async (reason) => {
        if (!reason) return;
        if (!guardPermission(['CASH_VOUCHER_APPROVE'])) return;
        setProcessingVoucherId(id);
        try {
          await adminCashVoucherApi.reject(id, reason);
          showAlert('success', `Đã từ chối phiếu #${id}!`);
          setSelectedVoucher(null);
          fetchVouchers();
          loadDashboardData();
        } catch (error) {
          handleApiError(error, 'Lỗi khi từ chối phiếu!');
        } finally {
          setProcessingVoucherId(null);
        }
      }
    });
  };

  const handleDeleteVoucher = (id) => {
    if (!guardPermission(['CASH_VOUCHER_DELETE'])) return;
    setConfirmModal({
      isOpen: true,
      message: 'Bạn có chắc chắn muốn xóa phiếu này không? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        if (!guardPermission(['CASH_VOUCHER_DELETE'])) return;
        setProcessingVoucherId(id);
        try {
          await adminCashVoucherApi.delete(id);
          showAlert('success', 'Đã xóa phiếu thành công!');
          setSelectedVoucher(null);
          fetchVouchers();
          loadDashboardData();
        } catch (error) {
          handleApiError(error, 'Lỗi khi xóa phiếu!');
        } finally {
          setProcessingVoucherId(null);
        }
      }
    });
  };

  const formatVND = (num) =>
    sharedVnd.format(num || 0);

  const totalItemsSoldInSelectedDay =
    selectedDayChart?.drinksSold?.reduce((acc, curr) => acc + (Number(curr.totalQuantity) || 0), 0) || 0;
  const targetReportDate = selectedDayChart?.date || todayStr;

  // Nếu không có cả quyền xem Doanh thu lẫn quyền xem Thu/Chi
  if (!canViewRevenue && !canViewInvoices && !canViewVoucher && !canCreateVoucher) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-xl">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={28} />
        </div>
        <h3 className="text-base font-bold text-slate-100 mb-2">{DENY_MESSAGE}</h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Tài khoản của bạn hiện chưa được cấp quyền xem báo cáo doanh thu hoặc sổ quỹ thu chi.
          Vui lòng chọn chức năng khác trên thanh điều hướng hoặc liên hệ Admin để được cấp quyền.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex min-w-0 max-w-7xl flex-col gap-4 pb-6 font-sans text-slate-100 sm:gap-6">
      {/* HEADER BỘ LỌC */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5 lg:flex-row lg:items-center">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-100 sm:text-xl">
            <TrendingUp size={22} className="shrink-0 text-amber-400" /> Hoạt động theo tuần
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tuần chọn: <b className="text-amber-400">{formatDateVN(dateRange.startDate)}</b> (Thứ 2)
            đến <b className="text-amber-400">{formatDateVN(dateRange.endDate)}</b> (Chủ Nhật)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {!canViewRevenue && canViewInvoices && <Link
            className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-semibold"
            to={`/manager/revenue-report?mode=custom&startDate=${dateRange.startDate}&endDate=${dateRange.endDate}`}>Hóa đơn</Link>}
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
            <Calendar size={16} className="text-amber-500" />
            <span className="text-xs text-slate-400">Mốc ngày:</span>
            <input
              type="date"
              value={selectedPickerDate}
              onChange={handleDatePickerChange}
              aria-label="Chọn ngày xem tổng quan theo tuần"
              className="min-w-0 cursor-pointer bg-transparent text-sm font-bold text-amber-400 [color-scheme:dark]"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={handlePrevWeek}
              className="grid size-10 cursor-pointer place-items-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white"
              title="Tuần trước"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={handleCurrentWeek}
              className="min-h-10 cursor-pointer rounded-lg bg-amber-500/10 px-3 text-xs font-bold text-amber-400 transition hover:bg-amber-500 hover:text-slate-950"
            >
              Tuần Này
            </button>
            <button
              type="button"
              onClick={handleNextWeek}
              className="grid size-10 cursor-pointer place-items-center rounded-lg text-slate-300 transition hover:bg-slate-800 hover:text-white"
              title="Tuần sau"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </div>

      {/* PHẦN 1: DOANH THU & BIỂU ĐỒ (CHỈ HIỂN THỊ KHI CÓ QUYỀN REVENUE_VIEW) */}
      {dashboardError && canViewRevenue && <ActionNotice type="error" message={dashboardError} transient={false}>
        <button type="button" className="underline" onClick={loadDashboardData}>Thử lại</button>
      </ActionNotice>}
      {canViewRevenue && (
        <>
          {/* 3 Ô TỔNG QUAN */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-amber-500/50 transition">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Doanh Thu Tuần Chọn
                  </p>
                  <h3 className="text-2xl font-black text-amber-400 mt-1">
                    {loadingSummary ? (
                      <Loader2 className="animate-spin" size={20} />
                    ) : (
                      formatVND(summary?.periodRevenue)
                    )}
                  </h3>
                </div>
                <div className="p-3 bg-amber-500/10 text-amber-500 rounded-xl border border-amber-500/20">
                  <DollarSign size={24} />
                </div>
              </div>
              <div className="text-[11px] text-slate-500 flex justify-between pt-2 border-t border-slate-800/80">
                <span>
                  Tổng đơn tuần: <b className="text-slate-300">{summary?.totalOrders || 0}</b>
                </span>
                <span>
                  Mặt: <b className="text-slate-300">{summary?.cashOrders || 0}</b> | PayPal:{' '}
                  <b className="text-slate-300">{summary?.paypalOrders || 0}</b>
                </span>
              </div>
            </div>

            {/* Ô DOANH THU HÔM NAY / NGÀY ĐƯỢC CHỌN */}
            <Link
              to={outletContext.isManager
                ? `/manager/top-products-report?date=${targetReportDate}`
                : `/manager/revenue-report?date=${targetReportDate}`}
              className="block cursor-pointer"
            >
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-emerald-500/50 transition h-full">
                <div className="flex justify-between items-start mb-3">
                  <div>
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider group-hover:text-emerald-400 transition">
                      {selectedDayChart
                        ? `Doanh Thu Ngày ${formatDateVN(selectedDayChart.date)}`
                        : 'Doanh Thu Hôm Nay'}
                    </p>
                    <h3 className="text-2xl font-black text-emerald-400 mt-1">
                      {selectedDayChart
                        ? formatVND(selectedDayChart.totalRevenue)
                        : formatVND(todaySummary?.periodRevenue)}
                    </h3>
                  </div>
                  <div className="p-3 bg-emerald-500/10 text-emerald-400 rounded-xl border border-emerald-500/20 group-hover:bg-emerald-500/20 transition">
                    <ShoppingBag size={24} />
                  </div>
                </div>
                <div className="text-[11px] text-slate-500 flex justify-between pt-2 border-t border-slate-800/80">
                  <span>
                    {selectedDayChart ? 'Tổng món đã bán: ' : 'Đơn hôm nay: '}
                    <b className="text-slate-300">
                      {selectedDayChart
                        ? `${totalItemsSoldInSelectedDay} món`
                        : `${todaySummary?.totalOrders || 0} đơn`}
                    </b>
                  </span>
                  <span className="text-emerald-400 font-bold">Xem chi tiết &rarr;</span>
                </div>
              </div>
            </Link>

            {/* TOP BÁN CHẠY */}
            <Link to={`/manager/top-products-report?date=${targetReportDate}`} className="block cursor-pointer">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-purple-500/50 transition flex flex-col justify-between h-full">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <p className="text-xs font-bold text-slate-400 uppercase tracking-wider group-hover:text-purple-400 transition">
                      {selectedDayChart ? `Món bán chạy ngày ${formatDateVN(selectedDayChart.date)}` : 'Món bán chạy trong tuần'}
                    </p>
                    <Trophy size={18} className="text-amber-400" />
                  </div>
                  <div className="space-y-1.5 mb-3">
                    {visibleTopProducts.length === 0 ? (
                      <p className="text-xs text-slate-500 italic">Chưa có món bán trong khoảng này</p>
                    ) : (
                      visibleTopProducts.map((p, idx) => (
                        <div key={idx} className="flex justify-between items-center text-xs">
                          <span className="text-slate-300 font-medium truncate max-w-[180px]">
                            <b className="text-amber-500 mr-1.5">#{idx + 1}</b>
                            {p.productName}
                          </span>
                          <span className="bg-slate-800 px-2 py-0.5 rounded text-[10px] font-bold text-slate-400">
                            {p.totalQuantity} món
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                <div className="text-[11px] text-purple-400 font-bold text-right pt-2 border-t border-slate-800/80">
                  Xem tất cả &rarr;
                </div>
              </div>
            </Link>
          </div>

          <DashboardRevenueCharts day={selectedDayChart} days={chartData} loading={loadingChart} selectedDate={selectedDate}
            onSelect={setSelectedDate} formatDate={formatDateVN} />
        </>
      )}

      {canCreateVoucher && !canViewVoucher && <ManagerCashVouchers canCreate canApprove={canApproveVoucher} />}
      {/* PHẦN 2: SỔ QUỸ THU CHI (CHỈ HIỂN THỊ KHI CÓ QUYỀN CASH_VOUCHER_VIEW) */}
      {showVouchers && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-xl flex flex-col">
          <div className="p-5 border-b border-slate-800 flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-gradient-to-r from-slate-900 to-slate-900/50">
            <div>
              <h2 className="text-sm font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <Wallet size={18} className="text-blue-400" /> Phiếu thu chi
                <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-md border border-emerald-500/20 ml-1">
                  {selectedDayChart
                    ? formatDateVN(selectedDayChart.date)
                    : `${formatDateVN(dateRange.startDate)} - ${formatDateVN(dateRange.endDate)}`}
                </span>
                <span className="text-[11px] text-slate-400 font-normal">
                  ({vouchers.length} phiếu)
                </span>
              </h2>

            </div>

            <div className="flex items-center gap-2">
              <Link
                to={`/manager/revenue-report?tab=vouchers&mode=custom&startDate=${activeStartDate}&endDate=${activeEndDate}`}
                className="bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs font-bold px-3 py-2 rounded-xl transition"
              >
                Xem tất cả phiếu thu/chi &rarr;
              </Link>
              {canCreateVoucher && (
                <button
                  type="button"
                  onClick={openCreateVoucherModal}
                  className="bg-blue-500 hover:bg-blue-600 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Plus size={14} /> Thêm Phiếu
                </button>
              )}
            </div>
          </div>

          <div className="p-3 sm:p-4">
            {loadingVouchers ? <LoadingState tone="dark" message="Đang tải phiếu thu chi…" />
              : <CashVoucherRows vouchers={vouchers} onOpen={setSelectedVoucher} />}
          </div>
        </div>
      )}

      {/* MODAL THÊM / SỬA PHIẾU THU/CHI */}
      {isVoucherModalOpen && (editingVoucherId ? canUpdateVoucher : canCreateVoucher) && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative">
            <div className="flex justify-between items-center mb-5 border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-blue-400 flex items-center gap-2">
                {editingVoucherId ? (
                  <>
                    <Edit3 size={18} /> Sửa Phiếu #{editingVoucherId}
                  </>
                ) : (
                  <>
                    <Plus size={18} /> Tạo Phiếu Thu/Chi
                  </>
                )}
              </h3>
              <button
                type="button"
                onClick={() => setIsVoucherModalOpen(false)}
                className="text-slate-500 hover:text-white bg-slate-800 p-1.5 rounded-lg transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveVoucher} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">
                  Loại Phiếu
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setVoucherForm({ ...voucherForm, voucherType: 'RECEIPT' })}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      voucherForm.voucherType === 'RECEIPT'
                        ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    Phiếu THU
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoucherForm({ ...voucherForm, voucherType: 'PAYMENT' })}
                    className={`py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                      voucherForm.voucherType === 'PAYMENT'
                        ? 'bg-rose-500/10 border-rose-500 text-rose-400'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    Phiếu CHI
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                  Tiêu đề / Lý do
                </label>
                <input
                  required
                  type="text"
                  placeholder="VD: Thu tiền cọc, Chi tiền điện..."
                  value={voucherForm.title}
                  onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                  Số tiền (VNĐ)
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  placeholder="0"
                  value={voucherForm.amount}
                  onChange={(e) => setVoucherForm({ ...voucherForm, amount: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">
                  Ghi chú thêm
                </label>
                <textarea
                  rows="3"
                  placeholder="Ghi chú chi tiết..."
                  value={voucherForm.note}
                  onChange={(e) => setVoucherForm({ ...voucherForm, note: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-blue-500 resize-none"
                />
              </div>
              <button
                type="submit"
                className="w-full bg-blue-500 hover:bg-blue-600 text-white font-bold py-3 rounded-xl text-xs transition mt-2 cursor-pointer"
              >
                {editingVoucherId ? 'Lưu Thay Đổi' : 'Hoàn Tất Tạo Phiếu'}
              </button>
            </form>
          </div>
        </div>
      )}

      <CashVoucherReceipt voucher={canViewVoucher ? selectedVoucher : null}
        onClose={() => setSelectedVoucher(null)} busy={processingVoucherId != null}
        onApprove={canApproveVoucher ? (voucher) => handleApproveVoucher(voucher.id) : undefined}
        onReject={canApproveVoucher ? (voucher) => handleRejectVoucher(voucher.id) : undefined}
        onEdit={canUpdateVoucher ? openEditVoucherModal : undefined}
        onDelete={canDeleteVoucher ? (voucher) => handleDeleteVoucher(voucher.id) : undefined} />

      {/* CONFIRM MODAL */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-[80] animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-2xl max-w-sm w-full">
            <h3 className="text-base font-bold text-slate-200 mb-2">Xác nhận</h3>
            <p className="text-sm text-slate-400 mb-6">{confirmModal.message}</p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmModal({ isOpen: false, message: '', onConfirm: null })}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal({ isOpen: false, message: '', onConfirm: null });
                }}
                className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PROMPT MODAL */}
      {promptModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-[80] animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-2xl max-w-sm w-full">
            <h3 className="text-base font-bold text-slate-200 mb-2">Yêu cầu nhập</h3>
            <p className="text-sm text-slate-400 mb-3">{promptModal.message}</p>
            <input
              type="text"
              id="prompt-input"
              defaultValue={promptModal.defaultValue}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-sm text-slate-200 outline-none focus:border-blue-500 mb-5"
              autoFocus
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() =>
                  setPromptModal({ isOpen: false, message: '', defaultValue: '', onConfirm: null })
                }
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = document.getElementById('prompt-input').value;
                  promptModal.onConfirm(val);
                  setPromptModal({ isOpen: false, message: '', defaultValue: '', onConfirm: null });
                }}
                className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Xác nhận
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ALERT POPUP */}
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}
    </div>
  );
}
