import { formatVND as formatMoneyVnd } from '../../../../../utils/money';
import { useState } from 'react';
import { isPaidStatus } from '../../../../../api/paymentStatus';
import { OrderDialog } from '../shared/OrderDialog';
import { formatFullDateTime, ITEM_STATUS_CONFIG } from '../shared/orderUtils';

const billId = (bill) => bill.orderId ?? bill.id;
const billKey = (bill) => `${bill.source || 'ORDER_DETAIL'}:${billId(bill)}`;
const money = (amount) => formatMoneyVnd(Number(amount || 0));

export function PaidReceiptModal({
  bills, selectedBillId, selectedBillSource, onSelectBill, currentBill, tableName, areaName, tableStatus,
  userProfile, onGoAuth, onClose, onNavigateFeedback, onRequestPrint, isPrinting,
  onCancelApiItem, cancellingItemId, onOpenAddToppingForOrderedItem, onPayment,
  onCancelPaymentRequest, isCancellingPayment, isPaying,
}) {
  const [selectedKey, setSelectedKey] = useState(null);
  const bill = bills.find((entry) => billKey(entry) === selectedKey)
    || bills.find((entry) => Number(billId(entry)) === Number(selectedBillId) &&
      (!selectedBillSource || entry.source === selectedBillSource))
    || bills[0];
  if (!bill) return null;

  const paid = isPaidStatus(bill.paymentStatus);
  const paidCount = bills.filter((entry) => isPaidStatus(entry.paymentStatus)).length;
  const canPay = !paid && bill.items?.some((item) => !['CANCELLED', 'IN_CART'].includes(item.status));
  const isPaymentRequested = tableStatus === 'PAYMENT_REQUESTED';
  const hasPayPal = bill.paypalPending === true;
  const canCancel = hasPayPal || (isPaymentRequested && currentBill && billKey(bill) === billKey(currentBill));
  const busy = isPaying || isCancellingPayment;
  const items = bill.items || [];

  return (
    <OrderDialog title={paidCount === bills.length ? 'Hóa đơn trong phiên bàn' : 'Đơn trong phiên bàn'} onClose={onClose} busy={busy}>
      <p className="text-sm text-[#7A6250]">{[tableName, areaName].filter(Boolean).join(' · ')}</p>
      <div className="my-3 flex flex-wrap gap-2" aria-label="Chọn đơn trong phiên">
        {bills.map((entry) => (
          <button
            key={billKey(entry)} type="button" aria-pressed={billKey(entry) === billKey(bill)}
            onClick={() => { setSelectedKey(billKey(entry)); onSelectBill?.(billId(entry)); }}
            className={`rounded-xl border px-3 py-2 text-xs font-bold ${billKey(entry) === billKey(bill) ? 'border-[#8C6239] bg-[#EADFCF]' : 'border-[#EADFCF] bg-white'}`}
          >
            {isPaidStatus(entry.paymentStatus) ? 'Hóa đơn' : 'Đơn chờ thanh toán'} #{billId(entry)}
          </button>
        ))}
      </div>
      {paid && (
        <p className="mb-3 text-sm font-semibold text-emerald-800">
          Đã thanh toán{bill.paymentMethod ? ` · ${bill.paymentMethod === 'CASH' ? 'Tiền mặt' : bill.paymentMethod}` : ''}
          {bill.paymentTime || bill.paidAt ? ` · ${bill.paymentTime ? formatFullDateTime(bill.paymentTime) : bill.paidAt}` : ''}
        </p>
      )}
      <ul className="divide-y divide-[#EADFCF] rounded-xl border border-[#EADFCF] bg-white px-3">
        {items.map((item) => {
          const status = ITEM_STATUS_CONFIG[item.status];
          const editable = bill.canModifyItems && ['AWAITING_CONFIRMATION', 'PENDING'].includes(item.status) && item.id;
          const canReview = paid && item.productId && item.status !== 'CANCELLED';
          return (
            <li key={item.id} className="space-y-1 py-2.5 text-sm">
              <div className="flex flex-wrap justify-between gap-x-3">
                <span className="font-bold">{item.quantity || 1}× {item.productName || item.name}</span>
                <span>{money(item.totalPrice ?? (Number(item.price || 0) + Number(item.toppingTotalPrice || 0)) * (item.quantity || 1))}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#7A6250]">
                {item.sizeName && <span>{item.sizeName}</span>}
                {status && <span className={`rounded-full px-2 py-0.5 ${status.className}`}>{status.label}</span>}
              </div>
              {item.toppings?.length > 0 && <p className="text-xs text-[#7A6250]">{item.toppings.map((topping) => `${topping.toppingName || topping.name} ×${topping.quantity || 1}`).join(', ')}</p>}
              {item.note && <p className="text-xs text-[#7A6250]">{item.note}</p>}
              <div className="flex flex-wrap gap-x-3 text-xs font-bold">
                {editable && !item.isCombo && item.productId && <button type="button" className="text-[#8C6239] underline" onClick={() => onOpenAddToppingForOrderedItem(item)}>Thêm topping</button>}
                {editable && <button type="button" disabled={Boolean(cancellingItemId)} className="text-red-700 underline disabled:opacity-50" onClick={() => onCancelApiItem(item.id)}>Hủy món</button>}
                {canReview && <button type="button" className="text-[#8C6239] underline" onClick={() => userProfile ? onNavigateFeedback(billId(bill), item.productId, 'create') : onGoAuth()}>Đánh giá món</button>}
              </div>
            </li>
          );
        })}
      </ul>
      <dl className="my-4 space-y-1 text-sm">
        {Number(bill.discountAmount) > 0 && <div className="flex justify-between"><dt>Giảm giá{bill.voucherCode ? ` · ${bill.voucherCode}` : ''}</dt><dd>−{money(bill.discountAmount)}</dd></div>}
        <div className="flex justify-between text-base font-bold"><dt>Tổng tiền</dt><dd>{money(bill.totalAmount)}</dd></div>
      </dl>
      <div className="flex flex-wrap gap-2 text-sm font-bold">
        {paid && <button type="button" disabled={isPrinting} className="rounded-xl bg-[#3D291D] px-3 py-2 text-white disabled:opacity-50" onClick={() => onRequestPrint(billId(bill))}>Yêu cầu in hóa đơn</button>}
        {paid && paidCount > 1 && <button type="button" disabled={isPrinting} className="rounded-xl border border-[#EADFCF] px-3 py-2 disabled:opacity-50" onClick={() => onRequestPrint(null, true)}>In gộp hóa đơn</button>}
        {canPay && !isPaymentRequested && !hasPayPal && <button type="button" disabled={busy} className="rounded-xl bg-[#3D291D] px-3 py-2 text-white disabled:opacity-50" onClick={() => onPayment('CASH', bill)}>Tính tiền mặt</button>}
        {canPay && (!isPaymentRequested || hasPayPal) && <button type="button" disabled={busy} className="rounded-xl bg-blue-700 px-3 py-2 text-white disabled:opacity-50" onClick={() => onPayment('PAYPAL', bill)}>{hasPayPal ? 'Mở lại PayPal' : 'Thanh toán PayPal'}</button>}
        {canPay && canCancel && <button type="button" disabled={busy} className="rounded-xl border border-[#EADFCF] px-3 py-2 text-red-700 disabled:opacity-50" onClick={() => onCancelPaymentRequest(bill)}>Hủy yêu cầu tính tiền</button>}
      </div>
    </OrderDialog>
  );
}
