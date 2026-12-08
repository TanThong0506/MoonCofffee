import ActionNotice from '../../../../components/ActionNotice';
import { STORE_NAME } from '../../../../config/storeBrand';
import { useState } from 'react';
import { formatVND as formatMoneyVnd } from '../../../../utils/money';

function printQr(payment, image) {
  const windowForPrint = window.open('', '_blank', 'width=480,height=640');
  if (!windowForPrint) return false;
  const doc = windowForPrint.document;
  doc.title = 'Phiếu chờ thanh toán PayPal';
  const heading = doc.createElement('h1');
  heading.textContent = STORE_NAME;
  doc.body.appendChild(heading);
  const label = doc.createElement('p');
  label.textContent = [`Đơn #${payment.orderId}`, payment.tableName, 'Chờ thanh toán PayPal',
    formatMoneyVnd(payment.vndAmount)].filter(Boolean).join(' · ');
  doc.body.appendChild(label);
  if (payment.receiptItems?.length) {
    const list = doc.createElement('ul');
    for (const item of payment.receiptItems) {
      const row = doc.createElement('li');
      row.textContent = `${item.quantity} × ${item.name}`;
      list.appendChild(row);
    }
    doc.body.appendChild(list);
  }
  if (payment.voucherCode) {
    const voucher = doc.createElement('p');
    voucher.textContent = `Voucher ${payment.voucherCode}`;
    doc.body.appendChild(voucher);
  }
  const qr = doc.createElement('img');
  qr.width = 280;
  qr.onload = () => windowForPrint.print();
  qr.onerror = () => {
    qr.remove();
    doc.body.append('Không tải được mã QR. Vui lòng đóng cửa sổ và thử in lại.');
  };
  qr.src = image;
  doc.body.appendChild(qr);
  return true;
}

const secondary = 'rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50';

export default function StaffPayPalQrModal({ flow, allowCashSwitch = true }) {
  const { pending, payment, open, close, reopen, check, busy, error, switchToCash } = flow;
  const [failedImage, setFailedImage] = useState(null);
  const [printError, setPrintError] = useState(null);

  if (!pending.length) return null;
  if (!open || !payment) return (
    <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2">
      {pending.map((entry) => (
        <button key={entry.orderId} type="button" className="rounded-xl bg-blue-700 p-3 text-sm font-semibold text-white"
          onClick={() => reopen(entry.orderId)}>Mở PayPal · Đơn #{entry.orderId}</button>
      ))}
    </div>
  );

  const qr = payment.qrCodeBase64;
  const image = qr && (qr.startsWith('data:') ? qr : `data:image/png;base64,${qr}`);
  const showImage = Boolean(image && failedImage !== image);

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-label={`PayPal đơn ${payment.orderId}`}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-sm space-y-3 overflow-y-auto rounded-2xl bg-white p-5 text-center text-slate-950">
        <h2 className="text-lg font-bold">PayPal · Đơn #{payment.orderId}</h2>
        <p className="text-sm">{formatMoneyVnd(payment.vndAmount)} · {payment.usdAmount} USD</p>
        {showImage && <img className="mx-auto size-48" src={image} onError={() => setFailedImage(image)} alt="Mã QR PayPal" />}
        <a className="block rounded-xl bg-blue-700 p-3 text-sm font-semibold text-white" href={payment.approveUrl}
          target="_blank" rel="noopener noreferrer">Mở trang thanh toán cho khách</a>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className={secondary} disabled={busy || !showImage} onClick={() => {
            setPrintError(printQr(payment, image) ? null : { orderId: payment.orderId });
          }}>In đơn kèm QR</button>
          <button type="button" className={secondary} disabled={busy} onClick={check}>Kiểm tra lại</button>
        </div>
        {printError?.orderId === payment.orderId && <ActionNotice type="error"
          message="Trình duyệt đang chặn cửa sổ in. Vui lòng cho phép mở cửa sổ và thử lại." noticeKey={printError} />}
        {error
          ? <ActionNotice type="error" message={error} transient={false} />
          : <p className="text-sm text-slate-600">Đang chờ khách thanh toán.</p>}
        <div className="flex flex-wrap justify-center gap-2">
          {allowCashSwitch && <button type="button" className="rounded-xl bg-amber-400 px-3 py-2 text-sm font-bold disabled:opacity-50"
            disabled={busy || !payment.paypalOrderId} onClick={switchToCash}>
            {busy ? 'Đang xử lý…' : 'Đổi sang tiền mặt'}
          </button>}
          <button type="button" className={secondary} disabled={busy} onClick={close}>Đóng</button>
        </div>
      </div>
    </div>
  );
}
