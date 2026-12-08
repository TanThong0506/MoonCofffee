import { useId, useRef, useState } from 'react';
import { CalendarClock, ChevronUp, ReceiptText } from 'lucide-react';
import LoadingState from '../../../../components/LoadingState';
import { StaffVoucherPicker } from '../../../../components/VoucherPickerButton';
import ActivityBillCard from './ActivityBillCard';
import { AdminTableCart } from './AdminTableOrderPanel';
import AdminTableOrderMenu from './AdminTableOrderMenu';
import { activityButton, billKey, formatTime, formatVND, isPaidStatus, primaryActivityButton } from './adminActivityUtils';
import { earlyCheckInNote, getBookingCheckInState, useBookingCheckInClock } from '../../../staff/pages/shared/useBookingCheckInClock';

export default function AdminTableDrawer({ state, managementPortal }) {
  const {
    tableSession, selectedTableId, sessionLoading, loadErrors, loadTableSession, pendingCalls,
    acknowledgeTableCall, setActiveTab, customerKeyword, setCustomerKeyword, customerSearchResults,
    handleAssignCustomer, handleApplyVoucher, handleTransferTable, handleReleaseTable, handleCheckInAtTable,
    openSingleBillPaymentConfirm, handleOpenInvoiceById, tableOrderCart,
  } = state;
  const table = tableSession?.id === selectedTableId ? tableSession : null;
  const drawerId = useId();
  const menuScrollRef = useRef(null);
  const [mobileBillsOpen, setMobileBillsOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [assigningCustomer, setAssigningCustomer] = useState(false);
  const [acceptingCall, setAcceptingCall] = useState(false);
  const bills = table?.bills || [];
  const reserved = table?.status === 'RESERVED';
  const bookingTime = table?.bookingInfo?.bookingTime;
  const bookingNow = useBookingCheckInClock(undefined, bookingTime);
  const checkInState = getBookingCheckInState(bookingTime, bookingNow);
  const occupied = table?.status === 'OCCUPIED';
  const paymentRequested = table?.status === 'PAYMENT_REQUESTED';
  const hasSessionError = Boolean(loadErrors.session);
  const canOrder = !hasSessionError && (occupied || table?.status === 'EMPTY');
  const hasCall = Boolean(pendingCalls[selectedTableId]);
  const draftCount = tableOrderCart.reduce((count, item) => count + item.quantity, 0);

  const assignCustomer = async (customer) => {
    setAssigningCustomer(true);
    try {
      if (await handleAssignCustomer(customer)) setEditingCustomer(false);
    } finally {
      setAssigningCustomer(false);
    }
  };

  const receiveCall = async () => {
    setAcceptingCall(true);
    try {
      await acknowledgeTableCall(selectedTableId);
    } finally {
      setAcceptingCall(false);
    }
  };

  if (!table) return hasSessionError ? (
    <p role="alert" className="p-4 text-sm text-amber-300">{loadErrors.session}{' '}
      <button type="button" className="underline" onClick={() => loadTableSession(selectedTableId)}>Thử lại</button>
    </p>
  ) : <LoadingState tone="dark" variant="cards" message={sessionLoading ? 'Đang tải phiên bàn…' : 'Đang mở bàn…'} />;

  return (
    <section aria-label="Phục vụ bàn" className="staff-table-session min-w-0 pb-14 md:pb-0">
      {hasSessionError && <p role="alert" className="border-b border-slate-800 px-4 py-3 text-sm text-amber-300">{loadErrors.session}{' '}
        <button type="button" className="underline" onClick={() => loadTableSession(selectedTableId)}>Thử lại</button>
      </p>}
      {hasCall && <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/35 bg-amber-500/10 px-4 py-2">
        <p className="text-sm font-semibold text-amber-300">{table.tableName} đang gọi phục vụ</p>
        <button type="button" className={activityButton} disabled={acceptingCall} onClick={receiveCall}>Nhận yêu cầu</button>
      </div>}

      {(canOrder || occupied || paymentRequested || reserved || table.bookingInfo) && (
        <div className="space-y-2 border-b border-slate-800 px-3 py-2.5 sm:px-4">
          <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              {table.earliestStartTime && !reserved && <p className="text-xs text-slate-400">Mở lúc {formatTime(table.earliestStartTime)}</p>}
              {table.bookingInfo && <p className="flex items-center gap-1.5 text-sm text-slate-300">
                <CalendarClock size={15} aria-hidden="true" /> {formatTime(table.bookingInfo.bookingTime)} · {table.bookingInfo.customerName}
              </p>}
              {occupied && <p className="break-words text-sm font-semibold text-slate-100">{table.customerName || 'Khách vãng lai'}</p>}
              {table.status === 'EMPTY' && !table.bookingInfo && <p className="text-sm text-slate-400">Bàn sẽ mở khi gửi món.</p>}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {occupied && bills.some((bill) => !isPaidStatus(bill.paymentStatus)) && <button type="button" className={activityButton}
                disabled={hasSessionError || assigningCustomer} aria-expanded={editingCustomer} onClick={() => {
                  setCustomerKeyword('');
                  setEditingCustomer((open) => !open);
                }}>
                {table.customerId ? 'Đổi khách' : 'Gắn khách'}
              </button>}
              {reserved && checkInState === 'OPEN' && <button type="button" className={primaryActivityButton} disabled={hasSessionError} onClick={handleCheckInAtTable}>Check-in</button>}
              {table.bookingInfo && <button type="button" className={activityButton} onClick={() => setActiveTab('BOOKINGS')}>Lịch đặt bàn</button>}
              {occupied && <button type="button" className={activityButton} disabled={hasSessionError} onClick={handleTransferTable}>Chuyển bàn</button>}
              {(occupied || paymentRequested) && <button type="button" className={activityButton} disabled={hasSessionError || !table.canRelease} onClick={handleReleaseTable}>Dọn bàn</button>}
            </div>
          </div>
          {editingCustomer && occupied && <div className="space-y-1.5">
            <input type="search" value={customerKeyword} onChange={(event) => setCustomerKeyword(event.target.value)}
              aria-label="Tìm tài khoản khách" placeholder="Tên, email hoặc số điện thoại"
              className="w-full max-w-sm rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100" />
            <div className="max-h-32 overflow-y-auto overscroll-contain [scrollbar-width:none]">
              {customerSearchResults.filter((customer) => Number(customer.id) !== Number(table.customerId)).map((customer) =>
                <button type="button" key={customer.id} className="block w-full max-w-sm break-words rounded-lg px-3 py-2 text-left text-sm text-slate-200 hover:bg-slate-800 disabled:opacity-50"
                  disabled={assigningCustomer} onClick={() => assignCustomer(customer)}>
                  <strong>{customer.fullName || customer.name || customer.email}</strong>
                  {customer.phone && <span className="ml-2 text-xs text-slate-400">{customer.phone}</span>}
                </button>
              )}
            </div>
          </div>}
        </div>
      )}

      <div className="staff-table-order-layout staff-table-order-layout--session">
        <div ref={menuScrollRef} className="staff-table-menu-pane" role="region" aria-label="Thực đơn gọi món" tabIndex={0}>
          {canOrder ? <AdminTableOrderMenu state={state} scrollContainerRef={menuScrollRef} /> : <div className="p-4 text-sm text-slate-400">
            {reserved && checkInState === 'EARLY' ? earlyCheckInNote
              : reserved && checkInState === 'OPEN' ? 'Check-in để bắt đầu gọi món.'
              : paymentRequested ? 'Bàn đang chờ thanh toán.' : 'Bàn chưa thể nhận món.'}
          </div>}
        </div>
        <aside aria-label="Đơn trong phiên bàn"
          className={`staff-table-bills min-w-0 rounded-xl border border-slate-800 bg-slate-900 ${managementPortal ? 'staff-table-bills--manager' : ''}`}>
          <button type="button" aria-controls={drawerId} aria-expanded={mobileBillsOpen}
            className="staff-table-bills-toggle min-h-12 w-full items-center justify-between gap-2 px-3 text-sm font-semibold text-slate-100"
            onClick={() => setMobileBillsOpen((open) => !open)}>
            <span className="flex items-center gap-2"><ReceiptText size={17} aria-hidden="true" /> Đơn tại bàn ({bills.length})</span>
            <span className="flex items-center gap-2" aria-live="polite">
              {draftCount > 0 && <span className="text-amber-300">{draftCount} món chờ gửi</span>}
              <ChevronUp size={18} aria-hidden="true" className={`motion-safe:transition-transform ${mobileBillsOpen ? 'rotate-180' : ''}`} />
            </span>
          </button>
          <h2 className="staff-table-bills-title items-center gap-2 rounded-t-xl border-b border-slate-800 px-4 py-3 text-base font-bold text-slate-100">
            <ReceiptText size={17} aria-hidden="true" /> Đơn tại bàn ({bills.length})
          </h2>
          <div id={drawerId} className="activity-disclosure activity-desktop-open" data-open={mobileBillsOpen}>
            <div className="activity-disclosure-body">
              <div className="staff-table-bills-body max-h-[55dvh] space-y-3 overflow-y-auto overscroll-contain p-3"
                role="region" aria-label="Danh sách đơn tại bàn" tabIndex={0}>
                <AdminTableCart state={state} disabled={!canOrder} />
                {!bills.length && <p className="px-1 py-2 text-sm text-slate-400">Phiên bàn chưa có đơn.</p>}
                {!!bills.length && <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
                  <span>Đã thu <strong className="text-slate-200">{formatVND(table.paidAmount)}</strong></span>
                  <span>Còn thu <strong className="text-amber-300">{formatVND(table.unpaidAmount)}</strong></span>
                </div>}
                {bills.map((bill) => {
                  const paid = isPaidStatus(bill.paymentStatus);
                  const pendingPayPal = bill.paypalPending || (bill.source === 'ORDER_DETAIL' && state.staffPayment.pending.some((payment) => Number(payment.orderId) === Number(bill.orderId)));
                  return <ActivityBillCard key={billKey(bill)} bill={bill} state={state} disabled={hasSessionError || reserved}
                    customerAction={bill.customerName ? <p className="text-sm text-slate-300">{bill.customerName}</p> : false}
                    actions={paid
                      ? bill.source === 'ORDER_DETAIL' && <button type="button" className={activityButton} onClick={() => handleOpenInvoiceById(bill.orderId)}>Xem hóa đơn</button>
                      : !reserved && <>
                        {!pendingPayPal && <StaffVoucherPicker order={bill} value={bill.voucherCode ?? (bill.source === 'ORDER_TABLE' ? table.voucherCode : '')}
                          onPick={(code) => handleApplyVoucher(bill, code)} disabled={hasSessionError} className={activityButton} />}
                        <button type="button" className={activityButton} disabled={hasSessionError}
                          onClick={() => openSingleBillPaymentConfirm(bill, pendingPayPal ? 'PAYPAL' : 'CASH')}>
                          {pendingPayPal ? 'Mở lại PayPal' : bill.cashRequested ? 'Xác nhận đã thu tiền mặt' : 'Thu tiền'}
                        </button>
                      </>}
                  />;
                })}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
