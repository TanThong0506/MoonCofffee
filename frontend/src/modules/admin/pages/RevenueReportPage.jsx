import RevenueInvoiceList from '../../../components/RevenueInvoiceList';
import { vnd as sharedVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import { useActionDialog } from '../../../components/ActionDialog';
import { getApiErrorMessage } from '../../../api/apiErrors';
import ReceiptImageField from '../../../components/ReceiptImageField';
import CashVoucherReceipt, { CashVoucherRows } from '../../../components/CashVoucherReceipt';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { adminDashboardApi } from '../../../api/admin/adminDashboardApi';
import { adminCashVoucherApi } from '../../../api/admin/adminCashVoucherApi';
import {
  TrendingUp, Calendar, Loader2,
  DollarSign, X, Search, AlertCircle,
  Edit3, Check, ChefHat,
  FileText, PlusCircle
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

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

export default function RevenueReportPage() {
  const ask = useActionDialog();
  const showNotice = (message) => ask({ title: 'Thông báo', message, notice: true, confirmLabel: 'Đóng' });
  const [searchParams, setSearchParams] = useSearchParams();
  const [reportTab, setReportTab] = useState(() => searchParams.get('tab') === 'vouchers' ? 'vouchers' : 'invoices');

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

  // State Phiếu Thu / Phiếu Chi (mặc định false để lọc theo đúng ngày đang chọn)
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

  const fetchCashVouchers = async () => {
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
    if (!start || !end) return;
    if (new Date(start) > new Date(end)) return;

    const request = ++reportRequest.current;
    setLoading(true);
    setApiError('');
    try {
      const [summaryRes, invoicesRes] = await Promise.allSettled([
        adminDashboardApi.getSummary(start, end),
        adminDashboardApi.getInvoicesByDate(start, end)
      ]);

      if (reportRequest.current !== request) return;
      setInvoiceRange([start, end]);

      if (summaryRes.status === 'fulfilled') {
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
    } finally {
      if (reportRequest.current === request) setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData(apiStartDate, apiEndDate);
  }, [apiStartDate, apiEndDate]);

  useEffect(() => {
    fetchCashVouchers();
  }, [voucherScopeAllTime, voucherStatusFilter, voucherTypeFilter, apiStartDate, apiEndDate]);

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
    setReceiptImage(null);
    setVoucherFormMode('CREATE');
    setEditingVoucherId(null);
    setVoucherForm({ voucherType: 'RECEIPT', title: '', amount: '', note: '' });
  };

  const openEditVoucherModal = (v) => {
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
    if (!voucherForm.title.trim()) {
      showNotice('Vui lòng nhập tiêu đề / lý do phiếu!');
      return;
    }
    if (!voucherForm.amount || Number(voucherForm.amount) <= 0) {
      showNotice('Vui lòng nhập số tiền lớn hơn 0!');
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
        await adminCashVoucherApi.create(payload, receiptImage);
      } else if (voucherFormMode === 'EDIT' && editingVoucherId) {
        await adminCashVoucherApi.update(editingVoucherId, payload, receiptImage);
      }

      setReceiptImage(null);
      setVoucherFormMode(null);
      setEditingVoucherId(null);
      await Promise.all([fetchCashVouchers(), fetchAllData(apiStartDate, apiEndDate)]);
    } catch (error) {
      showNotice(getApiErrorMessage(error, 'Lỗi khi lưu phiếu thu/chi!'));
    } finally {
      setSavingVoucher(false);
    }
  };

  const handleApproveVoucher = async (voucherId) => {
    setProcessingVoucherId(voucherId);
    try {
      await adminCashVoucherApi.approve(voucherId);
      setSelectedVoucher(null);
      await Promise.all([fetchCashVouchers(), fetchAllData(apiStartDate, apiEndDate)]);
    } catch (error) {
      showNotice(getApiErrorMessage(error, 'Lỗi khi duyệt phiếu thu/chi!'));
    } finally {
      setProcessingVoucherId(null);
    }
  };

  const handleRejectVoucher = async (voucherId) => {
    const reason = await ask({ title: 'Từ chối phiếu thu/chi', field: 'Lý do', initialValue: 'Chứng từ chưa rõ ràng', confirmLabel: 'Từ chối' });
    if (reason === null) return;

    setProcessingVoucherId(voucherId);
    try {
      await adminCashVoucherApi.reject(voucherId, reason);
      setSelectedVoucher(null);
      await Promise.all([fetchCashVouchers(), fetchAllData(apiStartDate, apiEndDate)]);
    } catch (error) {
      showNotice(getApiErrorMessage(error, 'Lỗi khi từ chối phiếu thu/chi!'));
    } finally {
      setProcessingVoucherId(null);
    }
  };

  const handleDeleteVoucher = async (voucherId) => {
    if (!(await ask({ title: 'Xóa phiếu thu/chi', message: `Xác nhận xóa phiếu #${voucherId}?`, confirmLabel: 'Xóa' }))) {
      return;
    }
    setProcessingVoucherId(voucherId);
    try {
      await adminCashVoucherApi.delete(voucherId);
      setSelectedVoucher(null);
      await Promise.all([fetchCashVouchers(), fetchAllData(apiStartDate, apiEndDate)]);
    } catch (error) {
      showNotice(getApiErrorMessage(error, 'Lỗi khi xóa phiếu thu/chi!'));
    } finally {
      setProcessingVoucherId(null);
    }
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

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6 max-w-7xl mx-auto min-h-screen text-slate-100 font-sans pb-24">

      {/* HEADER & BỘ LỌC ĐA NĂNG */}
      <div className="bg-slate-900 p-5 rounded-3xl border border-slate-800 shadow-xl flex flex-col xl:flex-row justify-between items-start xl:items-center gap-4">
        <div>
          <h1 className="text-2xl font-black text-amber-500 flex items-center gap-2">
            <TrendingUp size={28} /> Báo Cáo Doanh Thu & Thu Chi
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

      {/* HIỂN THỊ CẢNH BÁO NẾU API LỖI */}
      {apiError && (
        <div className="bg-rose-950/50 border border-rose-500/40 text-rose-300 px-4 py-3 rounded-2xl text-xs flex items-center gap-2">
          <AlertCircle size={16} className="text-rose-400 flex-shrink-0" />
          <span>Lỗi kết nối máy chủ: <b>{apiError}</b></span>
        </div>
      )}

      {/* 3 Ô TỔNG QUAN DOANH THU & THU CHI (ĐÃ DUYỆT) */}
      <details className="rounded-xl border border-slate-800 bg-slate-900 p-3">
          <summary className="cursor-pointer text-sm font-semibold">Tổng doanh thu và thu chi</summary>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-3">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Doanh Thu Bán Hàng (PAID)</p>
          <h3 className="text-2xl font-black text-emerald-400">
            {loading ? '...' : formatVND(summary?.periodRevenue)}
          </h3>
          <p className="text-[11px] text-slate-500 mt-1">
            {summary?.totalOrders || 0} đơn ({summary?.cashOrders || 0} Tiền mặt · {summary?.paypalOrders || 0} PayPal)
          </p>
          <DollarSign className="absolute right-[-10px] bottom-[-10px] text-emerald-500/10 w-24 h-24" />
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-lg relative overflow-hidden">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Phiếu Thu / Chi (Đã Duyệt)</p>
          <div className="flex items-baseline gap-3">
            <span className="text-base font-black text-sky-400">
              +{loading ? '...' : formatVND(summary?.totalOtherIncome)}
            </span>
            <span className="text-base font-black text-rose-400">
              -{loading ? '...' : formatVND(summary?.totalExpense)}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">Chỉ tính các phiếu ở trạng thái APPROVED</p>
          <FileText className="absolute right-[-10px] bottom-[-10px] text-sky-500/10 w-24 h-24" />
        </div>

        <div className="bg-slate-900 border border-amber-500/30 rounded-2xl p-5 shadow-lg relative overflow-hidden">
          <p className="text-xs font-bold text-amber-400 uppercase tracking-wider mb-1">Doanh Thu Thực Thu (Net)</p>
          <h3 className="text-2xl font-black text-amber-400">
            {loading ? '...' : formatVND(summary?.netRevenue ?? summary?.periodRevenue)}
          </h3>
          <p className="text-[11px] text-slate-500 mt-1">Bán hàng + Phiếu thu - Phiếu chi</p>
          <TrendingUp className="absolute right-[-10px] bottom-[-10px] text-amber-500/10 w-24 h-24" />
        </div>
      </div>
        </details>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Nội dung báo cáo">
        {[['invoices', 'Hóa đơn'], ['vouchers', 'Phiếu thu chi']].map(([tab, label]) => <button type="button" key={tab} aria-pressed={reportTab === tab}
          onClick={() => setReportTab(tab)}
          className="min-h-10 rounded-lg border border-slate-800 bg-slate-900 px-3 text-sm font-semibold aria-pressed:border-amber-400 aria-pressed:bg-amber-400 aria-pressed:text-slate-950">{label}</button>)}
      </div>

      {/* KHU VỰC XEM & QUẢN LÝ PHIẾU THU / PHIẾU CHI */}
      {reportTab === 'vouchers' && (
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
                  (từ {formatDateVN(apiStartDate)} {apiStartDate !== apiEndDate ? `- đến ${formatDateVN(apiEndDate)}` : ''})
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click vào từng phiếu để xem chi tiết · Thêm, sửa, xóa, duyệt hoặc từ chối phiếu thu/chi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Nút chuyển đổi Theo ngày đang lọc vs Tất cả thời gian */}
            <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs font-bold">
              <button
                type="button"
                onClick={() => setVoucherScopeAllTime(false)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  !voucherScopeAllTime ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Theo ngày đang lọc
              </button>
              <button
                type="button"
                onClick={() => setVoucherScopeAllTime(true)}
                className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                  voucherScopeAllTime ? 'bg-amber-500 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                Tất cả thời gian
              </button>
            </div>

            <button
              type="button"
              onClick={openCreateVoucherModal}
              className="bg-sky-500 hover:bg-sky-600 text-slate-950 font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition cursor-pointer"
            >
              <PlusCircle size={15} /> Thêm Phiếu Thu / Chi
            </button>
          </div>
        </div>

        {/* Thanh lọc trạng thái + loại phiếu + tìm kiếm */}
        <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3 bg-slate-950 p-3 rounded-2xl border border-slate-800">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
            {[
              { key: 'ALL', label: 'Tất cả' },
              { key: 'PENDING', label: 'Chờ duyệt' },
              { key: 'APPROVED', label: 'Đã duyệt' },
              { key: 'REJECTED', label: 'Từ chối' }
            ].map((tab) => (
              <button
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

        {/* Danh sách các thẻ phiếu thu/chi */}
        {loadingVouchers ? <LoadingState tone="dark" message="Đang tải phiếu thu chi…" />
          : <CashVoucherRows vouchers={filteredCashVouchers} onOpen={setSelectedVoucher} />}
      </div>)}

      {reportTab === 'invoices' && <RevenueInvoiceList key={`${apiStartDate}-${apiEndDate}`} invoices={invoiceRange?.[0] === apiStartDate && invoiceRange?.[1] === apiEndDate ? invoices : []}
        loading={loading || !invoiceRange} canUpdate canDelete onChanged={fetchAllData} />}

      <CashVoucherReceipt voucher={selectedVoucher}
        onClose={() => setSelectedVoucher(null)} busy={processingVoucherId != null}
        onApprove={(voucher) => handleApproveVoucher(voucher.id)}
        onReject={(voucher) => handleRejectVoucher(voucher.id)}
        onEdit={openEditVoucherModal}
        onDelete={(voucher) => handleDeleteVoucher(voucher.id)} />

      {/* MODAL THÊM / SỬA PHIẾU THU / PHIẾU CHI */}
      {voucherFormMode && (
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
                {savingVoucher ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                {voucherFormMode === 'CREATE' ? 'Tạo Phiếu' : 'Lưu Thay Đổi'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
