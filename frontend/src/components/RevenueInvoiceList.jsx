import { useEffect, useId, useRef, useState } from 'react';
import { ReceiptText, Search } from 'lucide-react';
import { adminDashboardApi } from '../api/admin/adminDashboardApi';
import { getApiErrorMessage } from '../api/apiErrors';
import StaffInvoiceDialog from '../modules/staff/pages/shared/StaffInvoiceDialog';
import { useActionDialog } from './ActionDialog';
import ActionNotice from './ActionNotice';
import LoadingState from './LoadingState';

const control = 'min-h-10 rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm font-semibold outline-amber-400 hover:bg-slate-800 disabled:opacity-50';
const field = 'min-h-10 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm outline-amber-400';
const statusLabels = {
  PAID: 'Đã thanh toán', PAID_ADVANCE: 'Đã trả trước', PARTIALLY_PAID: 'Trả một phần', UNPAID: 'Chưa thanh toán',
};
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
});
const formatDateTime = (value) => {
  if (!value) return 'Chưa có thời gian';
  const date = new Date(/^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(value) ? `${value}+07:00` : value);
  return Number.isNaN(date.getTime()) ? 'Chưa có thời gian' : dateTime.format(date);
};

function RevenueInvoiceDetail({ invoice, close, canUpdate, canDelete, onChanged }) {
  const ask = useActionDialog();
  const [detail, setDetail] = useState(invoice);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);
  const actionInProgress = useRef(false);
  const reasonField = useRef(null);

  useEffect(() => {
    if (editing) reasonField.current?.focus();
  }, [editing]);

  async function save(event) {
    event.preventDefault();
    if (!canUpdate || actionInProgress.current) return;
    const fields = new FormData(event.currentTarget);
    const reason = fields.get('reason').trim();
    if (!reason) {
      setNotice({ type: 'error', message: 'Vui lòng nhập lý do chỉnh sửa.' });
      return;
    }
    actionInProgress.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const paymentMethod = fields.get('paymentMethod');
      const response = await adminDashboardApi.updateInvoice(detail.id, {
        ...(paymentMethod && { paymentMethod }), note: fields.get('note').trim(), reason,
      });
      setDetail(response?.data ?? response);
      setEditing(false);
      setNotice({ type: 'success', message: 'Đã lưu chỉnh sửa hóa đơn.' });
      onChanged?.();
    } catch (error) {
      setNotice({ type: 'error', message: getApiErrorMessage(error, 'Chưa cập nhật được hóa đơn.') });
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  }

  async function remove() {
    if (!canDelete || actionInProgress.current) return;
    actionInProgress.current = true;
    setBusy(true);
    try {
      const reason = await ask({
        title: `Xóa hóa đơn #${detail.id}`, message: 'Hóa đơn sẽ bị xóa vĩnh viễn. Lý do được lưu vào nhật ký hoạt động.',
        field: 'Lý do xóa', required: true, multiline: true, maxLength: 250, danger: true, confirmLabel: 'Xóa hóa đơn',
      });
      if (!reason) return;
      await adminDashboardApi.deleteInvoice(detail.id, reason);
      close();
      onChanged?.();
      void ask({ notice: true, type: 'success', message: `Đã xóa hóa đơn #${detail.id}.` });
    } catch (error) {
      setNotice({ type: 'error', message: getApiErrorMessage(error, 'Chưa xóa được hóa đơn.') });
    } finally {
      actionInProgress.current = false;
      setBusy(false);
    }
  }

  const actions = (canUpdate || canDelete) && <>
    {canDelete && <button type="button" className={`${control} text-rose-500`} disabled={busy || editing} onClick={remove}>Xóa</button>}
    {canUpdate && !editing && <button type="button" className={control} disabled={busy}
      onClick={() => { setNotice(null); setEditing(true); }}>Sửa</button>}
  </>;
  return <StaffInvoiceDialog invoice={{ ...detail, orderId: detail.id }} onClose={close}
    footerActions={actions} extraActions={(notice || (canUpdate && editing)) && <div className="space-y-2">
      {notice && <ActionNotice {...notice} noticeKey={notice} transient={notice.type === 'success'} />}
      {canUpdate && editing && <form onSubmit={save} className="space-y-3 rounded-xl border border-slate-800 p-3">
        <h3 className="font-bold">Sửa hóa đơn</h3>
        <label className="grid gap-1 text-sm">Phương thức thanh toán
          <select name="paymentMethod" className={field} defaultValue={detail.paymentMethod ?? ''}>
            {!detail.paymentMethod && <option value="">Chưa ghi nhận</option>}
            <option value="CASH">Tiền mặt</option><option value="PAYPAL">PayPal</option>
          </select>
        </label>
        <label className="grid gap-1 text-sm">Ghi chú
          <textarea name="note" className={field} defaultValue={detail.note ?? ''} rows={2} />
        </label>
        <label className="grid gap-1 text-sm">Lý do chỉnh sửa
          <textarea ref={reasonField} name="reason" className={field} required maxLength={250} rows={2} />
        </label>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" className={control} disabled={busy} onClick={() => { setEditing(false); setNotice(null); }}>Hủy</button>
          <button type="submit" disabled={busy} className="min-h-10 rounded-lg bg-amber-400 px-3 text-sm font-bold text-slate-950 disabled:opacity-50">
            {busy ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        </div>
      </form>}
    </div>} />;
}

export default function RevenueInvoiceList({
  invoices, title = 'Hóa đơn đã thanh toán', loading = false, canUpdate = false, canDelete = false,
  actions, onChanged, focusOnMount = false,
}) {
  const listTitle = useId();
  const section = useRef(null);
  const request = useRef(null);
  const [filter, setFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const searchable = search.trim().toLocaleLowerCase('vi-VN').replace(/^#/, '');
  const rows = invoices.filter((invoice) =>
    (filter === 'ALL' || invoice.paymentMethod === filter) &&
    (!searchable || [invoice.id, invoice.customerName, invoice.tableName, invoice.cashierName, invoice.waiterName]
      .some((value) => String(value ?? '').toLocaleLowerCase('vi-VN').includes(searchable))));

  useEffect(() => {
    if (focusOnMount) {
      section.current?.focus({ preventScroll: true });
      section.current?.scrollIntoView({ block: 'start' });
    }
    return () => request.current?.abort();
  }, [focusOnMount]);

  const open = async (id) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setSelected(id);
    setDetail(null);
    setError('');
    try {
      const response = await adminDashboardApi.getInvoiceDetail(id, controller.signal);
      const invoice = response?.data ?? response;
      if (!controller.signal.aborted) setDetail(invoice);
    } catch (failure) {
      if (!controller.signal.aborted) setError(getApiErrorMessage(failure, 'Chưa mở được hóa đơn.'));
    } finally {
      if (!controller.signal.aborted) setSelected(null);
    }
  };

  return <section ref={section} tabIndex={-1} aria-labelledby={listTitle}
    className="min-w-0 scroll-mt-4 rounded-2xl border border-slate-800 bg-slate-900 p-3 focus:outline-none sm:p-5">
    <header className="flex flex-wrap items-center justify-between gap-3 pb-3">
      <h2 id={listTitle} className="flex flex-wrap items-center gap-2 font-bold">
        <ReceiptText size={18} aria-hidden="true" className="text-amber-400" /> {title}
        <span className="text-xs font-normal text-slate-400">{rows.length.toLocaleString('vi-VN')} hóa đơn</span>
      </h2>
      {actions}
    </header>
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <label className="relative min-w-36 flex-1 sm:max-w-72">
        <Search size={16} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input type="search" aria-label="Tìm hóa đơn" placeholder="Tìm mã hóa đơn, khách hoặc bàn" value={search}
          onChange={(event) => setSearch(event.target.value)} className={`${field} pl-9`} />
      </label>
      <select aria-label="Lọc phương thức thanh toán" value={filter} onChange={(event) => setFilter(event.target.value)} className={control}>
        <option value="ALL">Mọi phương thức</option><option value="CASH">Tiền mặt</option><option value="PAYPAL">PayPal</option>
      </select>
    </div>
    {error && <ActionNotice type="error" message={error} noticeKey={error} />}
    {selected != null && <p role="status" className="sr-only">Đang mở hóa đơn #{selected}.</p>}
    {loading && !invoices.length ? <LoadingState message="Đang tải hóa đơn…" variant="rows" tone="dark" />
      : rows.length ? <div role="region" tabIndex={0} aria-label="Danh sách hóa đơn có thể cuộn"
        className="max-h-[min(60dvh,38rem)] overflow-y-auto overscroll-contain rounded-xl border border-slate-800 bg-slate-950 [scrollbar-width:none] focus-visible:outline-amber-400">
        <ul className="divide-y divide-slate-800">
          {rows.map((invoice) => {
            const time = invoice.paidAt ?? invoice.paymentTime ?? invoice.startTime;
            const paid = invoice.paymentStatus === 'PAID' || invoice.paymentStatus === 'PAID_ADVANCE';
            return <li key={invoice.id}>
              <button type="button" aria-busy={selected === invoice.id} onClick={() => open(invoice.id)}
                className="grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 px-3 py-3 text-left transition-colors hover:bg-slate-800 focus-visible:outline-offset-[-2px] focus-visible:outline-amber-400 sm:grid-cols-[1fr_1fr_auto] sm:px-4">
                <strong className="text-sm">Hóa đơn #{invoice.id}</strong>
                <time dateTime={time} className="col-start-1 row-start-2 text-xs tabular-nums text-slate-400 sm:col-start-auto sm:row-start-auto sm:text-sm">
                  {formatDateTime(time)}
                </time>
                <span className={`col-start-2 row-span-2 row-start-1 rounded-full px-2.5 py-1 text-xs font-semibold sm:col-start-auto sm:row-span-1 sm:row-start-auto ${paid
                  ? 'bg-emerald-500/10 text-emerald-400' : 'bg-amber-500/10 text-amber-400'}`}>
                  {statusLabels[invoice.paymentStatus] ?? 'Chưa ghi nhận'}
                </span>
              </button>
            </li>;
          })}
        </ul>
      </div> : <p className="py-4 text-sm text-slate-400">Không có hóa đơn phù hợp với bộ lọc.</p>}
    {detail && <RevenueInvoiceDetail key={detail.id} invoice={detail} close={() => setDetail(null)}
      canUpdate={canUpdate} canDelete={canDelete} onChanged={onChanged} />}
  </section>;
}
