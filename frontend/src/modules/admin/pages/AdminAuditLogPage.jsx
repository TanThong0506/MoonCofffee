import LoadingState from '../../../components/LoadingState';
import { useActionDialog } from '../../../components/ActionDialog';
import { getApiErrorMessage } from '../../../api/apiErrors';
import React, { useEffect, useState } from 'react';
import { Archive, Download, Search, RefreshCw, ChevronLeft, ChevronRight, History } from 'lucide-react';
import auditLogApi from '../../../api/auditLogApi';

const AdminAuditLogPage = () => {
  const ask = useActionDialog();
  const [loadError, setLoadError] = useState('');
  const showNotice = (message) => ask({ title: 'Nhật ký hệ thống', message, notice: true, confirmLabel: 'Đóng' });
  const [logs, setLogs] = useState([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [archives, setArchives] = useState([]);
  const [archiveListing, setArchiveListing] = useState(false);
  const [archiveError, setArchiveError] = useState('');
  const [archiving, setArchiving] = useState(false);
  const [downloading, setDownloading] = useState(null);

  const [filters, setFilters] = useState({
    keyword: '',
    targetTable: '',
    action: '',
    fromDate: '',
    toDate: '',
  });

  const fetchLogs = async (targetPage = page) => {
    try {
      setLoading(true);
    setLoadError('');
      const res = await auditLogApi.getAdminLogs({
        ...filters,
        fromDate: filters.fromDate ? `${filters.fromDate}T00:00:00` : undefined,
        toDate: filters.toDate ? `${filters.toDate}T23:59:59` : undefined,
        page: targetPage,
        size: 20,
      });
      const pageData = res?.data || res || {};
      setLogs(pageData.content || []);
      setHasMore(pageData.hasMore ?? (page + 1 < (pageData.totalPages ?? 0)));
    } catch (err) {
      setLoadError(getApiErrorMessage(err, 'Không thể tải nhật ký hệ thống.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs(page);
  }, [page]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSearch = (e) => {
    e.preventDefault();
    setPage(0);
    fetchLogs(0);
  };

  const handleReset = () => {
    const empty = { keyword: '', targetTable: '', action: '', fromDate: '', toDate: '' };
    setFilters(empty);
    setPage(0);
    setTimeout(() => fetchLogs(0), 0);
  };

  const fetchArchives = async () => {
    setArchiveListing(true);
    setArchiveError('');
    try {
      setArchives(await auditLogApi.listArchives());
    } catch (error) {
      setArchiveError(getApiErrorMessage(error, 'Không thể tải danh sách tệp nhật ký.'));
    } finally {
      setArchiveListing(false);
    }
  };

  const handleArchive = async () => {
    const daysInput = await ask({
      title: 'Lưu trữ nhật ký hệ thống',
      message: 'Các bản ghi cũ hơn số ngày giữ lại sẽ được chuyển từ MySQL sang kho JSON trên Cloudinary.',
      field: 'Số ngày giữ lại', type: 'number', min: 1, required: true, initialValue: '30',
      confirmLabel: 'Lưu trữ',
    });
    if (!daysInput) return;
    const days = Number(daysInput);
    if (!Number.isInteger(days) || days < 1) {
      showNotice('Số ngày giữ lại phải là số nguyên từ 1 trở lên.');
      return;
    }
    try {
      setArchiving(true);
      const res = await auditLogApi.archiveOldLogs(days);
      showNotice(res?.message || (typeof res === 'string' ? res : 'Đã lưu trữ nhật ký.'));
      setPage(0);
      await Promise.all([fetchLogs(0), fetchArchives()]);
    } catch (err) {
      showNotice(getApiErrorMessage(err, 'Không thể lưu trữ nhật ký.'));
    } finally {
      setArchiving(false);
    }
  };

  const handleDownload = async (name) => {
    setDownloading(name);
    try {
      const archiveFile = await auditLogApi.getArchive(name);
      const url = URL.createObjectURL(archiveFile);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      showNotice(getApiErrorMessage(error, 'Không thể tải tệp nhật ký.'));
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div className="space-y-6">
      {loadError && <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200">{loadError}</p>}
      {/* HEADER BAR */}
      <div className="flex flex-wrap justify-between items-center gap-4 bg-slate-950/50 border border-slate-800/80 p-5 rounded-2xl">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
            <History size={22} />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-100">Tra cứu Nhật ký Hoạt động</h1>
          </div>
        </div>

        <button
          type="button"
          onClick={handleArchive}
          disabled={archiving}
          className="flex items-center gap-2 px-4 py-2.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 text-sm font-semibold rounded-xl transition disabled:opacity-60"
        >
          <Archive size={16} /> {archiving ? 'Đang lưu trữ…' : 'Lưu trữ nhật ký cũ'}
        </button>
      </div>

      <details className="rounded-2xl border border-slate-800/80 bg-slate-950/50 px-5 py-4"
        onToggle={(event) => { if (event.currentTarget.open) void fetchArchives(); }}>
        <summary className="cursor-pointer text-sm font-semibold text-slate-200">Kho nhật ký JSON</summary>
        {archiveListing ? (
          <LoadingState tone="dark" message="Đang tải danh sách tệp…" />
        ) : archiveError ? (
          <p role="alert" className="mt-3 text-sm text-rose-200">{archiveError}</p>
        ) : archives.length === 0 ? (
          <p className="mt-3 text-sm text-slate-400">Chưa có tệp nhật ký lưu trữ.</p>
        ) : (
          <ul className="mt-3 max-h-64 divide-y divide-slate-800 overflow-y-auto">
            {archives.map((name) => (
              <li key={name} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="break-all text-sm text-slate-300">{name}</span>
                <button type="button" disabled={Boolean(downloading)} onClick={() => handleDownload(name)}
                  className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-amber-300 hover:bg-amber-500/10 disabled:opacity-60">
                  <Download size={15} /> {downloading === name ? 'Đang tải…' : 'Tải JSON'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </details>

      {/* BỘ LỌC */}
      <form
        onSubmit={handleSearch}
        className="grid grid-cols-1 md:grid-cols-6 gap-3 bg-slate-950/50 p-4 rounded-2xl border border-slate-800/80"
      >
        <input
          type="text"
          placeholder="Tìm theo nội dung thao tác..."
          value={filters.keyword}
          onChange={(e) => setFilters({ ...filters, keyword: e.target.value })}
          className="bg-slate-900 border border-slate-700/80 rounded-xl px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 md:col-span-2"
        />

        <select
          value={filters.targetTable}
          onChange={(e) => setFilters({ ...filters, targetTable: e.target.value })}
          className="bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-amber-500"
        >
          <option value="">-- Tất cả phân hệ --</option>
          <option value="bookings">Đặt bàn (bookings)</option>
          <option value="order_details">Đơn hàng (order_details)</option>
          <option value="feedbacks">Đánh giá (feedbacks)</option>
          <option value="attendances">Chấm công (attendances)</option>
          <option value="cash_vouchers">Phiếu thu/chi (cash_vouchers)</option>
          <option value="users">Tài khoản (users)</option>
          <option value="vouchers">Voucher</option>
          <option value="combos">Combo</option>
          <option value="membership_ranks">Hạng thành viên</option>
        </select>

        <input
          type="date"
          value={filters.fromDate}
          onChange={(e) => setFilters({ ...filters, fromDate: e.target.value })}
          className="bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-amber-500"
        />

        <input
          type="date"
          value={filters.toDate}
          onChange={(e) => setFilters({ ...filters, toDate: e.target.value })}
          className="bg-slate-900 border border-slate-700/80 rounded-xl px-3 py-2.5 text-sm text-slate-200 focus:outline-none focus:border-amber-500"
        />

        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-xl px-4 py-2.5 text-sm transition cursor-pointer"
          >
            <Search size={16} /> Lọc
          </button>
          <button
            type="button"
            onClick={handleReset}
            title="Đặt lại bộ lọc"
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl transition cursor-pointer"
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </form>

      {/* BẢNG DỮ LIỆU */}
      <div className="bg-slate-950/50 rounded-2xl border border-slate-800/80 overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="bg-slate-900/90 text-slate-400 uppercase text-xs border-b border-slate-800">
            <tr>
              <th className="px-4 py-3.5">Thời gian</th>
              <th className="px-4 py-3.5">Hành động</th>
              <th className="px-4 py-3.5">Phân hệ</th>
              <th className="px-4 py-3.5">Chi tiết thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {loading ? (
              <tr>
                <td colSpan="4" className="p-4 sm:p-5"><LoadingState tone="dark" message="Đang tải nhật ký hoạt động…" /></td>
              </tr>
            ) : logs.length === 0 ? (
              <tr>
                <td colSpan="4" className="p-8 text-center text-slate-500">
                  Không tìm thấy bản ghi nhật ký nào.
                </td>
              </tr>
            ) : (
              logs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-800/30 transition">
                  <td className="px-4 py-3.5 whitespace-nowrap text-slate-400 text-xs">
                    {log.createdAt ? new Date(log.createdAt).toLocaleString('vi-VN') : ''}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-400 font-mono text-xs">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-slate-300 text-xs font-medium">
                    {log.targetTable} {log.targetId ? `#${log.targetId}` : ''}
                  </td>
                  <td className="px-4 py-3.5 text-slate-200">
                    {log.description || log.message || log.details}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* PHÂN TRANG */}
      {(page > 0 || hasMore) && (
        <div className="flex justify-end items-center gap-3">
          <button
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
            className="flex items-center gap-1 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-sm disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft size={16} /> Trước
          </button>
          <span className="text-sm text-slate-400">
            Trang <strong className="text-slate-100">{page + 1}</strong>
          </span>
          <button
            disabled={!hasMore}
            onClick={() => setPage((p) => p + 1)}
            className="flex items-center gap-1 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-sm disabled:opacity-40 cursor-pointer"
          >
            Sau <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
};

export default AdminAuditLogPage;
