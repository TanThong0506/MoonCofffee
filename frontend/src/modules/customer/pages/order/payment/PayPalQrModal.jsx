import { vnd as sharedVnd } from '../../../../../utils/money';
import { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

export function PayPalQrModal({
  paypalModalData, onClose, onCancelPayment, isClosing,
  onCheckStatus, isChecking, onRegenerateQr, isRegenerating,
}) {
  const dialog = useRef(null);
  const [failedQr, setFailedQr] = useState(null);
  const [showQr, setShowQr] = useState(false);
  const payment = paypalModalData?.data;
  const isOpen = Boolean(payment?.approveUrl);
  const busy = isClosing || isChecking || isRegenerating;

  useEffect(() => {
    if (isOpen && !dialog.current.open) dialog.current.showModal();
  }, [isOpen]);

  if (!isOpen) return null;

  const qrCode = payment.qrCodeBase64;
  const hasQr = Boolean(qrCode && failedQr !== qrCode);
  const amount = sharedVnd
    .format(Number(payment.vndAmount || 0));

  return (
    <dialog
      ref={dialog}
      aria-labelledby="customer-paypal-title"
      onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}
      className="m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-sm overflow-y-auto overscroll-contain rounded-3xl border border-[#e5d7c6] bg-[#fffcf7] p-0 text-[#2C1E16] shadow-xl backdrop:bg-black/60"
    >
      <header className="flex items-start justify-between gap-3 border-b border-[#e5d7c6] bg-[#f5e8d5] p-4">
        <div className="min-w-0">
          <h2 id="customer-paypal-title" className="font-serif text-xl font-bold">Thanh toán PayPal</h2>
          <p className="mt-1 text-sm font-semibold tabular-nums text-[#714b32]">
            {amount}{payment.usdAmount ? ` · ${payment.usdAmount} USD` : ''}
          </p>
        </div>
        <button type="button" aria-label="Đóng" onClick={onClose} disabled={busy}
          className="grid size-11 shrink-0 place-items-center rounded-full border border-[#e5d7c6] bg-[#fffcf7] disabled:opacity-50">
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      <div className="space-y-3 p-4">
        <a href={payment.approveUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center rounded-xl bg-blue-700 px-4 py-2.5 font-bold text-white">
          Mở PayPal
        </a>
        <button type="button" onClick={onCheckStatus} disabled={busy} className="min-h-11 w-full rounded-xl border border-[#e5d7c6] px-3 py-2 text-sm font-semibold disabled:opacity-50">
          {isChecking ? 'Đang kiểm tra…' : 'Kiểm tra thanh toán'}
        </button>
        {hasQr && (
          <>
            <button type="button" aria-expanded={showQr} aria-controls="customer-paypal-qr" onClick={() => setShowQr((visible) => !visible)}
              className="flex min-h-11 w-full items-center justify-between rounded-xl bg-[#f5e8d5] px-3 text-sm font-semibold sm:hidden">
              {showQr ? 'Ẩn mã QR' : 'Quét mã bằng máy khác'}
              <ChevronDown size={17} aria-hidden="true" className={showQr ? 'rotate-180' : ''} />
            </button>
            <div id="customer-paypal-qr" className={showQr ? 'block' : 'hidden sm:block'}>
              <img src={qrCode.startsWith('data:') ? qrCode : `data:image/png;base64,${qrCode}`} alt="Mã QR thanh toán PayPal"
                onError={() => setFailedQr(qrCode)} className="mx-auto aspect-square w-[clamp(8rem,28dvh,11rem)] rounded-xl border border-[#e5d7c6] bg-white object-contain" />
            </div>
          </>
        )}
        <div className="flex flex-wrap justify-center gap-x-3 text-sm">
          {onRegenerateQr && (
            <button type="button" onClick={onRegenerateQr} disabled={busy} className="min-h-11 rounded-lg px-2 text-[#714b32] disabled:opacity-50">Mở lại QR</button>
          )}
          <button type="button" onClick={onCancelPayment} disabled={busy} className="min-h-11 rounded-lg px-2 text-rose-700 disabled:opacity-50">
            {isClosing ? 'Đang hủy…' : 'Hủy giao dịch'}
          </button>
        </div>
      </div>
    </dialog>
  );
}
