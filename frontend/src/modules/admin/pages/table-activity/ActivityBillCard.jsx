import { CheckCheck, ReceiptText } from 'lucide-react';
import { Fragment } from 'react';
import { billKey, formatTime, formatVND, isPaidStatus, primaryActivityButton } from './adminActivityUtils';
import TakeawayLineEditor from '../../../../components/TakeawayLineEditor';

const actionsByStatus = {
  AWAITING_CONFIRMATION: 'Xác nhận các món đang chờ',
  PENDING: 'Bắt đầu pha cả đơn',
  PREPARING: 'Làm xong cả bill',
  COMPLETED: 'Đã bưng cả bill',
};

export default function ActivityBillCard({ bill, state, takeaway = false, allowedStages, disabled, customerAction, actions, disclosureGroup,
  open, onToggle, canEditTakeaway }) {
  const paid = isPaidStatus(bill.paymentStatus);
  const items = bill.items || [];
  const readyToServe = items.every((item) => ['COMPLETED', 'SERVED', 'CANCELLED'].includes(item.status));
  const stage = (allowedStages ?? Object.keys(actionsByStatus)).find((status) => items.some((item) => item.status === status && !item.readOnly));
  const canAdvance = Boolean(stage && bill.source && bill.orderId && !disabled
    && (!takeaway || (paid && (stage !== 'COMPLETED' || readyToServe))));
  const updating = state.billActionsBusy || state.updatingBills.has(billKey(bill)) || items.some((item) =>
    state.updatingItems.has(`${item.source || bill.source}-${item.itemId ?? item.id}`));
  const paymentLabel = paid
    ? bill.paymentMethod === 'PAYPAL' ? 'Đã thanh toán · PayPal'
      : bill.paymentMethod === 'CASH' ? 'Đã thanh toán · Tiền mặt' : 'Đã thanh toán'
    : bill.cashRequested ? 'Yêu cầu thu tiền mặt'
        : takeaway ? 'Chờ thanh toán' : 'Chưa thanh toán';

  return (
    <details name={disclosureGroup} open={open} onToggle={onToggle ? (event) => onToggle(event.currentTarget.open) : undefined}
      className="group min-w-0 space-y-3 rounded-2xl border border-slate-800 bg-slate-950 p-3 sm:p-4">
      <summary className="flex cursor-pointer list-none flex-wrap items-start justify-between gap-2 [&::-webkit-details-marker]:hidden">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-100">
            <ReceiptText size={16} aria-hidden="true" />
            {paid ? 'Hóa đơn' : 'Đơn'} #{bill.orderId}
          </h3>
          {bill.startTime && <p className="mt-0.5 text-xs text-slate-400">{formatTime(bill.startTime)}</p>}
        </div>
        <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${paid
          ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300'
          : 'border-amber-500/35 bg-amber-500/10 text-amber-300'}`}>
          {paymentLabel}
        </span>
        <span className="shrink-0 text-xs text-slate-400">
          {formatVND(bill.finalAmount ?? bill.totalAmount)} · {items.length} mục
          <span aria-hidden="true" className="ml-2 group-open:hidden">Mở</span>
          <span aria-hidden="true" className="ml-2 hidden group-open:inline">Thu gọn</span>
        </span>
      </summary>

      {customerAction ?? <p className="text-sm text-slate-300">{bill.customerName || 'Khách vãng lai'}</p>}
      {takeaway && bill.voucherCode && <p className="text-xs text-slate-400">Voucher · {bill.voucherCode}</p>}

      <div className="space-y-2 border-t border-slate-800 pt-2">
        {items.map((item, index) => {
          const itemId = item.itemId ?? item.id;
          const key = `${billKey(bill)}-${itemId ?? index}`;
          const editableTakeawayItem = Boolean(canEditTakeaway && !disabled && itemId && (item.source || bill.source)
            && !item.readOnly && ['PENDING', 'AWAITING_CONFIRMATION'].includes(item.status));
          return <Fragment key={key}>
            {state.renderBillItemWithAdminStatus({
              ...item,
              orderId: bill.orderId,
              billPaymentStatus: bill.paymentStatus,
              billItemBusy: updating,
              paypalPending: bill.paypalPending,
              tableActivityItem: !takeaway,
              editableTakeawayItem: editableTakeawayItem && Boolean(state.setEditingItem),
              statusLabel: takeaway && !paid && item.status !== 'CANCELLED' ? paymentLabel : undefined,
              readOnly: disabled || item.readOnly || (takeaway && (!paid || (item.status === 'COMPLETED' && !readyToServe))),
            }, bill.source, key)}
            {editableTakeawayItem && !state.setEditingItem && (
              <TakeawayLineEditor item={item} disabled={updating || disabled || state.submittingTableOrder}
                onChange={(change) => state.handleEditTakeawayItem(bill, itemId, change)} />
            )}
          </Fragment>;
        })}
        {!items.length && <p className="text-sm text-slate-400">Đơn chưa có món.</p>}
      </div>

      <footer className="space-y-2 border-t border-slate-800 pt-3">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-slate-400">{paid ? 'Đã thu' : 'Cần thu'}</span>
          <strong className="text-base text-amber-300">{formatVND(bill.finalAmount ?? bill.totalAmount)}</strong>
        </div>
        {(canAdvance || actions) && <div className="flex flex-wrap items-center gap-2">
          {canAdvance && <button type="button" className={primaryActivityButton} disabled={updating}
            onClick={() => state.updateBillStage(bill, stage, takeaway)}>
            <CheckCheck size={16} aria-hidden="true" /> {updating ? 'Đang cập nhật…' : takeaway && stage === 'COMPLETED' ? 'Đã giao cả đơn' : actionsByStatus[stage]}
          </button>}
          {actions}
        </div>}
      </footer>
    </details>
  );
}
