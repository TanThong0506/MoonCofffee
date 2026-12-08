import LoadingState from '../../../../components/LoadingState';
import { CalendarClock, Check, ChevronDown, Coffee, MapPin, Play, X } from 'lucide-react';
import { formatBookingDateTime, formatOrderTime } from './baristaUtils';

const actionClass = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition disabled:opacity-50';
const startClass = `${actionClass} border-[#e3cdac] bg-[#f5e8d3] text-[#56351d] enabled:hover:bg-[#eddbbd]`;
const completeClass = `${actionClass} border-emerald-200 bg-emerald-50 text-emerald-800 enabled:hover:bg-emerald-100`;

export default function BaristaWorkQueue({ state, canPrepare }) {
  const {
    activeBills, loading, queueError, actionLoadingId, setCancelModal,
    handleStartItem, handleConfirmOrder, handleCompleteItem, handleCompleteOrder,
    renderItemSpecsAndToppings, renderFullBillPreview,
  } = state;

  if (activeBills.length === 0) {
    if (loading) return <LoadingState tone="barista" variant="rows" message="Đang tải bill pha chế…" />;
    if (queueError) return null;
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-[#e8dac8] bg-[#fffbf6] p-4 text-sm text-[#674a36]">
        <Coffee size={18} aria-hidden="true" />
        Hiện chưa có bill cần pha chế.
      </div>
    );
  }

  return (
    <div className="grid items-start gap-3 lg:grid-cols-2">
      {activeBills.map((bill) => {
        const isTakeaway = bill.orderType === 'TAKEAWAY' || bill.tableName === 'Mang về';
        const orderTime = formatOrderTime(bill.orderTime);
        const bookingTime = formatBookingDateTime(bill.bookingTime);
        const pendingCount = bill.workItems.filter((item) => item.status === 'PENDING').length;
        const preparingCount = bill.workItems.length - pendingCount;

        return (
          <details key={bill.groupKey} className="group min-w-0 overflow-hidden rounded-2xl border border-[#e8dac8] bg-[#fffbf6]">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-[#f5ead9] p-3 transition-colors hover:bg-[#f0e1cb] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#996b37] group-open:border-b group-open:border-[#e8dac8] sm:px-4 [&::-webkit-details-marker]:hidden">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#674a36]">Đơn #{bill.orderId}{orderTime && ` · ${orderTime}`}</p>
                {isTakeaway ? (
                  <h3 className="mt-0.5 font-bold text-[#362418]">Mang về</h3>
                ) : (
                  <h3 className="mt-0.5 flex items-start gap-1.5 font-bold text-[#362418]">
                    <MapPin size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{bill.tableName || 'Tại bàn'}{bill.areaName && ` · ${bill.areaName}`}</span>
                  </h3>
                )}
                {(bill.isPreOrder || bill.orderType === 'BOOKING') && (
                  <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[#674a36]">
                    <CalendarClock size={13} aria-hidden="true" />
                    {bookingTime ? `Hẹn đến ${bookingTime}` : 'Đặt trước'}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="flex flex-col items-end gap-1 text-xs font-semibold text-[#674a36]">
                  {pendingCount > 0 && <span>{pendingCount} chờ nhận</span>}
                  {preparingCount > 0 && <span className="text-[#285874]">{preparingCount} đang pha</span>}
                </div>
                <ChevronDown size={17} aria-hidden="true" className="group-open:rotate-180 motion-safe:transition-transform" />
              </div>
            </summary>

            <ul className="divide-y divide-[#ece0d1] px-4">
              {bill.workItems.map((item) => {
                const isPreparing = item.status === 'PREPARING';
                const cancelLabel = item.isCombo ? 'Hủy combo' : 'Hủy món';
                return (
                  <li key={`${item.source}-${item.id}`} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
                    <div className="min-w-0 flex-[1_1_11rem]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="shrink-0 text-sm font-extrabold text-[#79512d]">×{item.quantity}</span>
                        <h4 className="min-w-0 break-words text-sm font-bold text-[#362418]">{item.productName}</h4>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${isPreparing ? 'bg-sky-100 text-sky-900' : 'bg-[#f3e7d3] text-[#674a36]'}`}>
                          {isPreparing ? 'Đang pha' : 'Chờ pha'}
                        </span>
                      </div>
                      {renderItemSpecsAndToppings(item, isPreparing ? 'blue' : 'amber', {
                        allowComboSubItemToggle: canPrepare && isPreparing,
                        isItemBusy: Boolean(actionLoadingId),
                      })}
                      {item.note && <p className="mt-1 break-words text-xs italic text-[#674a36]">Ghi chú · {item.note}</p>}
                    </div>
                    {canPrepare && <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        className={`${actionClass} border-transparent text-rose-700 enabled:hover:bg-rose-50`}
                        aria-label={`${cancelLabel} ${item.productName}`}
                        title={cancelLabel}
                        disabled={Boolean(actionLoadingId)}
                        onClick={() => setCancelModal({
                          show: true, itemId: item.id, source: item.source,
                          productName: item.productName, orderId: bill.orderId, isCombo: item.isCombo,
                        })}
                      >
                        <X size={15} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={isPreparing ? completeClass : startClass}
                        disabled={Boolean(actionLoadingId)}
                        onClick={() => isPreparing ? handleCompleteItem(item) : handleStartItem(item)}
                      >
                        {isPreparing ? <Check size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                        {isPreparing ? 'Pha xong' : 'Bắt đầu pha'}
                      </button>
                    </div>}
                  </li>
                );
              })}
            </ul>

            {bill.workItems.length < bill.items.length && renderFullBillPreview(bill)}
            {canPrepare && bill.workItems.length > 0 && (
              <footer className="flex flex-wrap justify-end gap-2 border-t border-[#e8dac8] px-4 py-2.5">
                {pendingCount > 0 ? (
                  <button type="button" className={startClass} disabled={Boolean(actionLoadingId)} onClick={() => handleConfirmOrder(bill)}>
                    Xác nhận làm cả bill
                  </button>
                ) : (
                  <button type="button" className={completeClass} disabled={Boolean(actionLoadingId)} onClick={() => handleCompleteOrder(bill)}>
                    Hoàn thành cả bill
                  </button>
                )}
              </footer>
            )}
          </details>
        );
      })}
    </div>
  );
}
