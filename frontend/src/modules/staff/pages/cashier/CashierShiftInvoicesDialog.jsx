import ActionNotice from '../../../../components/ActionNotice';
import { vnd as sharedVnd } from '../../../../utils/money';
import LoadingState from '../../../../components/LoadingState';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ReceiptText, X } from 'lucide-react';
import { staffInvoiceApi } from '../../../../api/staff/staffInvoiceApi';
import { getApiErrorMessage } from '../../../../api/apiErrors';
import StaffInvoiceDialog from '../shared/StaffInvoiceDialog';
import { formatTimeShort, isPaidStatus } from './cashierUtils';

const money = sharedVnd;
const methodName = { CASH: 'Tiền mặt', PAYPAL: 'PayPal' };

export default function CashierShiftInvoicesDialog({ onClose, onFinish, finishing = false }) {
  const dialog = useRef(null);
  const titleId = useId();
  const active = useRef(true);
  const viewedShift = useRef(null);
  const [shift, setShift] = useState(null);
  const [method, setMethod] = useState('');
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [opening, setOpening] = useState(false);
  const requestInFlight = useRef(false);

  useEffect(() => {
    active.current = true;
    const element = dialog.current;
    element.showModal();
    const refresh = async () => {
      if (requestInFlight.current) return;
      requestInFlight.current = true;
      try {
        const data = await staffInvoiceApi.getCurrentShiftInvoices();
        if (active.current) {
          if (viewedShift.current?.openedAt !== data.openedAt) setInvoice(null);
          viewedShift.current = data;
          setShift(data);
          setError('');
        }
      } catch (err) {
        if (active.current) {
          viewedShift.current = null;
          setShift(null);
          setInvoice(null);
          setError(getApiErrorMessage(err, 'Không tải được hóa đơn trong ca.'));
        }
      } finally {
        requestInFlight.current = false;
        if (active.current) setLoading(false);
      }
    };
    refresh();
    const interval = setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    return () => {
      active.current = false;
      clearInterval(interval);
      window.removeEventListener('focus', refresh);
      element.close();
    };
  }, []);

  const close = () => {
    if (finishing) return;
    dialog.current.close();
    onClose();
  };

  const openInvoice = async (bill) => {
    const openedAt = viewedShift.current?.openedAt;
    setOpening(true);
    setError('');
    try {
      const detail = await staffInvoiceApi.getInvoice(bill.orderId, null, bill.source);
      if (!isPaidStatus(detail?.paymentStatus)) throw new Error('Đơn này chưa thanh toán đầy đủ.');
      if (active.current && viewedShift.current?.openedAt === openedAt) setInvoice(detail);
    } catch (err) {
      if (active.current) {
        setError(getApiErrorMessage(err, 'Không tải được chi tiết hóa đơn.'));
        if (err?.response?.status === 403) {
          viewedShift.current = null;
          setShift(null);
          setInvoice(null);
        }
      }
    } finally {
      if (active.current) setOpening(false);
    }
  };

  const invoices = (shift?.invoices ?? []).filter((bill) =>
    isPaidStatus(bill.paymentStatus) && (!method || bill.paymentMethod === method));
  const selectClass = 'min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800';

  return <>
    {createPortal(
      <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); close(); }}
        className="workspace-theme m-auto w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden rounded-2xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60">
        <div className="flex max-h-[calc(100dvh-1.5rem)] flex-col sm:max-h-[88dvh]">
          <header className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-3">
              <ReceiptText size={21} className="shrink-0 text-emerald-700" aria-hidden="true" />
              <div>
                <h2 id={titleId} className="font-bold">Hóa đơn trong ca</h2>
                {shift && <p className="text-xs text-slate-600">
                  {shift.shiftName || 'Ca đang mở'} · Từ {formatTimeShort(shift.openedAt)}
                  {shift.asOf && ` đến ${formatTimeShort(shift.asOf)}`}
                </p>}
              </div>
            </div>
            <button type="button" aria-label="Đóng danh sách hóa đơn" disabled={finishing} onClick={close}
              className="grid size-9 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100"><X size={18} /></button>
          </header>

          {shift && <div className="flex flex-wrap gap-2 border-b border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
            <select aria-label="Phương thức thanh toán" className={selectClass} value={method} onChange={(event) => setMethod(event.target.value)}>
              <option value="">Mọi phương thức</option><option value="CASH">Tiền mặt</option><option value="PAYPAL">PayPal</option>
            </select>
          </div>}

          <div className="min-h-0 space-y-2 overflow-y-auto overscroll-contain p-4 sm:px-5">
            {loading && <LoadingState tone="cashier" message="Đang tải hóa đơn trong ca…" />}
            {error && <ActionNotice type="error" message={error} transient={false} />}
            {shift && invoices.length === 0 && <p className="py-6 text-center text-sm text-slate-600">Chưa có hóa đơn phù hợp trong ca.</p>}
            {invoices.map((bill) => (
              <article key={`${bill.source}-${bill.orderId}`} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                <div className="min-w-0">
                  <p className="text-sm font-bold">Hóa đơn #{bill.orderId} · {bill.tableName || 'Mang về'}</p>
                  <p className="text-xs text-slate-600">
                    {[formatTimeShort(bill.paymentTime ?? bill.startTime), bill.customerName || 'Khách vãng lai',
                      methodName[bill.paymentMethod] || 'Chưa chọn phương thức'].filter(Boolean).join(' · ')}
                  </p>
                  <p className="text-xs font-semibold text-emerald-700">
                    {bill.paymentStatus === 'PAID_ADVANCE' ? 'Đã trả trước' : 'Đã thanh toán'}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold tabular-nums">{money.format(bill.finalAmount ?? bill.totalAmount ?? 0)}</span>
                  <button type="button" disabled={opening || finishing} onClick={() => openInvoice(bill)}
                    className="min-h-10 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50">Xem / In hóa đơn</button>
                </div>
              </article>
            ))}
          </div>

          {onFinish && <footer className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3 sm:px-5">
            <button aria-label="Quay lại ca làm" type="button" disabled={finishing} onClick={close} className="min-h-11 rounded-xl border border-slate-200 px-4 text-sm font-semibold"><ChevronLeft size={20} aria-hidden="true" /></button>
            <button type="button" disabled={loading || finishing || opening}
              onClick={() => onFinish(shift?.scheduleId)} className="min-h-11 rounded-xl bg-rose-700 px-4 text-sm font-bold text-white disabled:opacity-50">
              {finishing ? 'Đang kết ca…' : 'Xác nhận kết ca'}
            </button>
          </footer>}
        </div>
      </dialog>,
      document.body
    )}
    <StaffInvoiceDialog invoice={invoice} onClose={() => setInvoice(null)} theme="light" />
  </>;
}
