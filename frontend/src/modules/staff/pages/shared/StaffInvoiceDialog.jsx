import ActionNotice from '../../../../components/ActionNotice';
import { STORE_NAME } from '../../../../config/storeBrand';
import BrandMark from '../../../../components/BrandMark';
import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, ReceiptText, X } from 'lucide-react';
import { getApiErrorMessage } from '../../../../api/apiErrors';
import { isPaidStatus } from '../../../../api/paymentStatus';
import { userApi } from '../../../../api/userApi';
import { readSessionToken } from '../../../auth/authSession';
import './staffInvoiceDialog.css';

const currency = new Intl.NumberFormat('vi-VN', {
  style: 'currency', currency: 'VND', minimumFractionDigits: 0, maximumFractionDigits: 2,
});
const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const paymentMethods = { CASH: 'Tiền mặt', PAYPAL: 'PayPal' };
const itemStatuses = {
  AWAITING_CONFIRMATION: 'Chờ phục vụ xác nhận',
  PENDING: 'Chờ pha chế',
  PREPARING: 'Đang pha chế',
  COMPLETED: 'Pha chế xong',
  SERVED: 'Đã phục vụ',
  CANCELLED: 'Đã hủy',
  IN_CART: 'Chưa gửi',
};

export default function StaffInvoiceDialog({ invoice, onClose, theme = 'dark', extraActions, footerActions, readOnly = false, showAmounts = true }) {
  const dialog = useRef(null);
  const titleId = useId();
  const open = Boolean(invoice);
  const paid = isPaidStatus(invoice?.paymentStatus);
  const canPrint = paid && !readOnly;
  const isPayPalReceipt = canPrint && invoice?.paymentMethod === 'PAYPAL';
  const paymentReference = invoice?.paymentReference;
  const qrContent = isPayPalReceipt
    ? `${STORE_NAME} | Hóa đơn #${invoice.orderId} | PayPal | ${paymentReference || 'Đã thanh toán'}`
    : '';
  const [receiptQr, setReceiptQr] = useState(null);
  const [qrAttempt, setQrAttempt] = useState(0);
  const [printJob, setPrintJob] = useState(null);
  const currentPrint = canPrint && printJob?.orderId === invoice?.orderId && printJob?.qrContent === qrContent
    ? printJob : null;
  const preparingPrint = Boolean(currentPrint?.pending);

  useEffect(() => {
    if (!qrContent) return;
    let active = true;
    import('qrcode').then(({ default: qr }) => qr.toDataURL(qrContent, { width: 200, margin: 2 }))
      .then((image) => { if (active) setReceiptQr({ content: qrContent, image }); })
      .catch(() => {
        if (!active) return;
        setReceiptQr({ content: qrContent, error: true });
        setPrintJob((job) => job?.qrContent === qrContent && job.pending
          ? { ...job, pending: false, name: null } : job);
      });
    return () => { active = false; };
  }, [qrContent, qrAttempt]);

  const currentQr = receiptQr?.content === qrContent ? receiptQr : null;
  useEffect(() => {
    if (!currentPrint?.pending || !currentPrint.name || (isPayPalReceipt && !currentQr?.image)) return;
    const image = isPayPalReceipt ? dialog.current?.querySelector('[data-receipt-qr]') : null;
    let active = true;
    Promise.resolve(image?.decode()).catch(() => {}).then(() => {
      if (!active || !dialog.current?.open) return;
      if (readSessionToken() !== currentPrint.token) {
        setPrintJob((job) => job === currentPrint ? {
          ...job, pending: false, name: null, error: 'Phiên đăng nhập đã thay đổi. Vui lòng mở lại hóa đơn.',
        } : job);
        return;
      }
      setPrintJob((job) => job === currentPrint ? { ...job, pending: false } : job);
      window.print();
    });
    return () => { active = false; };
  }, [currentPrint, currentQr, isPayPalReceipt]);

  const print = async () => {
    if (!canPrint || preparingPrint) return;
    const token = readSessionToken();
    const job = { orderId: invoice.orderId, qrContent, token, pending: true };
    if (!token) {
      setPrintJob({ ...job, pending: false, error: 'Vui lòng đăng nhập để xác nhận người in hóa đơn.' });
      return;
    }
    if (isPayPalReceipt && currentQr?.error) {
      setReceiptQr(null);
      setQrAttempt((value) => value + 1);
    }
    setPrintJob(job);
    try {
      const profile = await userApi.getProfile();
      if (readSessionToken() !== token) {
        throw new Error('Phiên đăng nhập đã thay đổi. Vui lòng mở lại hóa đơn.');
      }
      const name = profile?.fullName?.trim();
      if (!name) throw new Error('Hồ sơ tài khoản chưa có họ tên người in.');
      setPrintJob((current) => current === job ? { ...job, name } : current);
    } catch (error) {
      setPrintJob((current) => current === job ? {
        ...job, pending: false, error: getApiErrorMessage(error, 'Chưa lấy được tên người in. Vui lòng thử lại.'),
      } : current);
    }
  };

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => element.close();
  }, [open]);

  if (!invoice) return null;

  const close = () => {
    setPrintJob(null);
    dialog.current?.close();
    onClose();
  };
  const dark = theme === 'dark';
  const border = dark ? 'border-slate-800' : 'border-slate-200';
  const muted = dark ? 'text-slate-400' : 'text-slate-600';
  const surface = dark ? 'bg-slate-950' : 'bg-slate-50';
  const title = paid ? 'Chi tiết hóa đơn' : 'Chi tiết đơn hàng';
  const time = invoice.paymentTime || invoice.startTime;
  const timeValue = time && new Date(time);
  const formattedTime = timeValue && !Number.isNaN(timeValue.getTime()) ? dateTime.format(timeValue) : '—';
  const total = Number(invoice.totalAmount ?? 0);
  const payable = Number(invoice.finalAmount ?? total);
  const discount = Math.max(0, total - payable);
  const items = invoice.items ?? [];
  const pricing = invoice.pricing;
  const comboSavings = Number(pricing?.comboSavings ?? 0);
  const pricingByItem = new Map(pricing?.lines?.map((line) => [line.itemId, line]));
  const voucherLabel = pricing?.voucherScope === 'SPECIFIC_PRODUCT' ? 'Voucher theo món' : 'Voucher';
  const metadata = [
    ['Khách hàng', invoice.customerName || 'Khách vãng lai'],
    ['Vị trí', [invoice.tableName || 'Mang về', invoice.areaName].filter(Boolean).join(' · ')],
    [invoice.paymentTime ? 'Thanh toán lúc' : 'Mở lúc', formattedTime],
    ['Phương thức', paymentMethods[invoice.paymentMethod] || invoice.paymentMethod || 'Chưa chọn'],
    [invoice.paymentMethod === 'PAYPAL' ? 'Người lập hóa đơn' : 'Người ghi nhận thanh toán', invoice.cashierName || 'Chưa ghi nhận'],
    ['Voucher', invoice.voucherCode || 'Không áp dụng'],
  ];
  if (invoice.waiterName) metadata.push(['Phục vụ', invoice.waiterName]);
  if (pricing?.paypalRequestedBy) metadata.push(['Người tạo QR PayPal', pricing.paypalRequestedBy]);
  if (pricing?.voucherRanks?.length) metadata.push(['Hạng áp dụng voucher', pricing.voucherRanks.join(', ')]);
  if (currentPrint?.name) metadata.push(['Người in hóa đơn', currentPrint.name]);

  return createPortal(
    <dialog ref={dialog} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); close(); }}
      className={`workspace-theme staff-invoice-dialog m-auto max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl overflow-hidden rounded-2xl border p-0 shadow-2xl backdrop:bg-slate-950/65 sm:max-h-[90dvh] ${border} ${dark ? 'bg-slate-900 text-slate-100' : 'bg-white text-slate-900'}`}>
      <div className="staff-invoice-layout flex max-h-[calc(100dvh-1.5rem)] flex-col sm:max-h-[90dvh]">
        <header className={`flex shrink-0 items-start justify-between gap-3 border-b px-4 py-3 sm:px-6 sm:py-4 ${border}`}>
          <div className="flex min-w-0 items-center gap-3">
            <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${dark ? 'bg-amber-400/10 text-amber-300' : 'bg-emerald-100 text-emerald-700'}`}>
              <ReceiptText size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id={titleId} className="text-base font-bold sm:text-lg">{title} #{invoice.orderId}</h2>
              <p className={`flex items-center gap-1.5 text-xs ${muted}`}><BrandMark className="size-5" />{STORE_NAME}</p>
            </div>
          </div>
          <button type="button" autoFocus aria-label={`Đóng ${title.toLowerCase()}`} onClick={close}
            className={`staff-invoice-controls grid size-10 shrink-0 place-items-center rounded-xl ${muted} ${dark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>
            <X size={19} aria-hidden="true" />
          </button>
        </header>

        <div className="staff-invoice-content min-h-0 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6">
          <div className={`rounded-xl border p-3 sm:p-4 ${border} ${surface}`}>
            <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${paid ? (dark ? 'bg-emerald-400/10 text-emerald-300' : 'bg-emerald-100 text-emerald-800') : (dark ? 'bg-amber-400/10 text-amber-300' : 'bg-amber-100 text-amber-800')}`}>
              {invoice.paymentStatus === 'PAID_ADVANCE' ? 'Đã trả trước' : paid ? 'Đã thanh toán' : 'Chưa thanh toán'}
            </span>
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2.5 text-sm">
              {metadata.map(([label, value]) => (
                <div key={label} className="min-w-0">
                  <dt className={`text-xs ${muted}`}>{label}</dt>
                  <dd className="break-words font-medium">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-bold">Món đã gọi</h3>
            {items.length === 0 ? <p className={`text-sm ${muted}`}>Chưa có món nào.</p> : (
              <ul className={`divide-y divide-current/10 rounded-xl border ${border}`}>
                {items.map((item, index) => {
                  const toppings = item.toppings ?? [];
                  const itemPrice = pricingByItem.get(item.itemId ?? item.id);
                  const billed = item.status !== 'CANCELLED' && item.status !== 'IN_CART';
                  const quantity = item.quantity ?? 1;
                  const toppingUnit = toppings.reduce((sum, topping) => sum + Number(topping.price ?? 0) * (topping.quantity ?? 1), 0);
                  const lineAmount = billed ? Number(item.subTotal ?? (Number(item.price ?? 0) + toppingUnit) * quantity) : 0;
                  const lineDiscount = Number(itemPrice?.voucherDiscount ?? 0);
                  const remaining = Math.max(0, lineAmount - lineDiscount);
                  return <li key={item.itemId ?? item.id ?? index} className="flex items-start justify-between gap-3 px-3 py-2.5 sm:px-4">
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium">{item.productName || 'Món'} <span className={muted}>× {quantity}</span></p>
                      {item.sizeName && <p className={`text-xs ${muted}`}>{item.sizeName}</p>}
                      {showAmounts && billed && <p className={`text-xs tabular-nums ${muted}`}>
                        {item.comboId != null || item.isCombo ? 'Đơn giá combo' : 'Đơn giá món'} · {currency.format(Number(item.price ?? 0))}
                        {Number(itemPrice?.comboSaving ?? 0) > 0 && <span> · Giá mua lẻ {currency.format(itemPrice.originalUnitPrice)}/combo</span>}
                      </p>}
                      {toppings.map((topping, toppingIndex) => <p key={topping.id ?? topping.toppingId ?? toppingIndex} className={`break-words text-xs ${muted}`}>
                        + {topping.toppingName} × {topping.quantity ?? 1}{showAmounts && billed && ` · ${currency.format(Number(topping.price ?? 0))}/phần`}
                      </p>)}
                      {item.note && <p className={`break-words text-xs ${muted}`}>{item.note}</p>}
                      {itemStatuses[item.status] && <p className={`text-xs ${muted}`}>{itemStatuses[item.status]}</p>}
                      {item.baristaName && <p className={`text-xs ${muted}`}>Pha chế · {item.baristaName}</p>}
                    </div>
                    {showAmounts && billed && <div className="shrink-0 text-right tabular-nums">
                      {lineDiscount > 0 && <p className={`text-xs ${muted}`}><s>{currency.format(lineAmount)}</s>
                        <span className="block">Voucher −{currency.format(lineDiscount)}</span></p>}
                      <strong className="text-sm">{currency.format(remaining)}</strong>
                      {Number(itemPrice?.comboSaving ?? 0) > 0 && <p className={`text-xs ${muted}`}>Giảm combo {currency.format(itemPrice.comboSaving)}</p>}
                    </div>}
                  </li>
                })}
              </ul>
            )}
          </div>

          {showAmounts && <dl className={`space-y-2 rounded-xl border px-3 py-3 text-sm sm:px-4 ${border} ${surface}`}>
            <div className="flex justify-between gap-3">
              <dt className={muted}>{comboSavings > 0 ? 'Tổng giá trước ưu đãi' : 'Tạm tính'}</dt>
              <dd>{currency.format(total + comboSavings)}</dd>
            </div>
            {comboSavings > 0 && <div className="flex justify-between gap-3"><dt className={muted}>Tiết kiệm nhờ combo</dt><dd>−{currency.format(comboSavings)}</dd></div>}
            {discount > 0 && <div className="flex justify-between gap-3">
              <dt className={`min-w-0 break-words ${muted}`}>
                {invoice.voucherCode ? `${voucherLabel} ${invoice.voucherCode}${Number(invoice.discountPercent) > 0 ? ` · ${invoice.discountPercent}%` : ''}` : 'Giảm giá đã ghi nhận'}
              </dt>
              <dd className="shrink-0">−{currency.format(discount)}</dd>
            </div>}
            {discount + comboSavings > 0 && <div className="flex justify-between gap-3 font-semibold">
              <dt>Tổng đã giảm</dt><dd>{currency.format(discount + comboSavings)}</dd>
            </div>}
            <div className={`flex justify-between gap-3 border-t pt-2 font-bold tabular-nums ${border}`}>
              <dt>{paid ? 'Đã thanh toán' : 'Cần thanh toán'}</dt>
              <dd className={dark ? 'text-emerald-300' : 'text-emerald-700'}>{currency.format(payable)}</dd>
            </div>
            {invoice.paymentMethod === 'CASH' && (invoice.cashReceived ?? invoice._cashReceived) != null && (
              <>
                <div className="flex justify-between gap-3"><dt className={muted}>Tiền khách đưa</dt><dd>{currency.format(invoice.cashReceived ?? invoice._cashReceived)}</dd></div>
                <div className="flex justify-between gap-3"><dt className={muted}>Tiền trả lại</dt><dd>{currency.format(invoice.cashChange ?? invoice._changeAmount ?? 0)}</dd></div>
              </>
            )}
          </dl>}
          {isPayPalReceipt && (
            <div className={`rounded-xl border p-3 text-center ${border}`}>
              <p className="text-sm font-semibold">Mã QR đối soát PayPal</p>
              {currentQr?.image ? (
                <img data-receipt-qr src={currentQr.image} width={120} height={120} alt="Mã QR đối soát hóa đơn PayPal" className="mx-auto mt-2" />
              ) : currentQr?.error ? (
                <ActionNotice type="error" message="Không tạo được QR trên hóa đơn." transient={false}>
                  <button type="button" className="underline" onClick={() => { setReceiptQr(null); setQrAttempt((value) => value + 1); }}>Thử lại</button>
                </ActionNotice>
              ) : <p className="text-xs" role="status">Đang tạo mã QR…</p>}
              {paymentReference && <p className="mt-1 break-all text-xs">Tham chiếu {paymentReference}</p>}
            </div>
          )}
          {invoice.note && <p className={`whitespace-pre-wrap break-words text-sm ${muted}`}>Ghi chú · {invoice.note}</p>}
          {paid && <p className={`border-t pt-3 text-center text-sm font-medium ${border} ${muted}`}>
            Hẹn gặp lại bạn tại {STORE_NAME}!
          </p>}
          {extraActions && <div className="staff-invoice-controls">{extraActions}</div>}
        </div>

        {currentPrint?.error && <div className="staff-invoice-controls shrink-0 px-4 pb-2 sm:px-6">
          <ActionNotice type="error" message={currentPrint.error} />
        </div>}
        <footer className={`staff-invoice-controls flex shrink-0 flex-wrap justify-end gap-2 border-t px-4 py-3 sm:px-6 ${border}`}>
          {footerActions}
          <button type="button" onClick={close} className={`min-h-11 rounded-xl border px-4 text-sm font-semibold ${border}`}>Đóng</button>
          {canPrint && <button type="button" disabled={preparingPrint} onClick={print}
            className={`inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-sm font-bold disabled:opacity-50 ${dark ? 'bg-amber-400 text-slate-950 hover:bg-amber-300' : 'bg-emerald-700 text-white hover:bg-emerald-800'}`}>
            <Printer size={16} aria-hidden="true" /> {preparingPrint ? 'Đang chuẩn bị bản in…' : 'In hóa đơn'}
          </button>}
        </footer>
      </div>
    </dialog>,
    document.body
  );
}
