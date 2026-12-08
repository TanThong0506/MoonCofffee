import ActionNotice from '../../../components/ActionNotice';
import RevenueInvoiceList from '../../../components/RevenueInvoiceList';
import { vnd as sharedVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import ReceiptImageField from '../../../components/ReceiptImageField';
import CashVoucherReceipt, { CashVoucherRows } from '../../../components/CashVoucherReceipt';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { adminDashboardApi } from '../../../api/admin/adminDashboardApi';
import { adminCashVoucherApi } from '../../../api/admin/adminCashVoucherApi';
import {
  TrendingUp, Calendar, Loader2,
  DollarSign, X, Search, AlertCircle,
  Edit3, Check, ChefHat,
  FileText, PlusCircle, ShieldAlert
} from 'lucide-react';
import { useSearchParams, useOutletContext } from 'react-router-dom';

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

const toLocalDateStr = (d = new Date()) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDateVN = (dateStr) => {
  if (!dateStr) return '---';
  const [year, month, day] = dateStr.split('-');
  if (!day) return `${month}/${year}`;
  return `${day}/${month}/${year}`;
};

const formatVND = (num) =>
  sharedVnd.format(num || 0);

export default function ManagerRevenuePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [reportTab, setReportTab] = useState(() => searchParams.get('tab') === 'vouchers' ? 'vouchers' : 'invoices');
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

  // Quyền chi tiết trên trang Doanh thu / Thu chi / Hóa đơn
  const canViewRevenue = hasPermission(['REVENUE_VIEW']);

  const canViewInvoice = hasPermission(['INVOICE_VIEW']);
  const canUpdateInvoice = hasPermission(['INVOICE_UPDATE']);
  const canDeleteInvoice = hasPermission(['INVOICE_DELETE']);

  const canViewVoucher = hasPermission(['CASH_VOUCHER_VIEW']);
  const canCreateVoucher = hasPermission(['CASH_VOUCHER_CREATE']);
  const canUpdateVoucher = hasPermission(['CASH_VOUCHER_UPDATE']);
  const canApproveVoucher = hasPermission(['CASH_VOUCHER_APPROVE']);
  const canDeleteVoucher = hasPermission(['CASH_VOUCHER_DELETE']);
  const reportChoices = [
    ...(canViewInvoice ? [['invoices', 'Hóa đơn']] : []),
    ...(canViewVoucher ? [['vouchers', 'Phiếu thu chi']] : []),
  ];
  const activeTab = reportChoices.some(([tab]) => tab === reportTab) ? reportTab : reportChoices[0]?.[0];

  const todayStr = toLocalDateStr(new Date());

  const rawMode = searchParams.get('mode');
  const filterMode = ['date', 'custom', 'month', 'year'].includes(rawMode) ? rawMode : 'date';

  const baseDate = searchParams.get('date') || todayStr;
  const [baseYear, baseMonth] = baseDate.split('-');

  const dateVal = baseDate;
  const customStart = searchParams.get('startDate') || baseDate;
  const customEnd = searchParams.get('endDate') || baseDate;
  const monthVal = searchParams.get('month') || `${baseYear}-${baseMonth}`;
  const yearVal = searchParams.get('year') || baseYear;

  const { apiStartDate, apiEndDate } = useMemo(() => {
    if (filterMode === 'date') {
      return { apiStartDate: dateVal, apiEndDate: dateVal };
    }
    if (filterMode === 'month') {
      const [y, m] = monthVal.split('-');
      const lastDay = new Date(Number(y), Number(m), 0).getDate();
      return {
        apiStartDate: `${y}-${m}-01`,
        apiEndDate: `${y}-${m}-${String(lastDay).padStart(2, '0')}`
      };
    }
    if (filterMode === 'year') {
      return {
        apiStartDate: `${yearVal}-01-01`,
        apiEndDate: `${yearVal}-12-31`
      };
    }
    return { apiStartDate: customStart, apiEndDate: customEnd };
  }, [filterMode, dateVal, monthVal, yearVal, customStart, customEnd]);

  // Lọc nhanh hóa đơn

  // Dữ liệu từ Backend
  const [summary, setSummary] = useState(null);
  const [invoices, setInvoices] = useState([]);
  const [invoiceRange, setInvoiceRange] = useState(null);
  const reportRequest = useRef(0);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState('');

  // State Phiếu Thu / Phiếu Chi
  const [cashVouchers, setCashVouchers] = useState([]);
  const [voucherScopeAllTime, setVoucherScopeAllTime] = useState(false);
  const [voucherStatusFilter, setVoucherStatusFilter] = useState('ALL');
  const [voucherTypeFilter, setVoucherTypeFilter] = useState('ALL');
  const [voucherSearch, setVoucherSearch] = useState('');
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [processingVoucherId, setProcessingVoucherId] = useState(null);

  // Modal chi tiết / thêm / sửa phiếu thu chi
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [voucherFormMode, setVoucherFormMode] = useState(null); // 'CREATE' | 'EDIT' | null
  const [editingVoucherId, setEditingVoucherId] = useState(null);
  const [savingVoucher, setSavingVoucher] = useState(false);
  const [receiptImage, setReceiptImage] = useState(null);
  const [voucherForm, setVoucherForm] = useState({
    voucherType: 'RECEIPT',
    title: '',
    amount: '',
    note: ''
  });

  // Modal chi tiết / sửa / xóa / in hóa đơn

  // Toast Alert & Custom Confirm / Prompt Modals
  const [alert, setAlert] = useState({ isOpen: false, type: 'success', message: '' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, message: '', onConfirm: null });
  const [promptModal, setPromptModal] = useState({
    isOpen: false,
    message: '',
    defaultValue: '',
    onConfirm: null
  });

  const showAlert = (type, message) => {
    setAlert({ isOpen: true, type, message });
  };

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

  const fetchCashVouchers = async () => {
    if (!canViewVoucher) {
      setCashVouchers([]);
      return;
    }

    setLoadingVouchers(true);
    try {
      const params = {
        status: voucherStatusFilter,
        type: voucherTypeFilter
      };
      if (!voucherScopeAllTime) {
        params.startDate = apiStartDate;
        params.endDate = apiEndDate;
      }
      const res = await adminCashVoucherApi.getAll(params);
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.data)
        ? res.data.data
        : [];
      setCashVouchers(list);
    } catch (error) {
      console.error('Lỗi tải danh sách phiếu thu/chi:', error);
      setCashVouchers([]);
    } finally {
      setLoadingVouchers(false);
    }
  };

  const fetchAllData = async (start = apiStartDate, end = apiEndDate) => {
    if (!canViewRevenue && !canViewInvoice) return;
    if (!start || !end) return;
    if (new Date(start) > new Date(end)) return;

    const request = ++reportRequest.current;
    setLoading(true);
    setApiError('');
    try {
      const [summaryRes, invoicesRes] = await Promise.allSettled([
        canViewRevenue ? adminDashboardApi.getSummary(start, end) : Promise.resolve(null),
        canViewInvoice ? adminDashboardApi.getInvoicesByDate(start, end) : Promise.resolve([])
      ]);

      if (reportRequest.current !== request) return;
      setInvoiceRange([start, end]);

      if (canViewRevenue) {
        if (summaryRes.status === 'fulfilled' && summaryRes.value) {
          const rawSummary = summaryRes.value;
          const sData =
            rawSummary?.periodRevenue !== undefined
              ? rawSummary
              : rawSummary?.data?.periodRevenue !== undefined
              ? rawSummary.data
              : rawSummary?.data?.data || rawSummary?.data || rawSummary || {};
          setSummary(sData);
        } else {
          setSummary({});
        }
      }

      if (canViewInvoice) {
        if (invoicesRes.status === 'fulfilled') {
          const rawInvoices = invoicesRes.value;
          const invData = Array.isArray(rawInvoices)
            ? rawInvoices
            : Array.isArray(rawInvoices?.data)
            ? rawInvoices.data
            : Array.isArray(rawInvoices?.data?.data)
            ? rawInvoices.data.data
            : [];
          setInvoices(invData);
        } else {
          const msg =
            invoicesRes.reason?.response?.data?.message ||
            invoicesRes.reason?.message ||
            'Lỗi khi gọi API danh sách hóa đơn';
          setApiError(msg);
          setInvoices([]);
        }
      }
    } finally {
      if (reportRequest.current === request) setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData(apiStartDate, apiEndDate);
  }, [apiStartDate, apiEndDate, canViewRevenue, canViewInvoice]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchCashVouchers();
  }, [voucherScopeAllTime, voucherStatusFilter, voucherTypeFilter, apiStartDate, apiEndDate, canViewVoucher]); // eslint-disable-line react-hooks/exhaustive-deps

  const filteredCashVouchers = useMemo(() => {
    if (!voucherSearch.trim()) return cashVouchers;
    const q = voucherSearch.toLowerCase();
    return cashVouchers.filter(
      (v) =>
        String(v.id).includes(q) ||
        (v.title || '').toLowerCase().includes(q) ||
        (v.creatorName || '').toLowerCase().includes(q) ||
        (v.note || '').toLowerCase().includes(q)
    );
  }, [cashVouchers, voucherSearch]);

  const openCreateVoucherModal = () => {
    if (!guardPermission(['CASH_VOUCHER_CREATE'])) return;
    setReceiptImage(null);
    setVoucherFormMode('CREATE');
    setEditingVoucherId(null);
    setVoucherForm({ voucherType: 'RECEIPT', title: '', amount: '', note: '' });
  };

  const openEditVoucherModal = (v) => {
    if (!guardPermission(['CASH_VOUCHER_UPDATE'])) return;
    setReceiptImage(null);
    setVoucherFormMode('EDIT');
    setEditingVoucherId(v.id);
    setVoucherForm({
      voucherType: v.voucherType || 'RECEIPT',
      title: v.title || '',
      amount: v.amount || '',
      note: v.note || '',
      receiptImageUrl: v.receiptImageUrl
    });
    setSelectedVoucher(null);
  };

  const handleSaveVoucher = async (e) => {
    e.preventDefault();
    const requiredPerm =
      voucherFormMode === 'EDIT'
        ? ['CASH_VOUCHER_UPDATE']
        : ['CASH_VOUCHER_CREATE'];
    if (!guardPermission(requiredPerm)) return;

    if (!voucherForm.title.trim()) {
      showAlert('error', 'Vui lòng nhập tiêu đề / lý do phiếu!');
      return;
    }
    if (!voucherForm.amount || Number(voucherForm.amount) <= 0) {
      showAlert('error', 'Vui lòng nhập số tiền lớn hơn 0!');
      return;
    }

    setSavingVoucher(true);
    try {
      const payload = {
        voucherType: voucherForm.voucherType,
        title: voucherForm.title.trim(),
        amount: Number(voucherForm.amount),
        note: voucherForm.note.trim(),
        createdAt: apiStartDate !== todayStr ? `${apiStartDate}T12:00:00` : null
      };

      if (voucherFormMode === 'CREATE') {
        const response = await adminCashVoucherApi.create(payload, receiptImage);
        showAlert('success', (response?.data ?? response)?.status === 'PENDING' ? 'Đã lập phiếu và gửi chờ duyệt.' : 'Đã lập và duyệt phiếu.');
      } else if (voucherFormMode === 'EDIT' && editingVoucherId) {
        await adminCashVoucherApi.update(editingVoucherId, payload, receiptImage);
        showAlert('success', `Cập nhật phiếu #${editingVoucherId} thành công!`);
      }

      setReceiptImage(null);
      setVoucherFormMode(null);
      setEditingVoucherId(null);
      await Promise.all([fetchCashVouchers(), fetchAllData(apiStartDate, apiEndDate)]);
    } catch (error) {
      handleApiError(error, 'Lỗi khi lưu phiếu thu/chi!');
    } finally {
      setSavingVoucher(false);
    }
  };

  const handleApproveVoucher = async (voucherId) => {
    if (!guardPermission(['CASH_VOUCHER_APPROVE'])) return;
    setProcessingVoucherId(voucherId);
    try {
      await adminCashVoucherApi.approve(voucherId);
      showAlert('success', `Đã duyệt phiếu #${voucherId}!`);
      setSelectedVoucher(null);
      await Promise.all([fetchCashVouchers(), fetchAllData(apiStartDate, apiEndDate)]);
    } catch (error) {
      handleApiError(error, 'Lỗi khi duyệt phiếu thu/chi!');
    } finally {
      setProcessingVoucherId(null);
    }
  };

  const handleRejectVoucher = (voucherId) => {
    if (!guardPermission(['CASH_VOUCHER_APPROVE'])) return;
    setPromptModal({
      isOpen: true,
      message: 'Nhập lý do từ chối phiếu này:',
      defaultValue: 'Chứng từ chưa rõ ràng',
      onConfirm: async (reason) => {
        if (!reason) return;
        if (!guardPermission(['CASH_VOUCHER_APPROVE'])) return;
        setProcessingVoucherId(voucherId);
        try {
          await adminCashVoucherApi.reject(voucherId, reason);
          showAlert('success', `Đã từ chối phiếu #${voucherId}!`);
          setSelectedVoucher(null);
          await Promise.all([fetchCashVouchers(), fetchAllData(apiStartDate, apiEndDate)]);
        } catch (error) {
          handleApiError(error, 'Lỗi khi từ chối phiếu thu/chi!');
        } finally {
          setProcessingVoucherId(null);
        }
      }
    });
  };

  const handleDeleteVoucher = (voucherId) => {
    if (!guardPermission(['CASH_VOUCHER_DELETE'])) return;
    setConfirmModal({
      isOpen: true,
      message: `Bạn chắc chắn muốn XÓA phiếu thu/chi #${voucherId}?`,
      onConfirm: async () => {
        if (!guardPermission(['CASH_VOUCHER_DELETE'])) return;
        setProcessingVoucherId(voucherId);
        try {
          await adminCashVoucherApi.delete(voucherId);
          showAlert('success', `Đã xóa phiếu #${voucherId}!`);
          setSelectedVoucher(null);
          await Promise.all([fetchCashVouchers(), fetchAllData(apiStartDate, apiEndDate)]);
        } catch (error) {
          handleApiError(error, 'Lỗi khi xóa phiếu thu/chi!');
        } finally {
          setProcessingVoucherId(null);
        }
      }
    });
  };

  const handleModeChange = (newMode) => {
    if (newMode === 'date') {
      setSearchParams({ mode: 'date', date: dateVal }, { replace: true });
    } else if (newMode === 'custom') {
      setSearchParams({ mode: 'custom', startDate: dateVal, endDate: dateVal }, { replace: true });
    } else if (newMode === 'month') {
      const [y, m] = dateVal.split('-');
      setSearchParams({ mode: 'month', month: `${y}-${m}` }, { replace: true });
    } else if (newMode === 'year') {
      const [y] = dateVal.split('-');
      setSearchParams({ mode: 'year', year: y }, { replace: true });
    }
  };

  // Nếu không có quyền xem bất kỳ phân hệ nào trên trang này
  if (!canViewRevenue && !canViewVoucher && !canViewInvoice) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-xl">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={28} />
        </div>
        <h3 className="text-base font-bold text-slate-100 mb-2">{DENY_MESSAGE}</h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Tài khoản của bạn hiện chưa được cấp quyền xem báo cáo doanh thu, hóa đơn hoặc phiếu thu/chi.
          Vui lòng liên hệ Admin để được phân quyền.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto text-slate-100 font-sans pb-16">
      {/* HEADER & BỘ LỌC ĐA NĂNG */}
      <div className="bg-slate-900 p-5 rounded-3xl border border-slate-800 shadow-xl flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-amber-500 flex items-center gap-2">
            <TrendingUp size={28} />{' '}
            {canViewRevenue
              ? 'Báo Cáo Doanh Thu & Thu Chi'
              : canViewVoucher && !canViewInvoice
              ? 'Quản Lý Phiếu Thu / Phiếu Chi'
              : !canViewVoucher && canViewInvoice
              ? 'Quản Lý Hóa Đơn'
              : 'Quản Lý Hóa Đơn & Thu Chi'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 bg-slate-950 p-2 rounded-2xl border border-slate-800 w-full xl:w-auto">
          <select
            value={filterMode}
            onChange={(e) => handleModeChange(e.target.value)}
            className="bg-slate-800 text-amber-400 text-sm font-bold py-2 px-3 rounded-xl outline-none cursor-pointer border border-slate-700 hover:border-amber-500/50 transition"
          >
            <option value="date">Theo ngày cụ thể</option>
            <option value="custom">Từ ngày - Đến ngày</option>
            <option value="month">Theo tháng</option>
            <option value="year">Theo năm</option>
          </select>

          <div className="w-px h-6 bg-slate-800 hidden sm:block"></div>

          <div className="flex items-center gap-2">
            <Calendar size={16} className="text-slate-400" />

            {filterMode === 'date' && (
              <input
                type="date"
                value={dateVal}
                onChange={(e) =>
                  e.target.value &&
                  setSearchParams({ mode: 'date', date: e.target.value }, { replace: true })
                }
                className="bg-transparent text-sm text-slate-200 outline-none cursor-pointer"
              />
            )}

            {filterMode === 'month' && (
              <input
                type="month"
                value={monthVal}
                onChange={(e) =>
                  e.target.value &&
                  setSearchParams({ mode: 'month', month: e.target.value }, { replace: true })
                }
                className="bg-transparent text-sm text-slate-200 outline-none cursor-pointer"
              />
            )}

            {filterMode === 'year' && (
              <input
                type="number"
                min="2000"
                max="2100"
                value={yearVal}
                onChange={(e) =>
                  e.target.value &&
                  setSearchParams({ mode: 'year', year: e.target.value }, { replace: true })
                }
                className="bg-transparent text-sm text-slate-200 outline-none cursor-pointer w-20"
                placeholder="Năm..."
              />
            )}

            {filterMode === 'custom' && (
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg hover:border-amber-500/50 transition">
                  <span className="text-xs text-slate-500">Từ:</span>
                  <input
                    type="date"
                    value={customStart}
                    onChange={(e) =>
                      e.target.value &&
                      setSearchParams(
                        { mode: 'custom', startDate: e.target.value, endDate: customEnd },
                        { replace: true }
                      )
                    }
                    className="bg-transparent text-sm text-slate-200 outline-none cursor-pointer w-[125px]"
                  />
                </div>

                <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 px-3 py-1.5 rounded-lg hover:border-amber-500/50 transition">
                  <span className="text-xs text-slate-500">Đến:</span>
                  <input
                    type="date"
                    value={customEnd}
                    onChange={(e) =>
                      e.target.value &&
                      setSearchParams(
                        { mode: 'custom', startDate: customStart, endDate: e.target.value },
                        { replace: true }
                      )
                    }
                    className="bg-transparent text-sm text-slate-200 outline-none cursor-pointer w-[125px]"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              fetchAllData(apiStartDate, apiEndDate);
              fetchCashVouchers();
            }}
            disabled={loading}
            className="ml-auto xl:ml-2 bg-amber-500 hover:bg-amber-600 text-slate-950 px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {loading ? <Loader2 size={16} className="animate-spin" /> : 'Lọc Dữ Liệu'}
          </button>
        </div>
      </div>

      {/* CẢNH BÁO API */}
      {apiError && (
        <div className="bg-rose-950/50 border border-rose-500/40 text-rose-300 px-4 py-3 rounded-2xl text-xs flex items-center gap-2">
          <AlertCircle size={16} className="text-rose-400 flex-shrink-0" />
          <span>
            Lỗi kết nối máy chủ: <b>{apiError}</b>
          </span>
        </div>
      )}

      {/* 3 Ô TỔNG QUAN DOANH THU (CHỈ HIỆN KHI CÓ QUYỀN REVENUE_VIEW) */}
      {canViewRevenue && (
        <details className="rounded-xl border border-slate-800 bg-slate-900 p-3">
          <summary className="cursor-pointer text-sm font-semibold">Tổng doanh thu và thu chi</summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-3">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
              Doanh Thu Bán Hàng (PAID)
            </p>
            <h3 className="text-2xl font-black text-emerald-400">
              {loading ? '...' : formatVND(summary?.periodRevenue)}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1">
              {summary?.totalOrders || 0} đơn ({summary?.cashOrders || 0} Tiền mặt ·{' '}
              {summary?.paypalOrders || 0} PayPal)
            </p>
            <DollarSign className="absolute right-[-10px] bottom-[-10px] text-emerald-500/10 w-24 h-24" />
          </div>

          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden">
            <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">
              Phiếu Thu / Chi (Đã Duyệt)
            </p>
            <div className="flex items-baseline gap-3">
              <span className="text-base font-black text-sky-400">
                +{loading ? '...' : formatVND(summary?.totalOtherIncome)}
              </span>
              <span className="text-base font-black text-rose-400">
                -{loading ? '...' : formatVND(summary?.totalExpense)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              Chỉ tính các phiếu ở trạng thái APPROVED
            </p>
            <FileText className="absolute right-[-10px] bottom-[-10px] text-sky-500/10 w-24 h-24" />
          </div>

          <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 shadow-lg relative overflow-hidden">
            <p className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-1">
              Doanh Thu Thực Thu (Net)
            </p>
            <h3 className="text-2xl font-black text-amber-400">
              {loading ? '...' : formatVND(summary?.netRevenue ?? summary?.periodRevenue)}
            </h3>
            <p className="text-[11px] text-slate-500 mt-1">Bán hàng + Phiếu thu - Phiếu chi</p>
            <TrendingUp className="absolute right-[-10px] bottom-[-10px] text-amber-500/10 w-24 h-24" />
          </div>
        </div>
        </details>
      )}

      {reportChoices.length > 0 &&
      <div className="flex flex-wrap gap-2" role="group" aria-label="Nội dung báo cáo">
        {reportChoices.map(([tab, label]) => <button type="button" key={tab} aria-pressed={activeTab === tab}
          onClick={() => setReportTab(tab)}
          className="min-h-10 rounded-lg border border-slate-800 bg-slate-900 px-3 text-sm font-semibold aria-pressed:border-amber-400 aria-pressed:bg-amber-400 aria-pressed:text-slate-950">{label}</button>)}
      </div>}

      {/* KHU VỰC PHIẾU THU / PHIẾU CHI (CHỈ HIỆN KHI CÓ QUYỀN CASH_VOUCHER_VIEW) */}
      {canViewVoucher && activeTab === 'vouchers' && (
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-xl flex flex-col gap-4">
          <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
                <FileText size={20} className="text-sky-400" /> Danh Sách Phiếu Thu / Phiếu Chi
                <span className="text-xs bg-slate-800 text-slate-300 px-2.5 py-0.5 rounded-full font-bold">
                  {filteredCashVouchers.length}
                </span>
                {!voucherScopeAllTime && (
                  <span className="text-xs bg-slate-800 px-2.5 py-1 rounded-md font-normal text-slate-400 lowercase">
                    (từ {formatDateVN(apiStartDate)}{' '}
                    {apiStartDate !== apiEndDate ? `- đến ${formatDateVN(apiEndDate)}` : ''})
                  </span>
                )}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click vào từng phiếu để xem chi tiết
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setVoucherScopeAllTime(false)}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    !voucherScopeAllTime
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Theo ngày đang lọc
                </button>
                <button
                  type="button"
                  onClick={() => setVoucherScopeAllTime(true)}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    voucherScopeAllTime
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Tất cả thời gian
                </button>
              </div>

              {canCreateVoucher && (
                <button
                  type="button"
                  onClick={openCreateVoucherModal}
                  className="bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <PlusCircle size={15} /> Thêm Phiếu Thu / Chi
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 bg-slate-950 p-3 rounded-2xl border border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
              {[
                { key: 'ALL', label: 'Tất cả' },
                { key: 'PENDING', label: 'Chờ duyệt' },
                { key: 'APPROVED', label: 'Đã duyệt' },
                { key: 'REJECTED', label: 'Từ chối' }
              ].map((tab) => (
                <button
                  type="button"
                  key={tab.key}
                  onClick={() => setVoucherStatusFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    voucherStatusFilter === tab.key
                      ? 'bg-sky-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <div className="w-px h-5 bg-slate-800 mx-1 hidden sm:block"></div>

              {[
                { key: 'ALL', label: 'Thu & Chi' },
                { key: 'RECEIPT', label: 'Chỉ Phiếu Thu' },
                { key: 'PAYMENT', label: 'Chỉ Phiếu Chi' }
              ].map((t) => (
                <button
                  type="button"
                  key={t.key}
                  onClick={() => setVoucherTypeFilter(t.key)}
                  className={`px-2.5 py-1.5 rounded-lg transition cursor-pointer ${
                    voucherTypeFilter === t.key
                      ? 'bg-slate-800 text-amber-400 border border-amber-500/30'
                      : 'text-slate-500 hover:text-slate-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative md:w-64">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={voucherSearch}
                onChange={(e) => setVoucherSearch(e.target.value)}
                placeholder="Tìm mã phiếu, tiêu đề, người lập..."
                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {loadingVouchers ? <LoadingState tone="dark" message="Đang tải phiếu thu chi…" />
            : <CashVoucherRows vouchers={filteredCashVouchers} onOpen={setSelectedVoucher} />}
        </div>
      )}

      {canViewInvoice && activeTab === 'invoices' && <RevenueInvoiceList key={`${apiStartDate}-${apiEndDate}`} invoices={invoiceRange?.[0] === apiStartDate && invoiceRange?.[1] === apiEndDate ? invoices : []}
        loading={loading || !invoiceRange} canUpdate={canUpdateInvoice} canDelete={canDeleteInvoice} onChanged={fetchAllData} />}

      <CashVoucherReceipt voucher={canViewVoucher ? selectedVoucher : null}
        onClose={() => setSelectedVoucher(null)} busy={processingVoucherId != null}
        onApprove={canApproveVoucher ? (voucher) => handleApproveVoucher(voucher.id) : undefined}
        onReject={canApproveVoucher ? (voucher) => handleRejectVoucher(voucher.id) : undefined}
        onEdit={canUpdateVoucher ? openEditVoucherModal : undefined}
        onDelete={canDeleteVoucher ? (voucher) => handleDeleteVoucher(voucher.id) : undefined} />

      {/* MODAL THÊM / SỬA PHIẾU THU / PHIẾU CHI */}
      {voucherFormMode &&
        (voucherFormMode === 'EDIT' ? canUpdateVoucher : canCreateVoucher) && (
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50"
            onClick={() => { setReceiptImage(null); setVoucherFormMode(null); }}
          >
            <form
              onSubmit={handleSaveVoucher}
              onClick={(e) => e.stopPropagation()}
              className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-4 text-xs"
            >
              <div className="flex justify-between items-center border-b border-slate-800 pb-3">
                <h3 className="text-base font-black text-sky-400 flex items-center gap-2">
                  {voucherFormMode === 'CREATE' ? (
                    <>
                      <PlusCircle size={18} /> Thêm Phiếu Thu / Phiếu Chi
                    </>
                  ) : (
                    <>
                      <Edit3 size={18} /> Sửa Phiếu Thu / Chi #{editingVoucherId}
                    </>
                  )}
                </h3>
                <button
                  type="button"
                  onClick={() => { setReceiptImage(null); setVoucherFormMode(null); }}
                  className="text-slate-400 hover:text-white bg-slate-800 p-1.5 rounded-lg cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>

              {voucherFormMode === 'CREATE' && apiStartDate !== todayStr && (
                <div className="bg-amber-500/10 border border-amber-500/30 text-amber-300 px-3 py-2 rounded-xl text-[11px]">
                  Phiếu sẽ được ghi nhận vào ngày đang lọc: <b>{formatDateVN(apiStartDate)}</b>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 bg-slate-950 p-1.5 rounded-2xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setVoucherForm({ ...voucherForm, voucherType: 'RECEIPT' })}
                  className={`py-2 rounded-xl font-bold transition cursor-pointer ${
                    voucherForm.voucherType === 'RECEIPT'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  + PHIẾU THU
                </button>
                <button
                  type="button"
                  onClick={() => setVoucherForm({ ...voucherForm, voucherType: 'PAYMENT' })}
                  className={`py-2 rounded-xl font-bold transition cursor-pointer ${
                    voucherForm.voucherType === 'PAYMENT'
                      ? 'bg-rose-500 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  - PHIẾU CHI
                </button>
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Tiêu đề / Lý do *</label>
                <input
                  type="text"
                  required
                  value={voucherForm.title}
                  onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
                  placeholder="VD: Nhập nguyên liệu sữa tươi, Thu tiền cọc..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Số tiền (VNĐ) *</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={voucherForm.amount}
                  onChange={(e) => setVoucherForm({ ...voucherForm, amount: e.target.value })}
                  placeholder="VD: 250000"
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1 font-bold">Ghi chú chi tiết</label>
                <textarea
                  rows="3"
                  value={voucherForm.note}
                  onChange={(e) => setVoucherForm({ ...voucherForm, note: e.target.value })}
                  placeholder="Ghi chú thêm (nếu có)..."
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-slate-200 outline-none focus:border-sky-500 resize-none"
                />
              </div>

              <ReceiptImageField file={receiptImage} existingUrl={voucherForm.receiptImageUrl} disabled={savingVoucher} onChange={setReceiptImage} />

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => { setReceiptImage(null); setVoucherFormMode(null); }}
                  className="px-4 py-2 rounded-xl bg-slate-800 text-slate-300 font-bold cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingVoucher}
                  className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {savingVoucher ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Check size={14} />
                  )}
                  {voucherFormMode === 'CREATE' ? 'Tạo Phiếu' : 'Lưu Thay Đổi'}
                </button>
              </div>
            </form>
          </div>
        )}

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
              id="revenue-prompt-input"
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
                  const val = document.getElementById('revenue-prompt-input').value;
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
