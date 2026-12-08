import ActionNotice from '../../../../components/ActionNotice';
import ReceiptImageField from '../../../../components/ReceiptImageField';
import TablePlan from '../../../../components/TablePlan';
import TableQrDialog from '../../../../components/TableQrDialog';
import { formatVND as formatMoneyVnd } from '../../../../utils/money';
import LoadingState from '../../../../components/LoadingState';
import StaffTakeawayView from '../shared/StaffTakeawayView';
import CashierShiftInvoicesDialog from './CashierShiftInvoicesDialog';
import StaffInvoiceDialog from '../shared/StaffInvoiceDialog';
import { StaffVoucherPicker } from '../../../../components/VoucherPickerButton';
import BookingCalendar from '../shared/BookingCalendar';
import { getBookingDay } from '../shared/bookingCalendarDates';
import React, { useState } from 'react';
import CashVoucherDetails from './CashVoucherDetails';
import { CashVoucherRows } from '../../../../components/CashVoucherReceipt';
import StaffActivityHeader from '../../../../components/StaffActivityHeader';
import StaffActivityTabs from '../shared/StaffActivityTabs';
import StaffActivityNotifications from '../shared/StaffActivityNotifications';
import StaffAreaGrid, { StaffActivityBack } from '../shared/StaffAreaGrid';
import useStaffAreas from '../shared/useStaffAreas';
import StaffPayPalQrModal from '.././shared/StaffPayPalQrModal';
import StaffCreateOrderModal from '.././shared/StaffCreateOrderModal';
import QuickCreateCustomer from '../shared/QuickCreateCustomer';
import StaffOrderItemEditDialog from '../shared/StaffOrderItemEditDialog';
import { Banknote, QrCode, Receipt, RefreshCw, AlertCircle, Printer, X, CheckCircle2, Wallet, DollarSign, CalendarCheck, UserCheck, XCircle, UserPlus, Mail, Phone, ArrowDownLeft, ArrowUpRight, Utensils, ShoppingBag, History, ShieldCheck, ChevronLeft } from 'lucide-react';
import { formatTimeShort, isPaidStatus } from './cashierUtils';
import { earlyCheckInNote, getBookingCheckInState, useBookingCheckInClock } from '../shared/useBookingCheckInClock';
import BookingGroupActions, { groupBookingCalendarRows, groupBookingRows } from '../shared/BookingGroupActions';

const paymentButton = 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-sm font-bold transition-colors disabled:opacity-50';
const cashierTool = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#e6d6c1] bg-[#fffbf6] px-2.5 text-xs font-bold text-[#513620] transition-colors hover:bg-[#f3e6d3] disabled:opacity-40 sm:px-3';

function PaymentActions({ disabled, onPay, cashRequested }) {
  return (
    <div className="grid grid-cols-2 gap-2" role="group" aria-label="Phương thức thanh toán">
      <button type="button" disabled={disabled} onClick={() => onPay('CASH')}
        className={`${paymentButton} border-[#b9d6c6] bg-[#e5f0e8] text-[#135744] hover:bg-[#d6e9dd]`}>
        <Banknote size={16} aria-hidden="true" /> {cashRequested ? 'Xác nhận đã thu tiền mặt' : 'Tiền mặt'}
      </button>
      <button type="button" disabled={disabled} onClick={() => onPay('PAYPAL')}
        className={`${paymentButton} border-[#bec4e3] bg-[#eef0fa] text-[#403e80] hover:bg-[#e1e5f6]`}>
        <QrCode size={16} aria-hidden="true" /> PayPal QR
      </button>
    </div>
  );
}

export default function CashierActivityView({state}) {
  const { payableBills, cashierId, currentUserRole, cashierClockedIn, cashierShiftLoading, activeArea, setActiveArea, tableStatusFilter, setTableStatusFilter, selectedTable, selectedTableRef, orderDetails, officialInvoice, loading, orderLoading, actionLoading, createOrderMode, setCreateOrderMode, customerIdentifier, setCustomerIdentifier, showPrintModal, setShowPrintModal, showTakeawayModal, setShowTakeawayModal, takeawayOrders, takeawayLoading, takeawayError, showHistoryModal, setShowHistoryModal, showShiftModal, setShowShiftModal, revenueSummary, shiftLoading, showCashVoucherModal, setShowCashVoucherModal, cashVoucherTab, setCashVoucherTab, voucherFormType, setVoucherFormType, payoutAmount, setPayoutAmount, payoutReason, setPayoutReason, voucherNote, setVoucherNote, payoutFile, setPayoutFile, cashVouchersList, cashVouchersLoading, cashVouchersError, voucherStatusFilter, setVoucherStatusFilter, voucherTypeFilter, setVoucherTypeFilter, showBookingModal, setShowBookingModal, bookings, bookingLoading, bookingError, bookingFilter, setBookingFilter, bookingDateFilter, setBookingDateFilter, bookingTableOverrides, setBookingTableOverrides, notifications, showNotificationMenu, setShowNotificationMenu, notifMenuRef, toast, showToast, hasCashierPrivilege, canViewCashVouchers, canCreateCashVouchers, fetchTakeawayOrders, fetchBookings, fetchCashVouchers, fetchAreas, fetchTableOrderDetails, handleSelectTable, handleConfirmNotification, handleClearAllNotifications, sessionBills, unpaidBill, orderItems, validItemsForBill, unservedCount, handleApplyVoucher, handleAssignCustomerToTable, handleCheckout, handlePreviewInvoice, handleOpenTakeawayModal, handleOpenShiftModal, handleOpenCashVoucherModal, handleCreateCashVoucher, handleOpenBookingModal, handleBookingAction, renderItemStatusBadge, renderToppingsLine, safeAreas, allTables, emptyTables, areaFilteredTables, displayedTables, billingCount, occupiedCount, reservedCount, emptyCount, hasUnpaidBills, isOrderPaid, sessionTotalAmount, paidAmount, unpaidAmount, activeBookingInfo, unreadCount, pendingBookingsCount, filteredBookings, staffPayment } = state;
  const [openCashVoucherId, setOpenCashVoucherId] = useState(null);
  const [editingOrderItem, setEditingOrderItem] = useState(null);
  const [qrTable, setQrTable] = useState(null);
  const { areas: publicAreas } = useStaffAreas();
  const publicAreaImages = new Map(publicAreas.map((area) => [area.name, area.imageUrl]));
  const openCashVoucher = cashVouchersList.find((voucher) => voucher.id === openCashVoucherId);
  const paymentBusy = actionLoading || staffPayment.busy;
  const bookingActionsAllowed = currentUserRole !== 'CASHIER' || cashierClockedIn;
  const bookingNow = useBookingCheckInClock(showBookingModal ? bookings : undefined);
  const activityTab = showBookingModal ? 'bookings' : showTakeawayModal ? 'takeaway' : showCashVoucherModal ? 'vouchers' : 'tables';
  const selectActivityTab = (tab) => {
    if (tab === 'tables') {
      setShowBookingModal(false);
      setShowTakeawayModal(false);
      setShowCashVoucherModal(false);
    } else if (tab === 'bookings') {
      setShowTakeawayModal(false);
      setShowCashVoucherModal(false);
      handleOpenBookingModal();
    } else if (tab === 'takeaway') {
      setShowBookingModal(false);
      setShowCashVoucherModal(false);
      handleOpenTakeawayModal();
    } else if (tab === 'vouchers') {
      setShowBookingModal(false);
      setShowTakeawayModal(false);
      handleOpenCashVoucherModal();
    }
  };
  const notificationControl = (
    <StaffActivityNotifications menuRef={notifMenuRef} open={showNotificationMenu}
          onOpenChange={setShowNotificationMenu} notifications={notifications} unreadCount={unreadCount}
          onClear={handleClearAllNotifications} onRead={handleConfirmNotification}
          renderAction={(notification) => hasCashierPrivilege && notification.tableId &&
            ['PAYMENT_REQUESTED', 'INVOICE_REQUESTED'].includes(notification.type) ? (
            <button type="button" disabled={paymentBusy}
              onClick={() => {
                const table = allTables.find((entry) => Number(entry.id) === Number(notification.tableId));
                setShowNotificationMenu(false);
                setShowTakeawayModal(false);
                void handleSelectTable(table ?? { id: notification.tableId, tableName: `Bàn ${notification.tableId}` });
                handleConfirmNotification(notification.id);
              }}
              className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg bg-emerald-100 px-2 text-xs font-bold text-emerald-900 hover:bg-emerald-200 disabled:opacity-50">
              <ArrowUpRight size={13} aria-hidden="true" /> Mở bàn
            </button>
          ) : null} />
  );
  return (
    <div className="min-h-dvh bg-[#f8f2e8] flex flex-col font-sans">
      <StaffActivityHeader title="Quầy thu ngân" rightAction={notificationControl} />
      <StaffActivityTabs active={activityTab} onSelect={selectActivityTab} tabs={[
        { id: 'tables', title: 'Tại bàn', icon: Utensils },
        { id: 'bookings', title: 'Lịch đặt', icon: CalendarCheck, count: pendingBookingsCount },
        { id: 'takeaway', title: 'Mang về', icon: ShoppingBag, count: takeawayOrders.length },
        ...((canViewCashVouchers || canCreateCashVouchers)
          ? [{ id: 'vouchers', title: 'Thu chi', icon: Wallet }]
          : []),
      ]} />
      <StaffPayPalQrModal flow={staffPayment} />
      {qrTable && <TableQrDialog table={qrTable} onClose={() => setQrTable(null)} />}
      {editingOrderItem && (
        <StaffOrderItemEditDialog
          item={editingOrderItem.item}
          bill={editingOrderItem.bill}
          onClose={() => setEditingOrderItem(null)}
          onSaved={() => selectedTable?.id ? fetchTableOrderDetails(selectedTable.id, true) : undefined}
        />
      )}
      {createOrderMode === 'TABLE' && <StaffCreateOrderModal table={selectedTable} onClose={()=>setCreateOrderMode(null)} onCreated={()=>{setCreateOrderMode(null);fetchAreas(true);fetchTakeawayOrders(true);if(selectedTableRef.current?.id)fetchTableOrderDetails(selectedTableRef.current.id,true);showToast('Đã gửi món tại bàn.','success');}} />}


      {!hasCashierPrivilege && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2 text-xs font-bold text-amber-800 flex items-center gap-2">
          <ShieldCheck size={15} className="text-amber-600 shrink-0" />
          <span>
            Bạn đang truy cập với quyền ({currentUserRole}) ở chế độ xem sơ đồ.
            Chỉ Thu ngân hoặc Quản lý mới được chốt thanh toán.
          </span>
        </div>
      )}

      {toast.show && <ActionNotice {...toast} noticeKey={toast} floating />}

      <div className="mx-auto flex w-full max-w-[100rem] flex-wrap items-center justify-end gap-2 px-3 pt-3 sm:px-5">
        <button type="button" onClick={() => setShowHistoryModal(true)} className={cashierTool}>
          <History size={15} aria-hidden="true" /> <span>Hóa đơn trong ca</span>
        </button>
        <button type="button" onClick={handleOpenShiftModal} className={cashierTool}>
          <Receipt size={15} aria-hidden="true" /> <span>Tổng kết ca</span>
        </button>
        <button type="button" onClick={() => {
          if (activityTab === 'takeaway') fetchTakeawayOrders(false);
          else if (activityTab === 'bookings') fetchBookings(false, cashierId);
          else if (activityTab === 'vouchers') fetchCashVouchers(undefined, undefined, false);
          else {
            fetchAreas(false);
            if (selectedTable?.id) fetchTableOrderDetails(selectedTable.id, false);
          }
        }} className={cashierTool} title="Làm mới nội dung đang xem" aria-label="Làm mới nội dung đang xem">
          <RefreshCw size={16} className={loading || takeawayLoading || bookingLoading || cashVouchersLoading ? 'animate-spin' : ''} aria-hidden="true" />
          <span>Làm mới</span>
        </button>
      </div>

      {showTakeawayModal ? <StaffTakeawayView orders={takeawayOrders} loading={takeawayLoading} error={takeawayError}
        onRefresh={fetchTakeawayOrders} onClose={() => setShowTakeawayModal(false)} showToast={showToast}
        staffPayment={staffPayment} actionLoading={actionLoading} canOperate={hasCashierPrivilege}
        onInvoice={hasCashierPrivilege ? handlePreviewInvoice : undefined} /> : (
        <main className="mx-auto grid w-full max-w-[100rem] content-start items-stretch gap-3 p-3 sm:px-5 lg:h-[calc(100dvh-4rem)] lg:grid-cols-[minmax(0,3fr)_minmax(20rem,2fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
        <div className={`min-w-0 rounded-2xl border border-[#e6d6c1] bg-white p-3 sm:p-4 lg:flex lg:min-h-0 lg:flex-col ${selectedTable ? 'hidden' : ''}`}>
          {activeArea === 'ALL' && !selectedTable && safeAreas.length > 0 && (
            <section aria-label="Khu vực phục vụ" className="mb-4 space-y-3">
              <h2 className="px-1 text-lg font-bold text-[#38271b]">Khu vực</h2>
              <StaffAreaGrid areas={safeAreas.map((area, idx) => ({
                key: area?.name || `area-${idx}`,
                name: area?.name || `Khu vực ${idx + 1}`,
                imageUrl: publicAreaImages.get(area?.name),
              }))} onSelect={setActiveArea} />
            </section>
          )}
          {/* HÀNG 2: KHU VỰC BÀN & LỌC NHANH TRẠNG THÁI */}
          <div className="mb-3 flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-1.5">
            <div className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
              {activeArea !== 'ALL' ? (
                <>
                  <StaffActivityBack label="Về danh sách khu vực" onClick={() => setActiveArea('ALL')} />
                  <strong className="px-2 text-sm text-[#513620]">{activeArea}</strong>
                </>
              ) : <strong className="px-2 text-sm text-[#513620]">Chọn khu vực</strong>}
            </div>

            <div className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
              {[
                { key: 'ALL', label: 'Mọi bàn', count: areaFilteredTables.length },
                {
                  key: 'BILLING',
                  label: 'Chờ tính tiền',
                  count: billingCount,
                  activeClass: 'bg-rose-600 text-white',
                },
                {
                  key: 'OCCUPIED',
                  label: 'Đang dùng',
                  count: occupiedCount,
                  activeClass: 'bg-amber-500 text-white',
                },
                {
                  key: 'RESERVED',
                  label: 'Đặt trước',
                  count: reservedCount,
                  activeClass: 'bg-indigo-600 text-white',
                },
                {
                  key: 'EMPTY',
                  label: 'Trống',
                  count: emptyCount,
                  activeClass: 'bg-slate-700 text-white',
                },
              ].map((st) => (
                <button
                  key={st.key}
                  onClick={() => setTableStatusFilter(st.key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    tableStatusFilter === st.key
                      ? st.activeClass || 'bg-slate-800 text-white'
                      : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>
                    {st.label} ({st.count})
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* LƯỚI SƠ ĐỒ BÀN */}
          <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:none]">
            {activeArea === 'ALL' ? (
              <p className="flex min-h-24 items-center justify-center text-sm text-slate-500">Chọn khu vực để xem sơ đồ bàn.</p>
            ) : loading && safeAreas.length === 0 ? (
              <LoadingState tone="cashier" variant="cards" message="Đang tải danh sách bàn…" className="p-4 sm:p-5" />
            ) : displayedTables.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-400 text-xs">
                Không có bàn nào khớp bộ lọc hiện tại
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                {displayedTables.map((table, idx) => {
                  const tableTitle =
                    table?.tableName || `Bàn ${table?.id || idx + 1}`;
                  const isSelected = selectedTable?.id === table?.id;
                  const isOccupied = [
                    'IN_USE',
                    'OCCUPIED',
                    'SERVED',
                    'PAYMENT_REQUESTED',
                    'BILLING',
                  ].includes(table?.status);
                  const isAllPaid =
                    isOccupied &&
                    table.totalBillsCount > 0 &&
                    table.unpaidBillsCount === 0;
                  const isPaymentRequested =
                    !isAllPaid &&
                    (table?.status === 'PAYMENT_REQUESTED' ||
                      table?.status === 'BILLING');
                  const isReserved = table?.status === 'RESERVED';
                  const isOutOfService = table?.status === 'OUT_OF_SERVICE';

                  const displayAmt = Number(
                    isAllPaid
                      ? table.sessionTotalAmount
                      : table.unpaidAmount || table.totalAmount || 0
                  ).toLocaleString('vi-VN');

                  return (
                    <div
                      key={`cashier-table-${table?.id || idx}`}
                      role="button"
                      tabIndex={0}
                      aria-pressed={isSelected}
                      onClick={() => handleSelectTable(table)}
                      onKeyDown={(event) => {
                        if (event.key !== 'Enter' && event.key !== ' ') return;
                        event.preventDefault();
                        void handleSelectTable(table);
                      }}
                      className={`relative flex min-h-28 min-w-0 cursor-pointer flex-col justify-between gap-2 rounded-xl border p-2.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#996b37] sm:p-3 ${
                        isSelected
                          ? 'ring-4 ring-emerald-500/30 border-emerald-600'
                          : ''
                      } ${
                        isAllPaid
                          ? 'bg-emerald-50/80 border-emerald-400 text-emerald-950 shadow-sm'
                          : isPaymentRequested
                          ? 'bg-rose-50 border-rose-400 text-rose-900'
                          : isOccupied
                          ? 'bg-amber-50/80 border-amber-300 text-amber-900'
                          : isReserved
                          ? 'bg-indigo-50/80 border-indigo-300 text-indigo-900'
                          : isOutOfService
                          ? 'bg-slate-100 border-slate-200 text-slate-400 opacity-75'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <button type="button" aria-label={`Xem mã QR gọi món bàn ${tableTitle}`}
                        title="Mã QR gọi món" onClick={(event) => {
                          event.stopPropagation();
                          setQrTable({ id: table.id, tableName: tableTitle });
                        }} onKeyDown={(event) => event.stopPropagation()}
                        className="absolute right-2 top-2 z-10 grid size-8 place-items-center rounded-lg border border-[#e6d6c1] bg-white/90 text-[#87532e] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#946437]">
                        <QrCode size={16} aria-hidden="true" />
                      </button>
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="text-base font-black truncate">
                          <TablePlan className="table-plan--compact mr-2" /> {tableTitle}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase shrink-0 ${
                            isAllPaid
                              ? 'bg-emerald-200 text-emerald-900'
                              : isPaymentRequested
                              ? 'bg-rose-200 text-rose-900'
                              : isOccupied
                              ? 'bg-amber-200 text-amber-900'
                              : isReserved
                              ? 'bg-indigo-200 text-indigo-900'
                              : isOutOfService
                              ? 'bg-slate-200 text-slate-600'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {isAllPaid
                            ? '✓ Chờ dọn'
                            : isPaymentRequested
                            ? '💰 Báo tính tiền'
                            : isOccupied
                            ? 'Đang dùng'
                            : isReserved
                            ? 'Đặt trước'
                            : isOutOfService
                            ? 'Ngưng phục vụ'
                            : 'Trống'}
                        </span>
                      </div>

                      {isOccupied && table.totalBillsCount > 1 && (
                        <div>
                          <span className="inline-flex items-center gap-1 bg-slate-800 text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                            <Receipt size={10} />
                            <span>{table.totalBillsCount} hóa đơn</span>
                          </span>
                        </div>
                      )}

                      <div>
                        {isOccupied ? (
                          <div>
                            {table.customerName && (
                              <p className="text-[11px] font-bold text-indigo-700 truncate">
                                👤 {table.customerName}
                              </p>
                            )}
                            <p className="text-[11px] text-slate-500">
                              {isAllPaid
                                ? `${table.totalBillsCount} bill đã thu`
                                : table.unpaidBillsCount > 0
                                ? `Còn ${table.unpaidBillsCount} bill chưa thu`
                                : `Mã đơn: #${table?.activeOrderId || '---'}`}
                            </p>
                            <p
                              translate="no"
                              className="text-base font-black text-emerald-600 mt-0.5"
                            >
                              <span>{displayAmt}đ</span>
                            </p>
                          </div>
                        ) : isReserved ? (
                          <div className="space-y-0.5">
                            <p className="text-xs text-indigo-700 font-bold truncate">
                              {table.bookingInfo?.customerName ||
                                'Đã giữ chỗ cho khách'}
                            </p>
                            {table.bookingInfo?.bookingTime && (
                              <p className="text-[11px] text-indigo-500 font-semibold">
                                Giờ đến:{' '}
                                {formatTimeShort(table.bookingInfo.bookingTime)}
                              </p>
                            )}
                          </div>
                        ) : isOutOfService ? (
                          <p className="text-xs text-slate-400 italic">
                            Bàn tạm bảo trì
                          </p>
                        ) : (
                          <p className="text-xs text-slate-400 italic">
                            Sẵn sàng đón khách
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* --- CỘT PHẢI: TOÀN BỘ HÓA ĐƠN PHIÊN BÀN & THANH TOÁN --- */}
        <div className={`min-w-0 overflow-hidden rounded-2xl border border-[#e6d6c1] bg-white lg:flex lg:min-h-0 lg:flex-col ${selectedTable ? 'flex flex-col' : 'hidden'}`}>
          {selectedTable ? (
            <div
              key={`cashier-selected-table-${selectedTable.id}`}
              className="flex-1 flex flex-col overflow-hidden"
            >
              <div className="p-4 border-b bg-slate-50 flex justify-between items-center gap-2">
                <div className="min-w-0">
                  <button type="button" aria-label="Về danh sách bàn" onClick={() => void handleSelectTable(null)}
                    className="mb-2 grid size-11 place-items-center rounded-xl border border-[#e6d6c1] bg-[#fffbf6] text-[#513620] lg:hidden">
                    <ChevronLeft size={20} aria-hidden="true" />
                  </button>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-lg text-slate-800">
                      {selectedTable?.tableName}
                    </h2>
                    {isOrderPaid && (
                      <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300">
                        ✓ Đã thanh toán
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    <span>
                      {sessionBills.length > 0
                        ? `${sessionBills.filter((bill) => isPaidStatus(bill.paymentStatus)).length} hóa đơn trong phiên`
                        : `Mã đơn: #${
                            orderDetails?.activeOrderId ||
                            orderDetails?.orderId ||
                            selectedTable?.activeOrderId ||
                            '---'
                          }`}
                    </span>
                    {orderDetails?.sessionStartTime && (
                      <span>
                        {' '}
                        • Mở lúc {formatTimeShort(orderDetails.sessionStartTime)}
                      </span>
                    )}
                    {(orderDetails?.waiterName || selectedTable?.waiterName) && (
                      <span>
                        {' '}
                        • PV:{' '}
                        {orderDetails?.waiterName || selectedTable?.waiterName}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex shrink-0 flex-wrap items-center justify-end gap-1">
                  {hasCashierPrivilege && !['RESERVED','PAYMENT_REQUESTED','OUT_OF_SERVICE'].includes(selectedTable.status) && (
                    <button type="button" className={cashierTool} onClick={() => setCreateOrderMode('TABLE')}>Gọi món</button>
                  )}
                  <button
                    onClick={() =>
                      fetchTableOrderDetails(selectedTable.id, false)
                    }
                    className="p-1.5 text-slate-400 hover:text-emerald-600 rounded-lg transition cursor-pointer"
                    title="Tải lại đơn hàng"
                  >
                    <RefreshCw
                      size={15}
                      className={orderLoading ? 'animate-spin' : ''}
                    />
                  </button>
                  <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    <span>{orderItems.length} món</span>
                  </span>
                </div>
              </div>

              {activeBookingInfo && (
                <div className="px-4 py-2.5 bg-indigo-600 text-white border-b border-indigo-700 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-black truncate">
                      📅 Đặt bàn #{activeBookingInfo.bookingId}:{' '}
                      {activeBookingInfo.customerName}
                    </p>
                    <p className="text-[11px] text-indigo-100 truncate">
                      Giờ đến: {formatTimeShort(activeBookingInfo.bookingTime)}
                      {activeBookingInfo.customerPhone
                        ? ` • ${activeBookingInfo.customerPhone}`
                        : ''}
                      {activeBookingInfo.hasPreOrder ? ' • Có đặt món trước' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenBookingModal}
                    className="px-2.5 py-1 bg-white text-indigo-700 rounded-lg text-[10px] font-black shrink-0 cursor-pointer"
                  >
                    <span>Chi tiết</span>
                  </button>
                </div>
              )}

              {(orderDetails?.customerName ||
                selectedTable?.customerName ||
                orderDetails?.customerEmail) && (
                <div className="px-4 py-2.5 bg-indigo-50/80 border-b border-indigo-100 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-black text-indigo-900 truncate">
                      👤{' '}
                      {orderDetails?.customerName ||
                        selectedTable?.customerName ||
                        'Khách thành viên'}
                    </p>
                    <p className="text-[11px] text-indigo-700 truncate">
                      {[
                        orderDetails?.customerPhone ||
                          selectedTable?.customerPhone,
                        orderDetails?.customerEmail ||
                          selectedTable?.customerEmail,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </p>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                      orderDetails?.customerId || selectedTable?.customerId
                        ? 'bg-emerald-600 text-white'
                        : 'bg-indigo-600 text-white'
                    }`}
                  >
                    {orderDetails?.customerId || selectedTable?.customerId
                      ? 'Thành viên • Tích điểm'
                      : 'Khách bàn'}
                  </span>
                </div>
              )}

              {/* DANH SÁCH HÓA ĐƠN TRONG PHIÊN */}
              <div className="flex-1 space-y-3 bg-slate-50/30 p-3 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:none]">
                {orderLoading ? (
                  <LoadingState tone="cashier" variant="rows" message="Đang tải đơn trong phiên…" className="p-4 sm:p-5" />
                ) : sessionBills.length > 0 ? (
                  sessionBills.map((bill, bIdx) => {
                    const billPayStatus = String(
                      bill.paymentStatus || 'UNPAID'
                    ).toUpperCase();
                    const isBillPaid = isPaidStatus(billPayStatus);
                    const isBillPartial = billPayStatus === 'PARTIALLY_PAID';
                    const billItems = Array.isArray(bill.items)
                      ? bill.items
                      : [];
                    const billTotalFormatted = Number(
                      bill.totalAmount || 0
                    ).toLocaleString('vi-VN');

                    return (
                      <details
                        key={`cashier-bill-${bill.source}-${bill.orderId ?? bIdx}`}
                        className={`group rounded-2xl border overflow-hidden ${
                          isBillPaid
                            ? 'border-emerald-200 bg-emerald-50/20'
                            : 'border-amber-200 bg-amber-50/20'
                        }`}
                      >
                        <summary
                          className={`px-3 py-2 border-b flex cursor-pointer list-none [&::-webkit-details-marker]:hidden items-center justify-between gap-2 ${
                            isBillPaid
                              ? 'bg-emerald-50 border-emerald-200'
                              : 'bg-amber-50 border-amber-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-black text-slate-800">
                                {isBillPaid ? 'Hóa đơn' : 'Đơn tại bàn'} #{bill.orderId}
                              </span>
                              {bill.paymentMethod && (
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white text-slate-600 border border-slate-200">
                                  {bill.paymentMethod === 'CASH' ? 'Tiền mặt' : bill.paymentMethod === 'PAYPAL' ? 'PayPal' : bill.paymentMethod}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500 font-semibold">
                              <span>
                                {bill.startTime
                                  ? `Tạo: ${formatTimeShort(bill.startTime)} • `
                                  : ''}
                              </span>
                              <span>
                                {bill.unservedCount > 0
                                  ? `Còn ${bill.unservedCount} món chưa giao`
                                  : 'Đã giao đủ món'}
                              </span>
                            </p>
                          </div>

                          <div className="text-right shrink-0 flex items-center gap-2">

                            <div>
                              <span
                                className={`inline-block text-[10px] font-black px-2 py-0.5 rounded-full ${
                                  isBillPaid
                                    ? 'bg-emerald-600 text-white'
                                    : isBillPartial
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-amber-500 text-white'
                                }`}
                              >
                                {billPayStatus === 'PAID_ADVANCE'
                                  ? 'TRẢ TRƯỚC'
                                  : isBillPaid
                                  ? 'ĐÃ TRẢ'
                                  : isBillPartial
                                  ? 'TRẢ 1 PHẦN'
                                  : 'CHƯA TRẢ'}
                              </span>
                              <p
                                translate="no"
                                className="text-xs font-black text-slate-800 mt-0.5"
                              >
                                <span>{billTotalFormatted}đ</span>
                              </p>
                            </div>
                          </div>
                          <span aria-hidden="true" className="shrink-0 text-xs text-slate-600">
                            <span className="group-open:hidden">Mở</span><span className="hidden group-open:inline">Thu gọn</span>
                          </span>
                        </summary>

                        {hasCashierPrivilege && payableBills.length > 1 && payableBills.includes(bill) && (
                          <div className="p-2">
                            <PaymentActions disabled={paymentBusy} cashRequested={bill.cashRequested} onPay={(method) => handleCheckout(method, bill)} />
                          </div>
                        )}
                        <div className="p-2.5 space-y-2">
                            {isBillPaid && (
                              <button
                                type="button"
                                onClick={() =>
                                  handlePreviewInvoice(bill.orderId)
                                }
                                className="p-1.5 bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 rounded-lg transition cursor-pointer"
                                aria-label="Xem chi tiết hóa đơn"
                              >
                                <Printer size={13} />
                              </button>
                            )}
                          {billItems.map((item, idx) => {
                            const itemName =
                              item?.productName ||
                              item?.product?.name ||
                              'Tên món';
                            const itemQty = item?.quantity || 1;
                            const itemSize = item?.sizeName
                              ? ` (${item.sizeName})`
                              : '';
                            const itemPrice = Number(item?.price || 0);
                            const itemNote = item?.note;
                            const itemStatus = item?.status;
                            const isCancelled =
                              String(itemStatus || '').toUpperCase() ===
                              'CANCELLED';
                            const canEditItem = !isBillPaid && !bill?.cashRequested &&
                              ['AWAITING_CONFIRMATION', 'PENDING'].includes(String(itemStatus || '').toUpperCase()) &&
                              Boolean(item?.itemId || item?.id);

                            return (
                              <div
                                key={`cashier-item-${bill.source}-${
                                  item?.itemId || item?.id || idx
                                }`}
                                className={`p-2.5 rounded-xl border transition ${
                                  isCancelled
                                    ? 'bg-slate-100/60 border-slate-200 opacity-60'
                                    : 'bg-white border-slate-200'
                                }`}
                              >
                                <div className="flex justify-between items-start gap-2">
                                  <div
                                    className={`flex-1 min-w-0 ${canEditItem ? 'cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c99d63]' : ''}`}
                                    onClick={canEditItem ? () => setEditingOrderItem({ item: { ...item, source: item.source || bill.source }, bill }) : undefined}
                                    onKeyDown={canEditItem ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setEditingOrderItem({ item: { ...item, source: item.source || bill.source }, bill }); } } : undefined}
                                    role={canEditItem ? 'button' : undefined}
                                    tabIndex={canEditItem ? 0 : undefined}
                                    aria-label={canEditItem ? `Sửa ${itemName}` : undefined}
                                  >
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <p
                                        className={`font-bold text-slate-800 text-xs ${
                                          isCancelled ? 'line-through' : ''
                                        }`}
                                      >
                                        <span>
                                          {itemName}
                                          {itemSize}
                                        </span>
                                      </p>
                                      {item?.isCombo && (
                                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200">
                                          COMBO
                                        </span>
                                      )}
                                      {renderItemStatusBadge(itemStatus)}
                                    </div>

                                    {renderToppingsLine(item?.toppings)}

                                    <p
                                      translate="no"
                                      className="text-[11px] text-slate-500 mt-1"
                                    >
                                      <span className="font-bold text-amber-600">
                                        x{itemQty}
                                      </span>
                                      <span>
                                        {' '}
                                        | Đơn giá:{' '}
                                        {formatMoneyVnd(itemPrice)}
                                      </span>
                                    </p>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span
                                      translate="no"
                                      className={`font-black text-xs ${
                                        isCancelled
                                          ? 'line-through text-slate-400'
                                          : 'text-slate-800'
                                      }`}
                                    >
                                      {formatMoneyVnd((itemPrice * itemQty))}
                                    </span>
                                  </div>
                                </div>

                                {itemNote && (
                                  <div className="text-[11px] bg-amber-50 text-amber-900 p-1.5 rounded-lg border border-amber-200/60 italic mt-1.5">
                                    <span>💬 Ghi chú: {itemNote}</span>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </details>
                    );
                  })
                ) : (
                  <p className="text-xs text-slate-400 text-center py-16">
                    Chưa có món nào trong đơn này
                  </p>
                )}
              </div>

              {/* PHẦN TỔNG TIỀN & CHỐT THANH TOÁN */}
              <div className="p-4 border-t bg-slate-50 space-y-3">
                {isOrderPaid && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] font-bold text-emerald-800 flex items-center gap-2">
                    <CheckCircle2
                      size={15}
                      className="text-emerald-600 shrink-0"
                    />
                    <span>
                      Tất cả hóa đơn của bàn đã thanh toán hoàn tất. Đang chờ
                      nhân viên phục vụ dọn bàn.
                    </span>
                  </div>
                )}

                {!isOrderPaid &&
                  validItemsForBill.length > 0 &&
                  unservedCount > 0 && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] font-bold text-amber-800 flex items-center gap-2">
                      <AlertCircle
                        size={15}
                        className="text-amber-600 shrink-0"
                      />
                      <span>Còn {unservedCount} món chưa bưng ra bàn.</span>
                    </div>
                  )}

                {!isOrderPaid && hasUnpaidBills && hasCashierPrivilege && (
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <UserPlus
                          size={16}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                        />
                        <input
                          type="text"
                          placeholder="Email hoặc SĐT để gắn thành viên"
                          value={customerIdentifier}
                          onChange={(e) =>
                            setCustomerIdentifier(e.target.value)
                          }
                          className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs font-medium focus:outline-none focus:border-emerald-500"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAssignCustomerToTable}
                        disabled={
                          actionLoading || !customerIdentifier.trim()
                        }
                        className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center gap-1 transition cursor-pointer shrink-0"
                        title="Gắn tài khoản khách vào bàn ngay"
                      >
                        <UserCheck size={14} />
                        <span>Gắn khách</span>
                      </button>
                    </div>
                    <div className="flex justify-end">
                      <QuickCreateCustomer onCreated={handleAssignCustomerToTable} disabled={actionLoading}
                        label="Tạo tài khoản khách" />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {sessionBills.filter((bill) => bill.paymentStatus === 'UNPAID').map((bill) => (
                        <StaffVoucherPicker key={`${bill.source}-${bill.orderId}`} order={bill}
                          showOrderLabel value={bill.voucherCode} onPick={(code) => handleApplyVoucher(bill, code)}
                          disabled={actionLoading || bill.paypalPending}
                          className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50" />
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-1.5 text-xs">
                  {paidAmount > 0 && unpaidAmount > 0 && (
                    <div className="space-y-1 pb-1.5 border-b border-slate-100">
                      <div className="flex justify-between text-slate-500">
                        <span>Tổng cả phiên:</span>
                        <span translate="no" className="font-bold">
                          {formatMoneyVnd(sessionTotalAmount)}
                        </span>
                      </div>
                      <div className="flex justify-between text-emerald-700 font-bold">
                        <span>Đã thu trước đó:</span>
                        <span translate="no">
                          {formatMoneyVnd(paidAmount)}
                        </span>
                      </div>
                    </div>
                  )}

                  {unpaidBill && unpaidBill.discountAmount > 0 && (
                    <div className="flex justify-between text-emerald-600">
                      <span>
                        Voucher giảm giá{' '}
                        {orderDetails?.voucherCode
                          ? `(${orderDetails.voucherCode})`
                          : ''}
                        :
                      </span>
                      <span translate="no" className="font-bold">
                        -{formatMoneyVnd(Number(unpaidBill.discountAmount))}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between items-center pt-1">
                    <span className="font-bold text-slate-700 text-sm">
                      {isOrderPaid ? 'Tổng đã thực thu:' : 'Cần thanh toán:'}
                    </span>
                    <span
                      translate="no"
                      className="text-2xl font-black text-emerald-600"
                    >
                      {formatMoneyVnd(isOrderPaid ? sessionTotalAmount : unpaidAmount)}
                    </span>
                  </div>
                </div>

                {isOrderPaid ? (
                  <button
                    type="button"
                    onClick={() => handlePreviewInvoice()}
                    disabled={actionLoading}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md transition cursor-pointer"
                  >
                    <Printer size={18} />
                    <span>Xem chi tiết hóa đơn</span>
                  </button>
                ) : hasCashierPrivilege && unpaidBill && (
                  <PaymentActions disabled={paymentBusy} cashRequested={unpaidBill.cashRequested} onPay={handleCheckout} />
                )}
              </div>
            </div>
          ) : (
            <div className="flex-1 p-6 flex flex-col items-center justify-center text-slate-400 gap-3 text-center">
              <Receipt size={48} className="opacity-30" />
              <div>
                <p className="font-bold text-slate-600 text-sm">
                  Chưa chọn bàn nào
                </p>
                <p className="text-xs text-slate-400 mt-1 max-w-xs">
                  Vui lòng chọn một bàn trên sơ đồ để xem đơn trong phiên và
                  chốt thanh toán.
                </p>
              </div>
            </div>
          )}
        </div>
      </main>)}

      <StaffInvoiceDialog invoice={showPrintModal ? officialInvoice : null} theme="light"
        onClose={() => setShowPrintModal(false)} />

      {showHistoryModal && <CashierShiftInvoicesDialog onClose={() => setShowHistoryModal(false)} />}

      {/* --- MODAL TỔNG KẾT DOANH THU TRONG CA --- */}
      {showShiftModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full overflow-hidden border border-slate-100 flex flex-col max-h-[88vh]">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Receipt size={18} className="text-emerald-400" />
                <span className="font-extrabold text-sm">
                  Tổng kết doanh thu trong ca
                </span>
              </div>
              <button
                onClick={() => setShowShiftModal(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex justify-end border-b bg-slate-50 px-4 py-2">
              <button type="button" onClick={() => { setShowShiftModal(false); setShowHistoryModal(true); }}
                className=" rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800">
                Xem hóa đơn trong ca
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-5">
              {shiftLoading ? (
                <div className="py-10 flex items-center justify-center text-slate-400 gap-2">
                  <RefreshCw
                    className="animate-spin text-emerald-600"
                    size={22}
                  />
                  <span className="text-xs font-bold">
                    Đang tổng hợp số liệu ca...
                  </span>
                </div>
              ) : (
                revenueSummary && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200">
                      <p className="text-[11px] font-bold text-slate-500">
                        Đã thu ({revenueSummary.paidOrdersCount || 0} đơn)
                      </p>
                      <p className="text-base font-black text-slate-900 mt-1">
                        {Number(
                          revenueSummary.totalOrderRevenue || 0
                        ).toLocaleString('vi-VN')}
                        đ
                      </p>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200">
                      <p className="text-[11px] font-bold text-emerald-700">
                        Tiền mặt đã thu trong ca
                      </p>
                      <p className="text-base font-black text-emerald-800 mt-1">
                        {Number(
                          revenueSummary.cashRevenue || 0
                        ).toLocaleString('vi-VN')}
                        đ
                      </p>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200">
                      <p className="text-[11px] font-bold text-blue-700">
                        Doanh thu PayPal
                      </p>
                      <p className="text-base font-black text-blue-800 mt-1">
                        {Number(
                          revenueSummary.paypalRevenue || 0
                        ).toLocaleString('vi-VN')}
                        đ
                      </p>
                    </div>

                    {canViewCashVouchers && revenueSummary.netCashFlow !== null && <>
                    <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200">
                      <p className="text-[11px] font-bold text-teal-700">
                        Phiếu thu đã duyệt
                      </p>
                      <p className="text-base font-black text-teal-800 mt-1">
                        +
                        {Number(
                          revenueSummary.approvedReceipts || 0
                        ).toLocaleString('vi-VN')}
                        đ
                      </p>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200">
                      <p className="text-[11px] font-bold text-rose-700">
                        Phiếu chi đã duyệt
                      </p>
                      <p className="text-base font-black text-rose-800 mt-1">
                        -
                        {Number(
                          revenueSummary.approvedPayments || 0
                        ).toLocaleString('vi-VN')}
                        đ
                      </p>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-amber-50 border-2 border-amber-400">
                      <p className="text-[11px] font-extrabold text-amber-800">
                        Biến động tiền mặt trong ca
                      </p>
                      <p className="text-lg font-black text-amber-900 mt-1">
                        {Number(
                          revenueSummary.netCashFlow || 0
                        ).toLocaleString('vi-VN')}
                        đ
                      </p>
                    </div>
                    </>}
                  </div>
                )
              )}

            </div>
          </div>
        </div>
      )}

      {/* --- MODAL QUẢN LÝ ĐẶT BÀN (STAFF BOOKING API) --- */}
      {showBookingModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-4xl w-full overflow-hidden border border-slate-100 flex flex-col max-h-[92dvh]">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900 p-3 text-white sm:p-4">
              <div className="flex items-center gap-2">
                <CalendarCheck size={18} className="text-indigo-400" />
                <span className="font-extrabold text-sm">
                  Quản Lý Yêu Cầu Đặt Bàn (Booking)
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={bookingDateFilter}
                  onChange={(e) => {
                    setBookingDateFilter(e.target.value);

                  }}
                  className="bg-slate-800 border border-slate-700 text-white rounded-lg px-2.5 py-1 text-xs font-bold"
                  title="Lọc theo ngày đặt bàn"
                />
                {bookingDateFilter && (
                  <button
                    onClick={() => {
                      setBookingDateFilter('');

                    }}
                    className="text-[11px] text-amber-300 hover:underline cursor-pointer"
                  >
                    Tất cả ngày
                  </button>
                )}
                <button
                  onClick={() =>
                    fetchBookings(false, cashierId)
                  }
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-300 hover:text-white transition cursor-pointer"
                  title="Làm mới"
                >
                  <RefreshCw
                    size={16}
                    className={bookingLoading ? 'animate-spin' : ''}
                  />
                </button>
                <button
                  onClick={() => setShowBookingModal(false)}
                  className="p-1.5 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white transition cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {currentUserRole === 'CASHIER' && !bookingActionsAllowed && (
              <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900">
                {cashierShiftLoading
                  ? 'Đang kiểm tra trạng thái ca làm…'
                  : 'Thu ngân cần chấm công vào ca để duyệt, từ chối hoặc check-in lịch đặt bàn.'}
              </div>
            )}

            <div className="p-3 bg-slate-50 border-b flex gap-2 overflow-x-auto">
              {[
                { key: 'ALL', label: `Tất cả (${bookings.length})` },
                {
                  key: 'PENDING',
                  label: `Chờ duyệt (${pendingBookingsCount})`,
                },
                { key: 'APPROVED', label: 'Đã duyệt' },
                { key: 'CANCEL_REQUESTED', label: 'Yêu cầu hủy' },
                { key: 'COMPLETED', label: 'Đã nhận bàn' },
                { key: 'REJECTED', label: 'Từ chối' },
                { key: 'CANCELLED', label: 'Đã hủy' },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setBookingFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                    bookingFilter === tab.key
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            <div className="flex-1 p-4 overflow-y-auto space-y-3.5">
              {!bookingLoading && !bookingError && <BookingCalendar bookings={groupBookingCalendarRows(bookings)} day={bookingDateFilter || getBookingDay()}
                onDayChange={setBookingDateFilter} statusFilter={bookingFilter} />}
              {bookingLoading ? (
                <LoadingState tone="cashier" variant="rows" message="Đang tải danh sách đặt bàn…" className="p-4 sm:p-5" />
              ) : bookingError ? (
                  <div role="alert" className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                    <p>{bookingError}</p>
                    <button type="button" onClick={() => fetchBookings(false, cashierId)} className="font-semibold underline">Thử lại</button>
                  </div>
                ) : filteredBookings.length === 0 ? (
                <div className="py-12 text-center text-slate-400 text-xs">
                  Không có yêu cầu đặt bàn nào trong mục này
                </div>
              ) : (
                groupBookingRows(filteredBookings).map((b) => {
                  const bookingId = b.bookingId ?? b.id;
                  const st = String(b.status || '').toUpperCase();
                  const checkInState = getBookingCheckInState(b.bookingTime, bookingNow);
                  const bkPayStatus = String(
                    b.paymentStatus || 'UNPAID'
                  ).toUpperCase();
                  const orderedItems = Array.isArray(b.orderedItems)
                    ? b.orderedItems
                    : Array.isArray(b.items)
                    ? b.items
                    : [];
                  const isPrepaid =
                    Boolean(b.isPrepaid) || isPaidStatus(bkPayStatus);
                  const isPartialPaid = bkPayStatus === 'PARTIALLY_PAID';

                  return (
                    <div
                      key={bookingId}
                      id={`booking-detail-${b.groupBookingId ?? bookingId}`}
                      className="p-4 rounded-2xl border border-slate-200 bg-white space-y-3 shadow-2xs"
                    >
                      <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-black text-sm text-slate-800">
                              #{bookingId} • {b.customerName || 'Khách đặt bàn'}
                            </span>

                            <span
                              className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                st === 'PENDING'
                                  ? 'bg-amber-100 text-amber-800'
                                  : st === 'APPROVED'
                                  ? 'bg-indigo-100 text-indigo-800'
                                  : st === 'CANCEL_REQUESTED'
                                  ? 'bg-orange-100 text-orange-800'
                                  : st === 'COMPLETED'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {st === 'PENDING'
                                ? 'Chờ duyệt'
                                : st === 'APPROVED'
                                ? 'Đã duyệt'
                                : st === 'CANCEL_REQUESTED'
                                ? 'Yêu cầu hủy'
                                : st === 'COMPLETED'
                                ? 'Đã nhận bàn'
                                : st === 'REJECTED'
                                ? 'Đã từ chối'
                                : st === 'CANCELLED'
                                ? 'Đã hủy'
                                : st}
                            </span>

                            {Boolean(b.hasPendingItemUpdate) && (
                              <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200">
                                ✏️ Chờ duyệt đổi món
                              </span>
                            )}

                            {orderedItems.length > 0 && (
                              <span
                                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                  isPrepaid
                                    ? 'bg-emerald-600 text-white'
                                    : isPartialPaid
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-amber-500 text-white'
                                }`}
                              >
                                {isPrepaid
                                  ? `Đã trả trước (${b.paymentMethod || 'ONLINE'})`
                                  : isPartialPaid
                                  ? 'Đã cọc 1 phần'
                                  : 'Đặt món - Chưa trả'}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 font-semibold">
                            <span className="inline-flex items-center gap-1">
                              <Phone size={12} className="text-emerald-600" />
                              <span>{b.customerPhone || 'Chưa có SĐT'}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Mail size={12} className="text-indigo-600" />
                              <span>{b.customerEmail || 'Chưa có Email'}</span>
                            </span>
                          </div>

                          <p className="text-xs text-slate-600">
                            Bàn:{' '}
                            <strong>
                              {b.tableName ||
                                (b.tableId
                                  ? `Bàn #${b.tableId}`
                                  : 'Chưa xếp bàn')}
                            </strong>
                            {b.areaName ? ` (${b.areaName})` : ''}
                            {b.numberOfPeople
                              ? ` • ${b.numberOfPeople} khách`
                              : b.tableCapacity
                              ? ` • Sức chứa ${b.tableCapacity} khách`
                              : ''}
                            {b.orderDetailId
                              ? ` • Đơn #${b.orderDetailId}`
                              : ''}
                          </p>

                          {b.bookingTime && (
                            <p className="text-xs text-slate-500">
                              Thời gian đến:{' '}
                              <strong>
                                {new Date(b.bookingTime).toLocaleString('vi-VN')}
                              </strong>
                              {b.expectedEndTime
                                ? ` → ${formatTimeShort(b.expectedEndTime)}`
                                : ''}
                            </p>
                          )}

                          {b.note && (
                            <p className="text-[11px] text-amber-700 italic">
                              Ghi chú: {b.note}
                            </p>
                          )}

                          {b.cancelReason && (
                            <p className="text-[11px] text-rose-600 font-semibold">
                              Lý do hủy / từ chối: {b.cancelReason}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {bookingActionsAllowed && st === 'CANCEL_REQUESTED' && (
                            <button type="button" onClick={() => handleBookingAction(bookingId, 'approve-cancel')} disabled={actionLoading} className="rounded-xl bg-rose-600 px-3 py-2 text-xs font-bold text-white">
                              Duyệt hủy
                            </button>
                          )}
                          {bookingActionsAllowed && st === 'PENDING' && (
                            <>
                              <button
                                onClick={() =>
                                  handleBookingAction(bookingId, 'approve')
                                }
                                disabled={actionLoading}
                                className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 size={14} />
                                <span>Duyệt</span>
                              </button>
                              <button
                                onClick={() =>
                                  handleBookingAction(bookingId, 'reject')
                                }
                                disabled={actionLoading}
                                className="px-3 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle size={14} />
                                <span>Từ chối</span>
                              </button>
                            </>
                          )}
                          {st === 'APPROVED' && checkInState === 'EARLY' && (
                            <p className="text-xs font-semibold text-slate-600">{earlyCheckInNote}</p>
                          )}
                          {bookingActionsAllowed && st === 'APPROVED' && checkInState === 'OPEN' && !b.groupBookingId && (
                            <>
                              <select
                                value={bookingTableOverrides[bookingId] || ''}
                                onChange={(e) =>
                                  setBookingTableOverrides((prev) => ({
                                    ...prev,
                                    [bookingId]: e.target.value,
                                  }))
                                }
                                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-bold text-slate-700"
                              >
                                <option value="">
                                  {b.tableId
                                    ? `Giữ ${b.tableName || `Bàn #${b.tableId}`}`
                                    : '-- Chọn bàn trống --'}
                                </option>
                                {emptyTables.map((et) => (
                                  <option key={et.id} value={et.id}>
                                    {et.tableName}
                                  </option>
                                ))}
                              </select>
                              <button
                                onClick={() =>
                                  handleBookingAction(bookingId, 'check-in')
                                }
                                disabled={actionLoading}
                                className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <UserCheck size={14} />
                                <span>Nhận Bàn (Check-in)</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      <BookingGroupActions booking={b} open={bookingActionsAllowed && checkInState === 'OPEN'} busy={actionLoading}
                        onCheckIn={(id) => handleBookingAction(id, 'check-in')}
                        onCheckInGroup={(id) => handleBookingAction(id, 'check-in-group')} />
                      {orderedItems.length > 0 && (
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                              <Utensils size={13} className="text-indigo-600" />
                              <span>
                                Món khách đã đặt trước ({orderedItems.length} món)
                              </span>
                            </span>
                            {b.voucherCode && (
                              <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                                Voucher: {b.voucherCode}
                              </span>
                            )}
                          </div>

                          <div className="divide-y divide-slate-200/70">
                            {orderedItems.map((item, iIdx) => (
                              <div
                                key={`bk-item-${bookingId}-${item.itemId || iIdx}`}
                                className="py-1.5 flex items-center justify-between gap-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-slate-800">
                                      {item.productName}
                                      {item.sizeName ? ` (${item.sizeName})` : ''}
                                    </span>
                                    {item?.isCombo && (
                                      <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 border border-purple-200">
                                        COMBO
                                      </span>
                                    )}
                                    <span className="text-amber-700 font-bold">
                                      x{item.quantity}
                                    </span>
                                  </div>
                                  {renderToppingsLine(item.toppings)}
                                  {item.note && (
                                    <span className="text-[11px] text-slate-500 italic block mt-0.5">
                                      Ghi chú: {item.note}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  {renderItemStatusBadge(item.status)}
                                  <span
                                    translate="no"
                                    className="font-black text-slate-800"
                                  >
                                    {Number(
                                      item.subTotal ??
                                        Number(item.price || 0) *
                                          (item.quantity || 1)
                                    ).toLocaleString('vi-VN')}
                                    đ
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="pt-2 border-t border-dashed border-slate-300 space-y-1 text-xs">
                            {Number(b.discountAmount || 0) > 0 && (
                              <div className="flex justify-between text-emerald-700 font-semibold">
                                <span>Giảm giá Voucher:</span>
                                <span translate="no">
                                  -
                                  {formatMoneyVnd(Number(b.discountAmount))}
                                </span>
                              </div>
                            )}
                            <div className="flex justify-between items-center">
                              <span className="font-bold text-slate-600">
                                Tổng đơn đặt trước:
                              </span>
                              <span
                                translate="no"
                                className="font-black text-sm text-emerald-700"
                              >
                                {Number(
                                  b.finalAmount ?? b.totalAmount ?? 0
                                ).toLocaleString('vi-VN')}
                                đ
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* --- MODAL SỔ QUỸ: TẠO PHIẾU THU / PHIẾU CHI & DUYỆT --- */}
      {showCashVoucherModal && (canCreateCashVouchers || canViewCashVouchers) && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl shadow-2xl max-w-3xl w-full overflow-hidden border border-slate-100 flex flex-col max-h-[88vh]">
            <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
              <div className="flex items-center gap-2">
                <Wallet size={18} className="text-amber-400" />
                <span className="font-extrabold text-sm">
                  {currentUserRole === 'CASHIER' ? 'Thu / Chi trong ca' : 'Quản lý phiếu thu / chi'}
                </span>
              </div>
              <button
                onClick={() => { setOpenCashVoucherId(null); setShowCashVoucherModal(false); }}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-4 pt-3 bg-slate-50 border-b flex items-center justify-between gap-2">
              <div className="flex gap-2">
                {canCreateCashVouchers && <button
                  type="button"
                  onClick={() => { setOpenCashVoucherId(null); setCashVoucherTab('CREATE'); }}
                  className={`px-4 py-2 rounded-t-xl text-xs font-extrabold transition cursor-pointer ${
                    cashVoucherTab === 'CREATE'
                      ? 'bg-white text-slate-900 border border-b-white border-slate-200'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>+ Lập Phiếu Thu / Chi</span>
                </button>}
                {canViewCashVouchers && <button
                  type="button"
                  onClick={() => {
                    setCashVoucherTab('LIST');
                    fetchCashVouchers(
                      voucherStatusFilter,
                      voucherTypeFilter,
                      false
                    );
                  }}
                  className={`px-4 py-2 rounded-t-xl text-xs font-extrabold transition cursor-pointer ${
                    cashVoucherTab === 'LIST'
                      ? 'bg-white text-slate-900 border border-b-white border-slate-200'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span>
                    Danh sách phiếu ({cashVouchersList.length})
                  </span>
                </button>}
              </div>
            </div>

            {canCreateCashVouchers && (cashVoucherTab === 'CREATE' || !canViewCashVouchers) ? (
              <form
                onSubmit={handleCreateCashVoucher}
                className="p-5 space-y-4 overflow-y-auto"
              >
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1.5">
                    Loại phiếu sổ quỹ
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setVoucherFormType('PAYMENT')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border-2 flex items-center justify-center gap-2 transition cursor-pointer ${
                        voucherFormType === 'PAYMENT'
                          ? 'bg-rose-50 border-rose-500 text-rose-800'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <ArrowUpRight size={16} className="text-rose-600" />
                      <span>Phiếu Chi (PAYMENT)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setVoucherFormType('RECEIPT')}
                      className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border-2 flex items-center justify-center gap-2 transition cursor-pointer ${
                        voucherFormType === 'RECEIPT'
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <ArrowDownLeft size={16} className="text-emerald-600" />
                      <span>Phiếu Thu (RECEIPT)</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                    Số tiền (VNĐ)
                  </label>
                  <div className="relative">
                    <DollarSign
                      size={16}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />
                    <input
                      type="number"
                      required
                      min="1000"
                      placeholder="Ví dụ: 150000"
                      value={payoutAmount}
                      onChange={(e) => setPayoutAmount(e.target.value)}
                      className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                    {voucherFormType === 'RECEIPT'
                      ? 'Nội dung / Nguồn thu'
                      : 'Lý do chi tiền'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={
                      voucherFormType === 'RECEIPT'
                        ? 'VD: Thu tiền cọc đặt tiệc, bổ sung tiền lẻ đầu ca...'
                        : 'VD: Mua đá bi, mua sữa tươi bổ sung...'
                    }
                    value={payoutReason}
                    onChange={(e) => setPayoutReason(e.target.value)}
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                    Ghi chú chi tiết (Không bắt buộc)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Ghi chú thêm cho Quản lý / Chủ quán đối chiếu..."
                    value={voucherNote}
                    onChange={(e) => setVoucherNote(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-slate-700 uppercase mb-1">
                    {voucherFormType === 'PAYMENT'
                      ? 'Ảnh hóa đơn / chứng từ (Bắt buộc)'
                      : 'Ảnh chứng từ đính kèm (Tùy chọn)'}
                  </label>
                  <ReceiptImageField file={payoutFile} onChange={setPayoutFile} disabled={actionLoading} />
                </div>

                <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-[11px] font-semibold text-amber-800">
                  Phiếu sau khi tạo sẽ ở trạng thái{' '}
                  <strong>Chờ duyệt (PENDING)</strong> cho đến khi Quản lý,
                  Admin hoặc Chủ quán xác nhận.
                </div>

                <button
                  type="submit"
                  disabled={actionLoading}
                  className={`w-full py-3 text-white rounded-xl text-xs font-bold cursor-pointer transition ${
                    voucherFormType === 'RECEIPT'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  <span>
                    {actionLoading
                      ? 'Đang gửi phiếu...'
                      : voucherFormType === 'RECEIPT'
                      ? 'Gửi Phiếu Thu Chờ Duyệt'
                      : 'Gửi Phiếu Chi Chờ Duyệt'}
                  </span>
                </button>
              </form>
            ) : (
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className="p-3 bg-slate-50 border-b flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { val: '', label: 'Tất cả trạng thái' },
                      { val: 'PENDING', label: 'Chờ duyệt' },
                      { val: 'APPROVED', label: 'Đã duyệt' },
                      { val: 'REJECTED', label: 'Từ chối' },
                    ].map((s) => (
                      <button
                        key={`st-${s.val}`}
                        type="button"
                        onClick={() => {
                          setVoucherStatusFilter(s.val);
                          fetchCashVouchers(s.val, voucherTypeFilter, false);
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          voucherStatusFilter === s.val
                            ? 'bg-slate-900 text-white'
                            : 'bg-white border border-slate-200 text-slate-600'
                        }`}
                      >
                        <span>{s.label}</span>
                      </button>
                    ))}
                  </div>

                  <select
                    value={voucherTypeFilter}
                    onChange={(e) => {
                      setVoucherTypeFilter(e.target.value);
                      fetchCashVouchers(
                        voucherStatusFilter,
                        e.target.value,
                        false
                      );
                    }}
                    className="bg-white border border-slate-200 rounded-lg px-2.5 py-1 text-[11px] font-bold text-slate-700"
                  >
                    <option value="">Tất cả loại phiếu</option>
                    <option value="RECEIPT">Phiếu Thu</option>
                    <option value="PAYMENT">Phiếu Chi</option>
                  </select>
                </div>

                <div className="flex-1 p-4 overflow-y-auto space-y-3">
                  {cashVouchersLoading ? (
                    <div className="py-12 flex items-center justify-center text-slate-400 gap-2">
                      <RefreshCw
                        className="animate-spin text-emerald-600"
                        size={22}
                      />
                      <span className="text-xs font-bold">
                        Đang tải danh sách phiếu...
                      </span>
                    </div>
                  ) : cashVouchersError ? (
                    <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{cashVouchersError}</p>
                  ) : cashVouchersList.length === 0 ? (
                    <div className="py-12 text-center text-slate-500 text-xs">
                      {currentUserRole === 'CASHIER' ? 'Chưa có phiếu thu / chi phù hợp trong ca.' : 'Chưa có phiếu thu / chi phù hợp.'}
                    </div>
                  ) : (
                    <CashVoucherRows vouchers={cashVouchersList} light onOpen={(voucher) => setOpenCashVoucherId(voucher.id)} />
                  )}
                </div>
                {openCashVoucher && canViewCashVouchers && (
                  <CashVoucherDetails
                    key={JSON.stringify([openCashVoucher.id, openCashVoucher.status, openCashVoucher.approvedAt, openCashVoucher.note, openCashVoucher.receiptImageUrl])}
                    voucherId={openCashVoucher.id} onClose={() => setOpenCashVoucherId(null)} />
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
