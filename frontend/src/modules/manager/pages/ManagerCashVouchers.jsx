import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, Wallet } from 'lucide-react';
import { adminCashVoucherApi } from '../../../api/admin/adminCashVoucherApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { useLiveRefresh } from '../../../api/useLiveRefresh';
import { useActionDialog } from '../../../components/ActionDialog';
import ActionNotice from '../../../components/ActionNotice';
import LoadingState from '../../../components/LoadingState';
import { formatVND } from '../../../utils/money';
import CashVoucherReceipt, { CashVoucherRows } from '../../../components/CashVoucherReceipt';

const action = 'min-h-10 rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm font-semibold hover:bg-slate-800 aria-pressed:bg-amber-400 aria-pressed:text-slate-950 disabled:opacity-50';
const input = 'min-h-10 min-w-0 rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm font-normal';

export default function ManagerCashVouchers({ start, end, canView, canCreate, canApprove, canEdit, canDelete, showRange }) {
  const ask = useActionDialog();
  const request = useRef(null);
  const reviewing = useRef(false);
  const [result, setResult] = useState({ rows: null, error: '' });
  const [pendingOnly, setPendingOnly] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const submitting = useRef(false);

  const load = useCallback(async () => {
    if (!canView) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    try {
      const response = await adminCashVoucherApi.getAll({ startDate: start, endDate: end, signal: controller.signal });
      if (controller.signal.aborted) return;
      const rows = response?.data ?? response;
      if (!Array.isArray(rows)) throw new Error('Dữ liệu phiếu thu chi chưa hợp lệ.');
      setResult({ rows, error: '' });
    } catch (error) {
      if (!controller.signal.aborted) setResult({ rows: null, error: getApiErrorMessage(error, 'Chưa tải được phiếu thu chi.') });
    }
  }, [canView, start, end]);

  useEffect(() => {
    void load();
    return () => request.current?.abort();
  }, [load]);
  useLiveRefresh(load, { enabled: canView && busyId == null, intervalMs: 30000 });

  const saveVoucher = async (event) => {
    event.preventDefault();
    if (!(editing ? canEdit : canCreate) || submitting.current) return;
    const data = new FormData(event.currentTarget);
    const title = data.get('title').trim();
    const amountText = data.get('amount');
    const amount = Number(amountText);
    const validAmount = editing ? /^\d{1,13}(?:\.\d{1,2})?$/.test(amountText) : Number.isSafeInteger(amount);
    const receipt = data.get('receiptImage');
    if (!title || !validAmount || amount <= 0) {
      setFormError(editing ? 'Nhập nội dung và số tiền hợp lệ lớn hơn 0.' : 'Nhập nội dung và số tiền nguyên lớn hơn 0.');
      return;
    }
    if (receipt?.size > 5 * 1024 * 1024) {
      setFormError('Ảnh chứng từ tối đa 5 MB.');
      return;
    }
    submitting.current = true;
    setSaving(true);
    setFormError('');
    try {
      const payload = { voucherType: data.get('voucherType'), title, amount, note: data.get('note').trim() };
      const image = receipt?.size ? receipt : undefined;
      const response = editing
        ? await adminCashVoucherApi.update(editing.id, payload, image)
        : await adminCashVoucherApi.create(payload, image);
      const voucher = response?.data ?? response;
      setFormOpen(false);
      setEditing(null);
      void ask({ notice: true, type: 'success', message: editing ? 'Đã cập nhật phiếu.' : voucher.status === 'PENDING'
        ? 'Đã lập phiếu và gửi chờ duyệt.' : 'Đã lập và duyệt phiếu.' });
      if (!editing && showRange) showRange();
      else await load();
    } catch (error) {
      setFormError(getApiErrorMessage(error, 'Chưa lưu được phiếu thu chi.'));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const deleteVoucher = async (voucher) => {
    if (!canDelete || reviewing.current) return;
    reviewing.current = true;
    setBusyId(voucher.id);
    try {
      if (!(await ask({ title: `Xóa phiếu #${voucher.id}`, message: voucher.title, confirmLabel: 'Xóa phiếu', danger: true }))) return;
      await adminCashVoucherApi.delete(voucher.id);
      void ask({ notice: true, type: 'success', message: `Đã xóa phiếu #${voucher.id}.` });
      await load();
    } catch (error) {
      void ask({ notice: true, type: 'error', message: getApiErrorMessage(error, 'Chưa xóa được phiếu thu chi.') });
    } finally {
      reviewing.current = false;
      setBusyId(null);
    }
  };

  const review = async (voucher, reject) => {
    if (!canApprove || voucher.status !== 'PENDING' || reviewing.current) return;
    reviewing.current = true;
    setBusyId(voucher.id);
    const label = reject ? 'Từ chối' : 'Duyệt';
    try {
      const response = await ask({ title: `${label} phiếu #${voucher.id}`, message: `${voucher.title} · ${formatVND(voucher.amount)}`,
        confirmLabel: label, ...(reject && { field: 'Lý do từ chối', multiline: true, required: true, maxLength: 500, danger: true }) });
      if (!response) return;
      if (reject) await adminCashVoucherApi.reject(voucher.id, response);
      else await adminCashVoucherApi.approve(voucher.id);
      void ask({ notice: true, type: 'success', message: `Đã ${label.toLowerCase()} phiếu #${voucher.id}.` });
      await load();
    } catch (error) {
      void ask({ notice: true, type: 'error', message: getApiErrorMessage(error, 'Chưa xử lý được phiếu.') });
      await load();
    } finally {
      reviewing.current = false;
      setBusyId(null);
    }
  };

  const pending = result.rows?.filter((row) => row.status === 'PENDING') ?? [];
  const rows = pendingOnly ? pending : result.rows;
  const selected = result.rows?.find((voucher) => voucher.id === selectedId);

  return <section className="min-w-0 space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5" aria-labelledby="manager-cash-vouchers-title">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="manager-cash-vouchers-title" className="flex items-center gap-2 font-bold"><Wallet size={18} aria-hidden="true" className="text-amber-400" /> Phiếu thu chi</h2>
      <div className="flex flex-wrap gap-2">
        {showRange && canView && <button type="button" className={action} onClick={showRange}>Xem cả khoảng</button>}
        {canCreate && !formOpen && <button type="button" className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-amber-400 px-3 text-sm font-bold text-slate-950"
          onClick={() => { setEditing(null); setFormError(''); setFormOpen(true); }}><Plus size={16} /> Lập phiếu</button>}
      </div>
    </div>
    {(editing ? canEdit : canCreate) && formOpen && <form key={editing?.id ?? 'new'} onSubmit={saveVoucher} className="space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-3 sm:p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-semibold">Loại phiếu
          <select name="voucherType" className={input} defaultValue={editing?.voucherType ?? 'RECEIPT'}><option value="RECEIPT">Phiếu thu</option><option value="PAYMENT">Phiếu chi</option></select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Số tiền (VND)
          <input name="amount" className={input} type="number" inputMode={editing ? 'decimal' : 'numeric'}
            min={editing ? '0.01' : '1'} step={editing ? '0.01' : '1'} defaultValue={editing?.amount} required />
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Nội dung
          <input name="title" className={input} maxLength={255} defaultValue={editing?.title} required />
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Ghi chú
          <textarea name="note" className={input} defaultValue={editing?.note} rows={2} />
        </label>
        <label className="grid gap-1 text-sm font-semibold sm:col-span-2">Ảnh chứng từ
          <input name="receiptImage" className={input} type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
      </div>
      {formError && <p role="alert" className="text-sm text-rose-500">{formError}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className="min-h-10 rounded-lg bg-amber-400 px-3 text-sm font-bold text-slate-950 disabled:opacity-50">
          {saving ? 'Đang lưu…' : editing ? 'Lưu thay đổi' : canApprove ? 'Lập và duyệt phiếu' : 'Gửi chờ duyệt'}
        </button>
        <button type="button" disabled={saving} className={action} onClick={() => setFormOpen(false)}>Hủy</button>
      </div>
    </form>}
    {canView && (result.error ? <ActionNotice type="error" message={result.error} transient={false}>
      <button type="button" className="underline" onClick={load}>Thử lại</button>
    </ActionNotice> : !result.rows ? <LoadingState message="Đang tải phiếu thu chi…" variant="rows" tone="dark" /> : <>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc trạng thái phiếu">
        <button type="button" className={action} aria-pressed={!pendingOnly} onClick={() => setPendingOnly(false)}>Tất cả ({result.rows.length})</button>
        <button type="button" className={action} aria-pressed={pendingOnly} onClick={() => setPendingOnly(true)}>Chờ duyệt ({pending.length})</button>
      </div>
      <CashVoucherRows vouchers={rows} onOpen={(voucher) => setSelectedId(voucher.id)} />
      <CashVoucherReceipt voucher={selected} onClose={() => setSelectedId(null)} busy={busyId != null}
        onApprove={canApprove ? (voucher) => review(voucher, false) : undefined}
        onReject={canApprove ? (voucher) => review(voucher, true) : undefined}
        onEdit={canEdit ? (voucher) => { setEditing(voucher); setFormError(''); setFormOpen(true); } : undefined}
        onDelete={canDelete ? deleteVoucher : undefined} />
    </>)}
  </section>;
}
