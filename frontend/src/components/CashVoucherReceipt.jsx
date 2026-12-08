import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Printer, ReceiptText, X } from 'lucide-react';
import { STORE_NAME } from '../config/storeBrand';
import { formatVND } from '../utils/money';
import BrandMark from './BrandMark';
import MediaImage from './MediaImage';
import '../modules/staff/pages/shared/staffInvoiceDialog.css';

const types = { RECEIPT: 'Phiếu thu', PAYMENT: 'Phiếu chi' };
const statuses = {
  APPROVED: ['Đã duyệt', 'bg-emerald-500/10 text-emerald-600'],
  PENDING: ['Chờ duyệt', 'bg-amber-500/10 text-amber-700'],
  REJECTED: ['Đã từ chối', 'bg-rose-500/10 text-rose-600'],
};
const dates = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const action = 'min-h-10 rounded-lg border border-slate-800 px-3 text-sm font-semibold hover:bg-slate-800 disabled:opacity-50';

function formatDate(value) {
  if (!value) return '—';
  const date = new Date(/^\d{4}-\d{2}-\d{2}T[\d:.]+$/.test(value) ? `${value}+07:00` : value);
  return Number.isNaN(date.getTime()) ? '—' : dates.format(date);
}

function VoucherStatus({ status }) {
  const [label, color] = statuses[status] ?? ['Chưa ghi nhận', 'bg-slate-500/10 text-slate-500'];
  return <span className={`w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>{label}</span>;
}

export function CashVoucherRows({ vouchers, onOpen, light = false }) {
  if (!vouchers.length) return <p className="py-4 text-sm text-slate-500">Không có phiếu thu chi phù hợp.</p>;
  return <div role="region" tabIndex={0} aria-label="Danh sách phiếu thu chi có thể cuộn"
    className={`max-h-[min(60dvh,38rem)] overflow-y-auto overscroll-contain rounded-xl border [scrollbar-width:none] ${light ? 'border-slate-200 bg-white' : 'border-slate-800 bg-slate-950'}`}>
    <ul className={`divide-y ${light ? 'divide-slate-200' : 'divide-slate-800'}`}>
      {vouchers.map((voucher) => <li key={voucher.id}>
        <button type="button" onClick={() => onOpen(voucher)}
          className={`grid w-full min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 text-left transition-colors focus-visible:outline-amber-400 sm:grid-cols-[minmax(0,1fr)_1fr_auto] sm:px-4 ${light ? 'hover:bg-slate-50' : 'hover:bg-slate-800'}`}>
          <strong className="text-sm">{types[voucher.voucherType] ?? 'Phiếu'} #{voucher.id}</strong>
          <time dateTime={voucher.createdAt} className="col-start-1 row-start-2 text-xs tabular-nums text-slate-500 sm:col-start-auto sm:row-start-auto">
            {formatDate(voucher.createdAt)}
          </time>
          <span className="col-start-2 row-span-2 row-start-1 sm:col-start-auto sm:row-span-1 sm:row-start-auto">
            <VoucherStatus status={voucher.status} />
          </span>
        </button>
      </li>)}
    </ul>
  </div>;
}

export default function CashVoucherReceipt({
  voucher, onClose, onApprove, onReject, onEdit, onDelete, busy = false,
}) {
  const dialog = useRef(null);
  const heading = useId();
  const open = Boolean(voucher);
  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => element.close();
  }, [open]);

  if (!voucher) return null;
  const title = `${types[voucher.voucherType] ?? 'Phiếu thu chi'} #${voucher.id}`;
  const proofNote = voucher.receiptImageUrl && `Minh chứng Cloudinary: ${voucher.receiptImageUrl}`;
  const note = proofNote && voucher.note?.endsWith(proofNote)
    ? voucher.note.slice(0, -proofNote.length).replace(/\s*\|\s*$/, '').trim()
    : voucher.note;
  const close = () => {
    dialog.current?.close();
    onClose();
  };
  const run = (handler) => {
    close();
    handler(voucher);
  };
  const fields = [
    ['Người lập', voucher.createdByName || voucher.creatorName || voucher.creator?.fullName || '—'],
    ['Thời gian lập', formatDate(voucher.createdAt)],
    ...(voucher.approvedByName ? [
      [voucher.status === 'REJECTED' ? 'Người từ chối' : 'Người duyệt', voucher.approvedByName],
      ['Thời gian xử lý', formatDate(voucher.approvedAt)],
    ] : []),
  ];

  return createPortal(<dialog ref={dialog} aria-labelledby={heading}
    onCancel={(event) => { event.preventDefault(); close(); }}
    className="workspace-theme staff-invoice-dialog m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 p-0 text-slate-100 shadow-2xl backdrop:bg-slate-950/65">
    <div className="staff-invoice-layout flex max-h-[calc(100dvh-1.5rem)] flex-col">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-800 px-4 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-amber-400/10 text-amber-400"><ReceiptText size={20} aria-hidden="true" /></span>
          <div>
            <h2 id={heading} className="text-lg font-bold">{title}</h2>
            <p className="flex items-center gap-1.5 text-xs text-slate-400"><BrandMark className="size-5" />{STORE_NAME}</p>
          </div>
        </div>
        <button type="button" autoFocus aria-label="Đóng chi tiết phiếu" onClick={close}
          className="staff-invoice-controls grid size-10 shrink-0 place-items-center rounded-xl text-slate-400 hover:bg-slate-800"><X size={19} aria-hidden="true" /></button>
      </header>
      <div className="staff-invoice-content min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
        <section className="space-y-3 rounded-xl border border-slate-800 bg-slate-950 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="min-w-0 break-words font-bold">{voucher.title}</h3>
            <VoucherStatus status={voucher.status} />
          </div>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            {fields.map(([label, value]) => <div key={label} className="min-w-0">
              <dt className="text-xs text-slate-400">{label}</dt>
              <dd className="break-words font-medium">{value}</dd>
            </div>)}
          </dl>
          <div className="flex items-center justify-between gap-3 border-t border-slate-800 pt-2 text-sm">
            <span>{voucher.voucherType === 'RECEIPT' ? 'Số tiền thu' : 'Số tiền chi'}</span>
            <strong className="tabular-nums text-amber-400">{formatVND(voucher.amount)}</strong>
          </div>
        </section>
        {note && <p className="whitespace-pre-wrap break-words text-sm">Ghi chú · {note}</p>}
        {voucher.rejectReason && <p className="whitespace-pre-wrap break-words text-sm text-rose-500">Lý do từ chối · {voucher.rejectReason}</p>}
        {voucher.receiptImageUrl && <details className="staff-invoice-controls rounded-lg border border-slate-800 p-3">
          <summary className="cursor-pointer text-sm font-semibold">Xem ảnh chứng từ</summary>
          <MediaImage src={voucher.receiptImageUrl} deliveryWidth={960} alt={`Chứng từ ${title.toLowerCase()}`}
            className="mx-auto mt-3 max-h-80 max-w-full rounded-lg object-contain" />
        </details>}
        {voucher.voucherType === 'PAYMENT' && <p className="border-t border-slate-800 pt-3 text-center text-sm font-medium text-slate-400">
          Hẹn gặp lại bạn tại {STORE_NAME}!
        </p>}
      </div>
      <footer className="staff-invoice-controls flex shrink-0 flex-wrap justify-end gap-2 border-t border-slate-800 px-4 py-3 sm:px-6">
        {voucher.status === 'PENDING' && onApprove && <button type="button" disabled={busy} className={action} onClick={() => run(onApprove)}>Duyệt</button>}
        {voucher.status === 'PENDING' && onReject && <button type="button" disabled={busy} className={action} onClick={() => run(onReject)}>Từ chối</button>}
        {onEdit && <button type="button" disabled={busy} className={action} onClick={() => run(onEdit)}>Sửa</button>}
        {onDelete && <button type="button" disabled={busy} className={`${action} text-rose-500`} onClick={() => run(onDelete)}>Xóa</button>}
        <button type="button" onClick={() => window.print()}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-amber-400 px-3 text-sm font-bold text-slate-950">
          <Printer size={16} aria-hidden="true" /> In phiếu
        </button>
      </footer>
    </div>
  </dialog>, document.body);
}
