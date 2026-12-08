import ActionNotice from '../../../components/ActionNotice';
import { vnd as sharedVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import CashVoucherReceipt, { CashVoucherRows } from '../../../components/CashVoucherReceipt';
import React, { useState, useEffect, useRef } from 'react';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { adminDashboardApi } from '../../../api/admin/adminDashboardApi';
import { adminCashVoucherApi } from '../../../api/admin/adminCashVoucherApi';
import {
  TrendingUp, DollarSign, ShoppingBag, Trophy, Calendar,
  Eye, X, Loader2, AlertCircle, ChevronLeft, ChevronRight,
  Wallet, Plus, Edit3, Check
} from 'lucide-react';
import { DashboardRevenueCharts } from '../../../components/DashboardRevenueCharts';
import { Link } from 'react-router-dom';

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
  return Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : Array.isArray(res?.data?.data) ? res.data.data : [];
};

export default function DashboardPage() {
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
  const [chartError, setChartError] = useState('');

  // Cash Voucher Data
  const [vouchers, setVouchers] = useState([]);
  const [loadingVouchers, setLoadingVouchers] = useState(false);
  const [processingVoucherId, setProcessingVoucherId] = useState(null);

  // Loadings
  const [loadingSummary, setLoadingSummary] = useState(true);
  const [loadingChart, setLoadingChart] = useState(true);

  // Interactions & Modals
  const [selectedDate, setSelectedDate] = useState(todayStr);

  // Voucher Modals
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const [editingVoucherId, setEditingVoucherId] = useState(null);
  const [selectedVoucher, setSelectedVoucher] = useState(null);
  const [voucherForm, setVoucherForm] = useState({ voucherType: 'RECEIPT', title: '', amount: '', note: '' });

  // UI Utils (Alerts & Custom Prompts/Confirms)
  const [alert, setAlert] = useState({ isOpen: false, type: 'success', message: '' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, message: '', onConfirm: null });
  const [promptModal, setPromptModal] = useState({ isOpen: false, message: '', defaultValue: '', onConfirm: null });

  // Refs chống Race Condition
  const fetchDashboardIdRef = useRef(0);
  const fetchVouchersIdRef = useRef(0);

  const showAlert = (type, message) => {
    setAlert({ isOpen: true, type, message });
  };

  const handleDatePickerChange = (e) => {
    const newDateStr = e.target.value;
    if (!newDateStr) return;
    setSelectedPickerDate(newDateStr);
    setDateRange(getWeekDates(parseLocalDate(newDateStr)));
    setSelectedDate(newDateStr);
  };

  const handlePrevWeek = () => {
    const d = parseLocalDate(selectedPickerDate);
    d.setDate(d.getDate() - 7);
    const newStr = toLocalDateStr(d);
    setSelectedPickerDate(newStr);
    setDateRange(getWeekDates(d));
    setSelectedDate(newStr);
  };

  const handleNextWeek = () => {
    const d = parseLocalDate(selectedPickerDate);
    d.setDate(d.getDate() + 7);
    const newStr = toLocalDateStr(d);
    setSelectedPickerDate(newStr);
    setDateRange(getWeekDates(d));
    setSelectedDate(newStr);
  };

  const handleCurrentWeek = () => {
    const today = new Date();
    const todayString = toLocalDateStr(today);
    setSelectedPickerDate(todayString);
    setDateRange(getWeekDates(today));
    setSelectedDate(todayString);
  };

  const loadDashboardData = async () => {
    const fetchId = ++fetchDashboardIdRef.current;

    setLoadingSummary(true);
    setLoadingChart(true);
    setChartError('');

    try {
      const [resSummary, resToday, resTop, resChart] = await Promise.allSettled([
        adminDashboardApi.getSummary(dateRange.startDate, dateRange.endDate),
        adminDashboardApi.getSummary(todayStr, todayStr),
        adminDashboardApi.getTopProducts(dateRange.startDate, dateRange.endDate),
        adminDashboardApi.getRevenueChart(dateRange.startDate, dateRange.endDate)
      ]);

      if (fetchId !== fetchDashboardIdRef.current) return;

      if (resSummary.status === 'fulfilled') setSummary(extractApiData(resSummary.value, true));
      if (resToday.status === 'fulfilled') setTodaySummary(extractApiData(resToday.value, true));

      if (resTop.status === 'fulfilled') {
        const topData = extractApiData(resTop.value);
        setTopProducts(topData.slice(0, 3));
      }

      setChartData(resChart.status === 'fulfilled' ? extractApiData(resChart.value) : []);
      if (resChart.status === 'rejected') {
        setChartError(getApiErrorMessage(resChart.reason, 'Chưa tải được biểu đồ doanh thu.'));
      }
    } catch (err) {
      if (fetchId === fetchDashboardIdRef.current) {
        setChartError(getApiErrorMessage(err, 'Chưa tải được biểu đồ doanh thu.'));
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
  }, [dateRange]);

  const selectedDayChart = loadingChart ? undefined : chartData.find(({ date }) => date === selectedDate);
  const showVouchers = Boolean(selectedDayChart);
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
  }, [activeStartDate, activeEndDate, showVouchers]);

  const openCreateVoucherModal = () => {
    setEditingVoucherId(null);
    setVoucherForm({ voucherType: 'RECEIPT', title: '', amount: '', note: '' });
    setIsVoucherModalOpen(true);
  };

  const openEditVoucherModal = (v) => {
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
    try {
      const dataToSubmit = {
        ...voucherForm,
        amount: Number(voucherForm.amount),
      };
      if (editingVoucherId) {
        await adminCashVoucherApi.update(editingVoucherId, dataToSubmit);
        showAlert('success', `Cập nhật phiếu #${editingVoucherId} thành công!`);
      } else {
        await adminCashVoucherApi.create(dataToSubmit);
        showAlert('success', `Tạo phiếu ${voucherForm.voucherType === 'RECEIPT' ? 'Thu' : 'Chi'} thành công!`);
      }
      setIsVoucherModalOpen(false);
      setEditingVoucherId(null);
      setVoucherForm({ voucherType: 'RECEIPT', title: '', amount: '', note: '' });
      fetchVouchers();
      loadDashboardData();
    } catch (error) {
      showAlert('error', error?.response?.data?.error || 'Có lỗi xảy ra khi lưu phiếu!');
    }
  };

  const handleApproveVoucher = async (id) => {
    setProcessingVoucherId(id);
    try {
      await adminCashVoucherApi.approve(id);
      showAlert('success', `Đã duyệt phiếu #${id}!`);
      setSelectedVoucher(null);
      fetchVouchers();
      loadDashboardData();
    } catch (error) {
      showAlert('error', error?.response?.data?.error || 'Lỗi khi duyệt phiếu!');
    } finally {
      setProcessingVoucherId(null);
    }
  };

  const handleRejectVoucher = (id) => {
    setPromptModal({
      isOpen: true,
      message: 'Nhập lý do từ chối phiếu này:',
      defaultValue: 'Chứng từ chưa rõ ràng',
      onConfirm: async (reason) => {
        if (!reason) return;
        setProcessingVoucherId(id);
        try {
          await adminCashVoucherApi.reject(id, reason);
          showAlert('success', `Đã từ chối phiếu #${id}!`);
          setSelectedVoucher(null);
          fetchVouchers();
          loadDashboardData();
        } catch (error) {
          showAlert('error', error?.response?.data?.error || 'Lỗi khi từ chối phiếu!');
        } finally {
          setProcessingVoucherId(null);
        }
      }
    });
  };

  const handleDeleteVoucher = (id) => {
    setConfirmModal({
      isOpen: true,
      message: 'Bạn có chắc chắn muốn xóa phiếu này không? Hành động này không thể hoàn tác.',
      onConfirm: async () => {
        setProcessingVoucherId(id);
        try {
          await adminCashVoucherApi.delete(id);
          showAlert('success', 'Đã xóa phiếu thành công!');
          setSelectedVoucher(null);
          fetchVouchers();
          loadDashboardData();
        } catch (error) {
          showAlert('error', error?.response?.data?.error || 'Lỗi khi xóa phiếu!');
        } finally {
          setProcessingVoucherId(null);
        }
      }
    });
  };

  const formatVND = (num) => sharedVnd.format(num || 0);

  const totalItemsSoldInSelectedDay = selectedDayChart?.drinksSold?.reduce((acc, curr) => acc + (curr.totalQuantity || 0), 0) || 0;
  const targetReportDate = selectedDayChart?.date || todayStr;

  return (
    <div className="flex flex-col gap-6 p-4 md:p-6 max-w-7xl mx-auto min-h-screen text-slate-100 font-sans pb-24">

      {/* HEADER BỘ LỌC */}
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-4 bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-lg">
        <div>
          <h1 className="text-xl font-bold text-amber-500 flex items-center gap-2">
            <TrendingUp size={24} /> Báo Cáo Doanh Thu Theo Tuần
          </h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Tuần chọn: <b className="text-amber-400">{formatDateVN(dateRange.startDate)}</b> (Thứ 2) đến <b className="text-amber-400">{formatDateVN(dateRange.endDate)}</b> (Chủ Nhật)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
            <Calendar size={16} className="text-amber-500" />
            <span className="text-xs text-slate-400">Mốc ngày:</span>
            <input
              type="date"
              value={selectedPickerDate}
              onChange={handleDatePickerChange}
              className="bg-transparent text-xs text-amber-400 font-bold outline-none cursor-pointer"
            />
          </div>

          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button onClick={handlePrevWeek} className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition" title="Tuần trước"><ChevronLeft size={18} /></button>
            <button onClick={handleCurrentWeek} className="px-2.5 py-1 bg-amber-500/10 text-amber-400 hover:bg-amber-500 hover:text-slate-950 text-xs font-bold rounded-lg transition">Tuần Này</button>
            <button onClick={handleNextWeek} className="p-1.5 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition" title="Tuần sau"><ChevronRight size={18} /></button>
          </div>
        </div>
      </div>

      {/* 3 Ô TỔNG QUAN */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-amber-500/50 transition">
          <div className="flex justify-between items-start mb-3">
            <div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Doanh Thu Tuần Chọn</p>
              <h3 className="text-2xl font-black text-amber-400 mt-1">{loadingSummary ? <Loader2 className="animate-spin" size={20} /> : formatVND(summary?.netRevenue || summary?.periodRevenue)}</h3>
            </div>
            <div className="p-3 bg-amber-500/10 text-amber-500 rounded-xl border border-amber-500/20"><DollarSign size={24} /></div>
          </div>
          <div className="text-[11px] text-slate-500 flex justify-between pt-2 border-t border-slate-800/80">
            <span>Tổng đơn tuần: <b className="text-slate-300">{summary?.totalOrders || 0}</b></span>
            <span>Mặt: <b className="text-slate-300">{summary?.cashOrders || 0}</b> | PayPal: <b className="text-slate-300">{summary?.paypalOrders || 0}</b></span>
          </div>
        </div>

        {/* Ô DOANH THU HÔM NAY / NGÀY ĐƯỢC CHỌN */}
        <Link
          to={`/admin/revenue-report?date=${targetReportDate}`}
          className="block cursor-pointer"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-emerald-500/50 transition h-full">
            <div className="flex justify-between items-start mb-3">
              <div>
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider group-hover:text-emerald-400 transition">
                  {selectedDayChart ? `Doanh Thu Ngày ${formatDateVN(selectedDayChart.date)}` : 'Doanh Thu Hôm Nay'}
                </p>
                <h3 className="text-2xl font-black text-emerald-400 mt-1">
                  {selectedDayChart
                    ? formatVND(selectedDayChart.totalRevenue)
                    : formatVND(todaySummary?.netRevenue || todaySummary?.periodRevenue)}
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
                  {selectedDayChart ? `${totalItemsSoldInSelectedDay} món` : `${todaySummary?.totalOrders || 0} đơn`}
                </b>
              </span>
              <span className="text-emerald-400 font-bold">Xem chi tiết &rarr;</span>
            </div>
          </div>
        </Link>

        {/* TOP BÁN CHẠY */}
        <Link to="/admin/top-products-report" className="block cursor-pointer">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl relative overflow-hidden group hover:border-purple-500/50 transition flex flex-col justify-between h-full">
            <div>
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs font-bold text-slate-400 uppercase tracking-wider group-hover:text-purple-400 transition">Top 3 Bán Chạy Tuần Này</p>
                <Trophy size={18} className="text-amber-400" />
              </div>
              <div className="space-y-1.5 mb-3">
                {topProducts.length === 0 ? <p className="text-xs text-slate-500 italic">Chưa có dữ liệu trong tuần</p> : (
                  topProducts.map((p, idx) => (
                    <div key={idx} className="flex justify-between items-center text-xs">
                      <span className="text-slate-300 font-medium truncate max-w-[180px]"><b className="text-amber-500 mr-1.5">#{idx + 1}</b>{p.productName}</span>
                      <span className="bg-slate-800 px-2 py-0.5 rounded text-[10px] font-bold text-slate-400">{p.totalQuantity} món</span>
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

      {chartError ? (
        <ActionNotice type="error" message={chartError} transient={false}>
          <button type="button" className="underline" onClick={loadDashboardData}>Tải lại biểu đồ</button>
        </ActionNotice>
      ) : (
        <DashboardRevenueCharts day={selectedDayChart} days={chartData} loading={loadingChart} selectedDate={selectedDate}
          onSelect={setSelectedDate} formatDate={formatDateVN} showComboBreakdown />
      )}

      {/* SỔ QUỸ THU CHI NGAY BÊN DƯỚI CÁC CỘT BIỂU ĐỒ */}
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
                <span className="text-[11px] text-slate-400 font-normal">({vouchers.length} phiếu)</span>
              </h2>

            </div>

            <div className="flex items-center gap-2">
              <Link
                to={`/admin/revenue-report?tab=vouchers&date=${activeStartDate}`}
                className="bg-slate-800 hover:bg-slate-700 text-amber-400 text-xs font-bold px-3 py-2 rounded-xl transition"
              >
                Xem tất cả phiếu thu/chi &rarr;
              </Link>
              <button
                onClick={openCreateVoucherModal}
                className="bg-blue-500 hover:bg-blue-600 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
              >
                <Plus size={14} /> Thêm Phiếu
              </button>
            </div>
          </div>

          <div className="p-3 sm:p-4">
            {loadingVouchers ? <LoadingState tone="dark" message="Đang tải phiếu thu chi…" />
              : <CashVoucherRows vouchers={vouchers} onOpen={setSelectedVoucher} />}
          </div>
        </div>
      )}

      {/* MODAL THÊM / SỬA PHIẾU THU/CHI */}
      {isVoucherModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative">
            <div className="flex justify-between items-center mb-5 border-b border-slate-800 pb-3">
              <h3 className="text-base font-bold text-blue-400 flex items-center gap-2">
                {editingVoucherId ? <><Edit3 size={18} /> Sửa Phiếu #{editingVoucherId}</> : <><Plus size={18} /> Tạo Phiếu Thu/Chi</>}
              </h3>
              <button onClick={() => setIsVoucherModalOpen(false)} className="text-slate-500 hover:text-white bg-slate-800 p-1.5 rounded-lg transition"><X size={16} /></button>
            </div>

            <form onSubmit={handleSaveVoucher} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1.5">Loại Phiếu</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setVoucherForm({ ...voucherForm, voucherType: 'RECEIPT' })}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${voucherForm.voucherType === 'RECEIPT' ? 'bg-emerald-500/10 border-emerald-500 text-emerald-400' : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'}`}
                  >
                    Phiếu THU
                  </button>
                  <button
                    type="button"
                    onClick={() => setVoucherForm({ ...voucherForm, voucherType: 'PAYMENT' })}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${voucherForm.voucherType === 'PAYMENT' ? 'bg-rose-500/10 border-rose-500 text-rose-400' : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-600'}`}
                  >
                    Phiếu CHI
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Tiêu đề / Lý do</label>
                <input required type="text" placeholder="VD: Thu tiền cọc, Chi tiền điện..."
                  value={voucherForm.title} onChange={(e) => setVoucherForm({ ...voucherForm, title: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Số tiền (VNĐ)</label>
                <input required type="number" min="1" placeholder="0"
                  value={voucherForm.amount} onChange={(e) => setVoucherForm({ ...voucherForm, amount: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase mb-1">Ghi chú thêm</label>
                <textarea rows="3" placeholder="Ghi chú chi tiết..."
                  value={voucherForm.note} onChange={(e) => setVoucherForm({ ...voucherForm, note: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 outline-none focus:border-blue-500 resize-none"
                />
              </div>
              <button type="submit" className="w-full bg-blue-500 hover:bg-blue-600 text-white font-bold py-3 rounded-xl text-xs transition mt-2 cursor-pointer">
                {editingVoucherId ? 'Lưu Thay Đổi' : 'Hoàn Tất Tạo Phiếu'}
              </button>
            </form>
          </div>
        </div>
      )}

      <CashVoucherReceipt voucher={selectedVoucher}
        onClose={() => setSelectedVoucher(null)} busy={processingVoucherId != null}
        onApprove={(voucher) => handleApproveVoucher(voucher.id)}
        onReject={(voucher) => handleRejectVoucher(voucher.id)}
        onEdit={openEditVoucherModal}
        onDelete={(voucher) => handleDeleteVoucher(voucher.id)} />

      {/* CONFIRM MODAL (Thay thế window.confirm) */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-[80] animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-2xl max-w-sm w-full">
            <h3 className="text-base font-bold text-slate-200 mb-2">Xác nhận</h3>
            <p className="text-sm text-slate-400 mb-6">{confirmModal.message}</p>
            <div className="flex justify-end gap-3">
              <button onClick={() => setConfirmModal({ isOpen: false, message: '', onConfirm: null })} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition">Hủy</button>
              <button onClick={() => { confirmModal.onConfirm(); setConfirmModal({ isOpen: false, message: '', onConfirm: null }); }} className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-xs font-bold transition">Đồng ý</button>
            </div>
          </div>
        </div>
      )}

      {/* PROMPT MODAL (Thay thế window.prompt) */}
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
              <button onClick={() => setPromptModal({ isOpen: false, message: '', defaultValue: '', onConfirm: null })} className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition">Hủy</button>
              <button onClick={() => {
                const val = document.getElementById('prompt-input').value;
                promptModal.onConfirm(val);
                setPromptModal({ isOpen: false, message: '', defaultValue: '', onConfirm: null });
              }} className="px-4 py-2 bg-blue-500 hover:bg-blue-600 text-white rounded-xl text-xs font-bold transition">Xác nhận</button>
            </div>
          </div>
        </div>
      )}

      {/* ALERT POPUP */}
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}

    </div>
  );
}
