import ActionNotice from '../../../../components/ActionNotice';
import StaffAreaGrid, { StaffActivityBack } from '../shared/StaffAreaGrid';
import useStaffAreas from '../shared/useStaffAreas';
import TablePlan from '../../../../components/TablePlan';
import TableQrDialog from '../../../../components/TableQrDialog';
import { formatVND as formatMoneyVnd } from '../../../../utils/money';
import LoadingState from '../../../../components/LoadingState';
import { StaffVoucherPicker } from '../../../../components/VoucherPickerButton';
import StaffTakeawayView from '../shared/StaffTakeawayView';
import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { WaiterOrderDraft, WaiterOrderMenu } from './WaiterTableOrder';
import StaffActivityHeader from '../../../../components/StaffActivityHeader';
import StaffActivityTabs from '../shared/StaffActivityTabs';
import StaffActivityNotifications from '../shared/StaffActivityNotifications';
import StaffPayPalQrModal from '.././shared/StaffPayPalQrModal';
import { Coffee, CheckCircle2, Trash2, RefreshCw, AlertTriangle, BellRing, X, Search, Loader2, UserCheck, UserPlus, Tag, Edit3, CalendarClock, Lock, Wifi, WifiOff, Package, QrCode } from 'lucide-react';
import { formatDateTimeShort, formatDateFullShort } from './waiterUtils';
import { isPaidStatus } from '../../../../api/paymentStatus';
import { earlyCheckInNote, getBookingCheckInState, useBookingCheckInClock } from '../shared/useBookingCheckInClock';
import BookingGroupActions, { groupBookingRows } from '../shared/BookingGroupActions';
import QuickCreateCustomer from '../shared/QuickCreateCustomer';
import StaffOrderItemEditDialog from '../shared/StaffOrderItemEditDialog';

export default function WaiterActivityView({state}) {
  const { zonesData, activeZone, handleSelectZone, handleCloseTable, selectedTable, loading, detailLoading, actionLoading, wsConnected, layoutError, setLayoutError, confirmModal, setConfirmModal, customerKeyword, setCustomerKeyword, customerResults, setCustomerResults, searchingCustomer, assigningCustomer, applyingVoucher, fetchMenuProducts, canOrder, manualBookingId, setManualBookingId, isBookingDrawerOpen, setIsBookingDrawerOpen, upcomingBookings, bookingsLoading, bookingError, bookingOverrideTables, setBookingOverrideTables, isTakeawayDrawerOpen, setIsTakeawayDrawerOpen, takeawayOrders, takeawayLoading, takeawayError, showToast, tableCallAlerts, notifications, setNotifications, showNotificationMenu, setShowNotificationMenu, notifMenuRef, toast, fetchUpcomingBookings, fetchTakeawayOrders, fetchSelectedTableDetail, fetchTableMap, handleSelectTable, handleAcknowledgeCall, handleAssignCustomerToTable, handleApplyVoucher, handleCheckInBooking, handleConfirmItems, handleCancelItem, handleServeItem, handleCompleteTakeawayOrder, handleRequestPayment, handleCancelCash, handleTransferTable, handleReleaseTable, allEmptyTables, zoneTables, unreadCount, approvedBookingsCount, activeTakeawayCount, isSelectedTableInUse, isSelectedTablePaymentRequested, hasUnpaidBills, canReleaseSelected, hasOpenOrderTable, staffPayment, activeCallAlert } = state;
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileBillTableId, setMobileBillTableId] = React.useState(null);
  const [editingOrderItem, setEditingOrderItem] = React.useState(null);
  const [qrTable, setQrTable] = React.useState(null);
  const showMobileBill = selectedTable != null && mobileBillTableId === selectedTable.id;
  const switchMobilePanel = (showBill) => {
    setMobileBillTableId(showBill ? selectedTable.id : null);
    window.scrollTo({ top: 0 });
  };
  const clearMenuCategory = () => {
    if (!searchParams.has('category')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('category');
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };
  const backToTables = () => {
    clearMenuCategory();
    handleCloseTable();
    setMobileBillTableId(null);
    window.scrollTo({ top: 0 });
  };

  const bookingNow = useBookingCheckInClock(isBookingDrawerOpen ? upcomingBookings : undefined, selectedTable?.bookingTime);
  const { areas, refresh: refreshAreas } = useStaffAreas();
  const imagesByName = new Map(areas.map((area) => [area.name, area.imageUrl]));
  const areaCards = Object.entries(zonesData).map(([name, tables]) => {
    const needsAttention = tables.filter((table) => tableCallAlerts[table.id]
      || table.items?.some((item) => ['AWAITING_CONFIRMATION', 'COMPLETED'].includes(item.status))).length;
    return {
      key: name,
      name,
      imageUrl: imagesByName.get(name),
      tableCount: tables.length,
      attention: needsAttention ? `${needsAttention} bàn cần phục vụ` : '',
    };
  });
  const selectedCheckIn = getBookingCheckInState(selectedTable?.bookingTime, bookingNow);
  const activityTab = isBookingDrawerOpen ? 'bookings' : isTakeawayDrawerOpen ? 'takeaway' : 'tables';
  const selectActivityTab = (tab) => {
    if (tab === 'tables') {
      setIsBookingDrawerOpen(false);
      setIsTakeawayDrawerOpen(false);
      return;
    }
    if (tab === 'bookings') {
      setIsTakeawayDrawerOpen(false);
      setIsBookingDrawerOpen(true);
      fetchUpcomingBookings(false);
      return;
    }
    setIsBookingDrawerOpen(false);
    setIsTakeawayDrawerOpen(true);
    fetchTakeawayOrders(false);
  };
  return (
    <div className="min-h-dvh bg-[#f8f2e8] flex flex-col font-sans">
      <StaffActivityHeader title="Phục vụ & gọi món" rightAction={
        <StaffActivityNotifications menuRef={notifMenuRef} open={showNotificationMenu}
          onOpenChange={setShowNotificationMenu} notifications={notifications} unreadCount={unreadCount}
          onClear={() => setNotifications([])}
          onRead={(id) => setNotifications((entries) => entries.filter((entry) => entry.id !== id))} />
      } />
      <StaffActivityTabs active={activityTab} onSelect={selectActivityTab} tabs={[
        { id: 'tables', title: 'Khu vực & bàn', icon: Coffee },
        { id: 'bookings', title: 'Đặt bàn', icon: CalendarClock, count: approvedBookingsCount },
        { id: 'takeaway', title: 'Mang về', icon: Package, count: activeTakeawayCount },
      ]} />
      <StaffPayPalQrModal flow={staffPayment} allowCashSwitch={false} />
      {qrTable && <TableQrDialog table={qrTable} onClose={() => setQrTable(null)} />}

      {/* SLOT 1: TOAST THÔNG BÁO NHANH */}
      <div id="waiter-toast-slot">
        {toast.show && <ActionNotice {...toast} noticeKey={toast} floating />}
      </div>

      {/* SLOT 2: BANNER BÁO LỖI CỤ THỂ TRỰC TIẾP TRÊN LAYOUT */}
      <div id="waiter-error-slot">
        {layoutError && (
          <div className="px-4 pt-3 md:px-6">
            <ActionNotice type="error" title={layoutError.title} message={layoutError.message}
              noticeKey={layoutError} transient={false} onClose={() => setLayoutError(null)}>
              {layoutError.retryFn && <button type="button" className="underline" onClick={layoutError.retryFn}>Thử lại</button>}
            </ActionNotice>
          </div>
        )}
      </div>

      {/* SLOT 3: MODAL XÁC NHẬN THAO TÁC TRONG LAYOUT */}
      <div id="waiter-confirm-slot">
        {confirmModal.show && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[60] flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
              <div
                className={`p-4 border-b flex items-center justify-between ${
                  confirmModal.variant === 'danger'
                    ? 'bg-rose-50 border-rose-100'
                    : 'bg-amber-50 border-amber-100'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`p-2 rounded-xl text-white ${
                      confirmModal.variant === 'danger'
                        ? 'bg-rose-600'
                        : 'bg-amber-500'
                    }`}
                  >
                    <AlertTriangle size={18} />
                  </div>
                  <h3
                    className={`font-black text-base ${
                      confirmModal.variant === 'danger'
                        ? 'text-rose-900'
                        : 'text-amber-900'
                    }`}
                  >
                    {confirmModal.title}
                  </h3>
                </div>
                <button
                  onClick={() =>
                    setConfirmModal((prev) => ({ ...prev, show: false }))
                  }
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-white/70 transition cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-5">
                <p className="text-sm font-medium text-slate-700 leading-relaxed">
                  {confirmModal.message}
                </p>
              </div>

              <div className="p-3.5 bg-slate-50 border-t border-slate-100 flex justify-end gap-2.5">
                <button
                  onClick={() =>
                    setConfirmModal((prev) => ({ ...prev, show: false }))
                  }
                  className="px-4 py-2 bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 rounded-xl text-xs font-bold transition cursor-pointer"
                >
                  <span>Hủy bỏ</span>
                </button>
                <button
                  onClick={() => confirmModal.onConfirm?.()}
                  className={`px-4 py-2 text-white rounded-xl text-xs font-extrabold shadow-xs transition cursor-pointer ${
                    confirmModal.variant === 'danger'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-amber-600 hover:bg-amber-700'
                  }`}
                >
                  <span>{confirmModal.confirmText}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* SLOT 4: NỘI DUNG CHÍNH */}
      {isTakeawayDrawerOpen ? <StaffTakeawayView orders={takeawayOrders} loading={takeawayLoading} error={takeawayError}
        onRefresh={fetchTakeawayOrders} onClose={() => setIsTakeawayDrawerOpen(false)} showToast={showToast}
        staffPayment={staffPayment} actionLoading={actionLoading} canCollectCash={false}
        onServeItem={handleServeItem} onServeOrder={handleCompleteTakeawayOrder} /> : <main
        className={`mx-auto grid w-full max-w-[100rem] flex-1 content-start gap-3 px-3 py-3 sm:px-5 ${selectedTable
          ? 'pb-[calc(5rem+env(safe-area-inset-bottom))] lg:h-[calc(100dvh-4rem)] lg:min-h-0 lg:flex-none lg:grid-cols-[minmax(0,3fr)_minmax(21rem,2fr)] lg:grid-rows-[minmax(0,1fr)] lg:content-stretch lg:pb-3'
          : ''}`}
      >
        <div className={`min-w-0 rounded-2xl border border-[#e8dac8] bg-white p-3 sm:p-4 ${selectedTable
          ? 'lg:flex lg:min-h-0 lg:flex-col' : ''}`}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e8dac8] pb-3">
            <div className="flex min-w-0 items-center gap-2">
              {selectedTable ? <StaffActivityBack label="Về danh sách bàn" onClick={backToTables} />
                : activeZone && <StaffActivityBack label="Về danh sách khu vực" onClick={() => { handleSelectZone(''); window.scrollTo({ top: 0 }); }} />}
              <h2 className="break-words text-lg font-bold text-slate-800">{selectedTable?.name || activeZone || 'Khu vực'}</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2 relative">
              <span
                className={`hidden xl:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
                  wsConnected
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : 'bg-amber-50 border-amber-200 text-amber-700'
                }`}
              >
                {wsConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
                <span>{wsConnected ? 'Trực tuyến' : 'Đang đồng bộ'}</span>
              </span>

              <button
                onClick={() => {
                  fetchTableMap(false);
                  void refreshAreas();
                  fetchUpcomingBookings(true);
                  fetchTakeawayOrders(true);
                  if (selectedTable?.id) {
                    fetchSelectedTableDetail(selectedTable.id, false);
                    if (canOrder) void fetchMenuProducts();
                  }
                }}
                className="p-2.5 text-slate-500 hover:text-emerald-600 hover:bg-slate-100 rounded-xl transition cursor-pointer"
                title="Làm mới dữ liệu"
                aria-label="Làm mới dữ liệu"
              >
                <RefreshCw
                  size={19}
                  className={loading ? 'animate-spin' : ''}
                />
              </button>

            </div>
          </div>

          {selectedTable ? (
            <div id="waiter-order-menu" className={`pt-3 lg:block lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:none] ${showMobileBill ? 'hidden' : ''}`}>
              <WaiterOrderMenu state={state} />
            </div>
          ) : !activeZone ? (
            <div className="pt-3">
              {loading && areaCards.length === 0 ? (
                <LoadingState tone="staff" variant="cards" message="Đang tải khu vực…" />
              ) : areaCards.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Chưa có khu vực để hiển thị.</p>
              ) : (
                <StaffAreaGrid areas={areaCards} onSelect={(zone) => { handleSelectZone(zone); window.scrollTo({ top: 0 }); }} />
              )}
            </div>
          ) : (
            <div className="pt-3">
              {zoneTables.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Khu vực này chưa có bàn.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                  {zoneTables.map((table) => {
                    const isInUse = [
                      'IN_USE',
                      'OCCUPIED',
                      'SERVED',
                      'PAYMENT_REQUESTED',
                    ].includes(table.status);
                    const isAllBillsPaid =
                      isInUse &&
                      table.totalBillsCount > 0 &&
                      table.unpaidBillsCount === 0;
                    const isPaidWaitingDrinks =
                      isAllBillsPaid && table.unservedItemsCount > 0;
                    const isReadyToClean =
                      isAllBillsPaid && table.canRelease === true;
                    const isReserved = table.status === 'RESERVED';
                    const isOutOfService = table.status === 'OUT_OF_SERVICE';
                    const isSelected = selectedTable?.id === table.id;
                    const hasCallAlert = Boolean(tableCallAlerts[table.id]);
                    const readyToServeCount = isInUse
                      ? (table.items || []).filter(
                          (i) => i.status === 'COMPLETED'
                        ).length
                      : 0;

                    const badgeText = isReadyToClean
                      ? 'Chờ dọn'
                      : isPaidWaitingDrinks
                      ? 'Đã trả • Chờ món'
                      : table.status === 'PAYMENT_REQUESTED'
                      ? 'Chờ thu ngân'
                      : isInUse
                      ? 'Đang Order'
                      : isReserved
                      ? 'Đã đặt'
                      : isOutOfService
                      ? 'Ngưng phục vụ'
                      : 'Trống';

                    const badgeStyle = isReadyToClean
                      ? 'bg-emerald-200 text-emerald-900 animate-pulse'
                      : isPaidWaitingDrinks
                      ? 'bg-sky-200 text-sky-900'
                      : table.status === 'PAYMENT_REQUESTED'
                      ? 'bg-rose-200 text-rose-800 animate-pulse'
                      : isInUse
                      ? 'bg-amber-200 text-amber-800'
                      : isReserved
                      ? 'bg-indigo-600 text-white'
                      : isOutOfService
                      ? 'bg-slate-200 text-slate-600'
                      : 'bg-emerald-100 text-emerald-700';

                    const cardStyle = hasCallAlert
                      ? 'bg-rose-50/90 border-rose-400 text-rose-950 shadow-md'
                      : isReadyToClean
                      ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950 shadow-sm'
                      : isPaidWaitingDrinks
                      ? 'bg-sky-50/70 border-sky-300 text-sky-950 shadow-sm'
                      : isInUse
                      ? 'bg-amber-50/60 border-amber-300 text-amber-900 shadow-sm'
                      : isReserved
                      ? 'bg-indigo-50/80 border-indigo-400 text-indigo-950 shadow-sm'
                      : isOutOfService
                      ? 'bg-slate-100 border-slate-200 text-slate-400 opacity-75'
                      : 'bg-white border-slate-200 hover:border-emerald-300 text-slate-700';

                    const awaitingCount = table.items?.filter((item) => item.status === 'AWAITING_CONFIRMATION').length || 0;

                    return (
                      <div key={table.id} className="relative min-w-0">
                      <button type="button" aria-pressed={isSelected}
                        onClick={() => {
                          clearMenuCategory();
                          handleSelectTable(table);
                          if (window.matchMedia('(max-width: 1023px)').matches) window.scrollTo({ top: 0 });
                        }}
                        className={`flex min-h-24 w-full min-w-0 flex-col gap-2 rounded-xl border p-2.5 pr-12 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#946437] ${isSelected ? 'ring-2 ring-emerald-500/40' : ''} ${cardStyle}`}>
                        <span className="flex items-center gap-2">
                          <TablePlan className="table-plan--compact shrink-0" />
                          <span className="min-w-0">
                            <span className="block break-words text-sm font-bold leading-tight">{table.name}</span>
                            <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${badgeStyle}`}>{badgeText}</span>
                          </span>
                        </span>
                        {hasCallAlert || awaitingCount > 0 || readyToServeCount > 0 ? (
                          <span className="flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] font-semibold">
                            {hasCallAlert && <span className="flex items-center gap-1 text-rose-700"><BellRing size={12} /> Khách gọi</span>}
                            {awaitingCount > 0 && <span className="text-amber-800">{awaitingCount} chờ xác nhận</span>}
                            {readyToServeCount > 0 && <span className="text-emerald-800">{readyToServeCount} chờ bưng</span>}
                          </span>
                        ) : table.bookingInfo?.bookingTime && (
                          <span className="text-[11px] text-indigo-700">Lịch {formatDateTimeShort(table.bookingInfo.bookingTime)}</span>
                        )}
                      </button>
                      <button type="button" aria-label={`Xem mã QR gọi món bàn ${table.name}`}
                        title="Mã QR gọi món" onClick={() => setQrTable({ id: table.id, tableName: table.name })}
                        className="absolute right-2 top-2 grid size-8 place-items-center rounded-lg border border-current/20 bg-white/80 text-[#87532e] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#946437]">
                        <QrCode size={16} aria-hidden="true" />
                      </button>
                      </div>
                    );
                  })}
                </div>
              )}
              </div>
          )}
        </div>

        {selectedTable && (
          <aside id="waiter-table-bills" aria-label="Đơn tại bàn"
            key={selectedTable.id}
            className={`min-w-0 overflow-hidden rounded-2xl border border-[#e8dac8] bg-white lg:flex lg:min-h-0 lg:flex-col ${showMobileBill ? '' : 'hidden'}`}>
              <div className="flex shrink-0 items-center border-b bg-slate-50 p-4">
                <div className="flex min-w-0 items-start gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h2 className="font-black text-lg text-slate-800">
                        {selectedTable.name}
                      </h2>
                      {detailLoading && (
                        <Loader2
                          size={14}
                          className="animate-spin text-emerald-600"
                        />
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      <span>{selectedTable.areaName || activeZone}</span>
                      {selectedTable.sessionStartTime && (
                        <span>
                          {' '}
                          • Mở lúc{' '}
                          {formatDateTimeShort(selectedTable.sessionStartTime)}
                        </span>
                      )}
                    </p>
                    {isSelectedTableInUse && (
                      <p className="text-[11px] font-bold text-emerald-700 mt-0.5 truncate">
                        {selectedTable.waiterName
                          ? `🧑‍🍳 Phục vụ: ${selectedTable.waiterName}`
                          : '⏳ Khách tự order (chưa có nhân viên phục vụ)'}
                      </p>
                    )}
                  </div>
                </div>
              </div>

            <div role="region" aria-label="Chi tiết và thanh toán hóa đơn" tabIndex={0}
              className="min-h-0 outline-offset-[-2px] lg:flex-1 lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:none]">
              <WaiterOrderDraft state={state} />
              {/* BANNER CẢNH BÁO KHÁCH GỌI NHÂN VIÊN TẠI BÀN */}
              {activeCallAlert && (
                <div className="px-3.5 py-2.5 bg-rose-600 text-white flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <BellRing size={16} className="shrink-0 animate-bounce" />
                    <div className="min-w-0">
                      <p className="text-xs font-black truncate">
                        {activeCallAlert.message}
                      </p>
                      <p className="text-[10px] text-rose-100">
                        Lúc {activeCallAlert.time}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleAcknowledgeCall(selectedTable.id)}
                    className="px-2.5 py-1 bg-white text-rose-700 hover:bg-rose-50 rounded-lg text-[11px] font-black shrink-0 cursor-pointer"
                  >
                    Đã hỗ trợ
                  </button>
                </div>
              )}

              {/* THÔNG BÁO TRẠNG THÁI THANH TOÁN / DỌN BÀN */}
              {isSelectedTableInUse && (
                <div
                  className={`px-3.5 py-2.5 border-b text-xs font-bold flex items-start gap-2 ${
                    !canReleaseSelected
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  }`}
                >
                  {!canReleaseSelected ? (
                    <Lock
                      size={15}
                      className="text-amber-600 shrink-0 mt-0.5"
                    />
                  ) : (
                    <CheckCircle2
                      size={15}
                      className="text-emerald-600 shrink-0 mt-0.5"
                    />
                  )}
                  <span className="leading-snug">
                    {!canReleaseSelected
                      ? selectedTable.releaseBlockReason
                      : 'Tất cả hóa đơn đã thanh toán và tất cả món đã phục vụ. Có thể dọn bàn khi khách về.'}
                  </span>
                </div>
              )}

              {/* THÔNG TIN ĐẶT BÀN CHI TIẾT KHI BÀN ĐANG RESERVED (HOẶC CÓ LỊCH SẮP TỚI) */}
              {(selectedTable.status === 'RESERVED' ||
                (selectedTable.status === 'EMPTY' &&
                  selectedTable.bookingInfo)) && (
                <div className="p-3.5 bg-indigo-50 border-b border-indigo-200 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                      <CalendarClock size={14} className="text-indigo-600" />
                      <span>
                        {selectedTable.status === 'RESERVED'
                          ? 'Bàn đã khóa giữ chỗ'
                          : 'Lịch đặt bàn sắp tới'}
                      </span>
                    </span>
                    {selectedTable.activeBookingId && (
                      <span className="text-[10px] font-black bg-indigo-600 text-white px-2 py-0.5 rounded-full">
                        Booking #{selectedTable.activeBookingId}
                      </span>
                    )}
                  </div>

                  <div className="bg-white p-2.5 rounded-xl border border-indigo-200 text-xs space-y-1">
                    {selectedTable.bookingCustomerName && (
                      <p className="font-black text-slate-800">
                        Khách: {selectedTable.bookingCustomerName}
                        {selectedTable.bookingNumberOfPeople
                          ? ` (${selectedTable.bookingNumberOfPeople} người)`
                          : ''}
                      </p>
                    )}
                    {selectedTable.bookingCustomerPhone && (
                      <p className="text-slate-600 font-semibold">
                        SĐT: {selectedTable.bookingCustomerPhone}
                      </p>
                    )}
                    {selectedTable.bookingTime && (
                      <p className="text-indigo-700 font-bold">
                        Giờ hẹn:{' '}
                        {formatDateTimeShort(selectedTable.bookingTime)}
                        {selectedTable.bookingHoldUntilTime && (
                          <span className="text-rose-600 font-semibold">
                            {' '}
                            (Giữ đến{' '}
                            {formatDateTimeShort(
                              selectedTable.bookingHoldUntilTime
                            )}
                            )
                          </span>
                        )}
                      </p>
                    )}
                    {selectedTable.bookingPaymentStatus && (
                      <p className="text-[11px] font-bold">
                        Thanh toán:{' '}
                        <span
                          className={
                            selectedTable.bookingPaymentStatus === 'PAID'
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }
                        >
                          {selectedTable.bookingPaymentStatus === 'PAID'
                            ? `Đã thanh toán trước (${
                                selectedTable.bookingPaymentMethod || 'PAYPAL'
                              })`
                            : 'Thanh toán tại quán'}
                        </span>
                      </p>
                    )}
                    {selectedTable.bookingNote && (
                      <p className="text-[11px] text-amber-800 italic">
                        Ghi chú đặt bàn: {selectedTable.bookingNote}
                      </p>
                    )}
                  </div>

                  {!selectedTable.activeBookingId &&
                    selectedTable.status === 'RESERVED' && (
                      <input
                        type="number"
                        placeholder="Nhập mã Booking ID để check-in..."
                        value={manualBookingId}
                        onChange={(e) => setManualBookingId(e.target.value)}
                        className="w-full bg-white border border-indigo-200 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                      />
                    )}
                </div>
              )}

              {/* KHÁCH HÀNG TẠI BÀN */}
              {selectedTable.status !== 'RESERVED' && (
                <div className="relative space-y-2 border-b border-[#eadbca] bg-[#fbf6ed] p-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#66462d]">
                      <UserCheck size={14} />
                      <span>Khách hàng tại bàn</span>
                    </span>
                    {selectedTable.customerId && (
                      <span className="text-[10px] font-black bg-indigo-600 text-white px-2 py-0.5 rounded-full">
                        Thành viên
                      </span>
                    )}
                  </div>

                  {selectedTable.customerId ? (
                    <div className="bg-white p-2 rounded-xl border border-indigo-200 flex items-center justify-between gap-2 shadow-2xs">
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-800 truncate">
                          {selectedTable.customerName ||
                            `Khách hàng #${selectedTable.customerId}`}
                        </p>
                        {(selectedTable.customerPhone ||
                          selectedTable.customerEmail) && (
                          <p className="text-[11px] text-slate-500 font-medium truncate">
                            {selectedTable.customerPhone ||
                              selectedTable.customerEmail}
                          </p>
                        )}
                      </div>
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md shrink-0">
                        Đã lưu
                      </span>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500 italic">
                      Chưa gán tài khoản khách hàng
                    </p>
                  )}

                  {hasOpenOrderTable && (
                    <div className="relative">
                      <Search
                        size={14}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      />
                      <input
                        type="text"
                        placeholder="Gõ SĐT hoặc Email khách..."
                        value={customerKeyword}
                        onChange={(e) => setCustomerKeyword(e.target.value)}
                        className="w-full bg-white border border-indigo-200 rounded-xl pl-8 pr-8 py-1.5 text-xs font-bold text-slate-800 focus:outline-none focus:border-indigo-500"
                      />
                      {searchingCustomer && (
                        <Loader2
                          size={14}
                          className="animate-spin text-indigo-600 absolute right-3 top-1/2 -translate-y-1/2"
                        />
                      )}
                      {!searchingCustomer && customerKeyword && (
                        <button
                          type="button"
                          onClick={() => {
                            setCustomerKeyword('');
                            setCustomerResults([]);
                          }}
                          className="text-slate-400 hover:text-slate-600 absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                        >
                          <X size={14} />
                        </button>
                      )}

                      {customerResults.length > 0 && (
                        <div className="absolute left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl z-30 max-h-48 overflow-y-auto divide-y divide-slate-100">
                          {customerResults.map((cust) => (
                            <div
                              key={`cust-${cust.id}`}
                              onClick={() =>
                                !assigningCustomer &&
                                handleAssignCustomerToTable(cust)
                              }
                              className="p-2.5 hover:bg-emerald-50 transition cursor-pointer flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-black text-slate-800 truncate">
                                  {cust.fullName || cust.name || 'Thành viên'}
                                </p>
                                <p className="text-[10px] text-slate-500 truncate">
                                  {[cust.phone, cust.email]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </p>
                              </div>
                              <span className="px-2 py-1 bg-emerald-600 text-white rounded-lg text-[10px] font-bold flex items-center gap-1 shrink-0">
                                <UserPlus size={11} />
                                <span>Gán</span>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    {customerKeyword.trim().length >= 2 && !searchingCustomer && customerResults.length === 0 && (
                      <div className="mt-2 flex justify-end">
                        <QuickCreateCustomer onCreated={handleAssignCustomerToTable} disabled={assigningCustomer}
                          label="Tạo tài khoản khách" />
                      </div>
                    )}
                    </div>
                  )}
                </div>
              )}

              {/* VOUCHER CHO ĐƠN ĐANG MỞ */}
              {hasOpenOrderTable && (
                <div className="p-3 bg-amber-50/60 border-b border-amber-100 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                      <Tag size={13} className="text-amber-600" />
                      <span>Mã giảm giá (Voucher)</span>
                    </span>
                    {selectedTable.voucherCode && (
                      <span className="text-[10px] font-black bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                        Đang dùng: {selectedTable.voucherCode}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-1.5">
                    {(selectedTable.bills || []).filter((bill) => bill.paymentStatus === "UNPAID").map((bill) => (
                      <StaffVoucherPicker key={`${bill.source}-${bill.orderId}`} order={bill} showOrderLabel value={bill.voucherCode} onPick={(code) => handleApplyVoucher(bill, code)} disabled={applyingVoucher} className="rounded-xl bg-amber-500 px-3 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50" />
                    ))}
                  </div>
                </div>
              )}

              {/* DANH SÁCH MÓN ĐẶT TRƯỚC (KHI RESERVED) HOẶC TOÀN BỘ BILL CỦA BÀN (KHI ĐANG ORDER) */}
              <div className="space-y-3.5 p-3.5">
                {selectedTable.status === 'RESERVED' ? (
                  selectedTable.bookingPreOrderItems.length > 0 ? (
                    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/30 overflow-hidden">
                      <div className="px-3 py-2 bg-indigo-100/80 border-b border-indigo-200 flex items-center justify-between">
                        <span className="text-xs font-black text-indigo-950">
                          Món khách đặt trước (
                          {selectedTable.bookingPreOrderItems.length})
                        </span>
                        <span className="text-xs font-black text-indigo-800">
                          {Number(
                            selectedTable.bookingFinalAmount || 0
                          ).toLocaleString('vi-VN')}
                          đ
                        </span>
                      </div>
                      <div className="p-2.5 space-y-2">
                        {selectedTable.bookingPreOrderItems.map((item, idx) => {
                          const isComboItem = Boolean(
                            item.isCombo || item.comboId
                          );
                          return (
                            <div
                              key={`preorder-${item.itemId || idx}`}
                              className="p-2.5 rounded-xl bg-white border border-indigo-100 flex justify-between items-start gap-2"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-xs text-slate-800 flex items-center gap-1.5 flex-wrap">
                                  {isComboItem && (
                                    <span className="text-[9px] font-black bg-purple-100 text-purple-800 border border-purple-200 px-1.5 py-0.2 rounded">
                                      COMBO
                                    </span>
                                  )}
                                  <span>
                                    {item.productName}{' '}
                                    {item.sizeName ? `(${item.sizeName})` : ''}
                                  </span>
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  x{item.quantity} •{' '}
                                  {formatMoneyVnd(Number(item.price || 0))}
                                </p>
                                {Array.isArray(item.toppings) &&
                                  item.toppings.length > 0 && (
                                    <p className="text-[10px] text-indigo-700 font-semibold mt-0.5">
                                      +{' '}
                                      {item.toppings
                                        .map(
                                          (tp) =>
                                            `${tp.toppingName} (x${tp.quantity})`
                                        )
                                        .join(', ')}
                                    </p>
                                  )}
                                {item.note && (
                                  <p className="text-[10px] text-amber-700 italic">
                                    Ghi chú: {item.note}
                                  </p>
                                )}
                              </div>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 shrink-0">
                                Chờ check-in
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2 text-center">
                      <CalendarClock size={34} className="text-indigo-400" />
                      <p className="text-xs font-semibold text-slate-600">
                        Khách chỉ đặt bàn trước (không kèm món).
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Bấm nút Check-in bên dưới khi khách đến quán để chuyển
                        bàn sang trạng thái Order.
                      </p>
                    </div>
                  )
                ) : Array.isArray(selectedTable.bills) &&
                  selectedTable.bills.length > 0 ? (
                  selectedTable.bills.map((bill, billIdx) => {
                    const isBillPaid = isPaidStatus(bill.paymentStatus);
                    const billItems = Array.isArray(bill.items)
                      ? bill.items
                      : [];
                    const activeItems = billItems.filter(
                      (i) => i.status !== 'CANCELLED'
                    );
                    const awaitingItems = activeItems.filter((item) => item.status === 'AWAITING_CONFIRMATION');
                    const cancelledItems = billItems.filter(
                      (i) => i.status === 'CANCELLED'
                    );
                    const billAmountFormatted = Number(
                      bill.totalAmount || 0
                    ).toLocaleString('vi-VN');

                    return (
                      <details
                        key={`bill-${bill.source}-${bill.orderId ?? billIdx}`}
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
                                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 text-slate-600 border border-slate-200">
                                  {bill.paymentMethod}
                                </span>
                              )}
                            </div>
                            <p className="text-[10px] text-slate-500 font-semibold">
                              <span>
                                {bill.startTime
                                  ? `Tạo: ${formatDateTimeShort(
                                      bill.startTime
                                    )} • `
                                  : ''}
                              </span>
                              <span>
                                {bill.unservedCount > 0
                                  ? `Còn ${bill.unservedCount} món chưa giao`
                                  : 'Đã giao đủ món'}
                              </span>
                              {bill.waiterName && (
                                <span className="text-emerald-700 font-bold">
                                  {` • PV: ${bill.waiterName}`}
                                </span>
                              )}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <span
                              className={`inline-block text-[10px] font-black px-2 py-0.5 rounded-full ${
                                isBillPaid
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-amber-500 text-white'
                              }`}
                            >
                              {isBillPaid ? 'ĐÃ TRẢ' : 'CHƯA TRẢ'}
                            </span>
                            <p
                              translate="no"
                              className="text-xs font-black text-slate-800 mt-0.5"
                            >
                              <span>{billAmountFormatted}đ</span>
                            </p>
                          </div>
                          <span aria-hidden="true" className="shrink-0 text-xs text-slate-600">
                            <span className="group-open:hidden">Mở</span><span className="hidden group-open:inline">Thu gọn</span>
                          </span>
                        </summary>

                        <div className="p-2.5 space-y-2">
                          {awaitingItems.length > 1 && (
                            <button
                              type="button"
                              disabled={actionLoading}
                              onClick={() => handleConfirmItems(bill, awaitingItems)}
                              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-100 px-3 py-2 text-xs font-bold text-amber-950 hover:bg-amber-200 disabled:opacity-50"
                            >
                              <CheckCircle2 size={14} /> Xác nhận tất cả món đang chờ
                            </button>
                          )}
                          {activeItems.map((item, itemIdx) => {
                            const isInCart = item.status === 'IN_CART';
                            const isComboItem = Boolean(
                              item.isCombo || item.comboId
                            );
                            const awaitingConfirmation = item.status === 'AWAITING_CONFIRMATION';
                            const canDeleteItem =
                              (awaitingConfirmation || item.status === 'PENDING') &&
                              !isBillPaid &&
                              !isSelectedTablePaymentRequested;
                            const canEditItem = canDeleteItem && Boolean(item.itemId || item.id);
                            const itemTitle = `${
                              item.productName ||
                              item.product?.name ||
                              'Món nước'
                            }${item.sizeName ? ` (${item.sizeName})` : ''}`;
                            const itemSubline = `x${item.quantity || 1} • ${Number(
                              item.price || 0
                            ).toLocaleString('vi-VN')}đ`;

                            return (
                              <div
                                key={`item-${bill.source}-${
                                  item.itemId || item.id || itemIdx
                                }`}
                                className={`p-2.5 rounded-xl border flex justify-between items-center gap-2 ${
                                  isInCart
                                    ? 'bg-slate-100/70 border-dashed border-slate-300 opacity-80'
                                    : 'bg-white border-slate-100'
                                }`}
                              >
                                <div
                                  className={`flex-1 min-w-0 ${canEditItem ? 'cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c99d63]' : ''}`}
                                  onClick={canEditItem ? () => setEditingOrderItem({ item: { ...item, source: item.source || bill.source }, bill }) : undefined}
                                  onKeyDown={canEditItem ? (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setEditingOrderItem({ item: { ...item, source: item.source || bill.source }, bill }); } } : undefined}
                                  role={canEditItem ? 'button' : undefined}
                                  tabIndex={canEditItem ? 0 : undefined}
                                  aria-label={canEditItem ? `Sửa ${itemTitle}` : undefined}
                                >
                                  <p
                                    className={`font-bold text-xs flex items-center gap-1.5 flex-wrap ${
                                      isInCart
                                        ? 'text-slate-600'
                                        : 'text-slate-800'
                                    }`}
                                  >
                                    {isComboItem && (
                                      <span className="text-[9px] font-black bg-purple-100 text-purple-800 border border-purple-200 px-1.5 py-0.2 rounded shrink-0">
                                        COMBO
                                      </span>
                                    )}
                                    <span className="truncate">{itemTitle}</span>
                                  </p>
                                  <p
                                    translate="no"
                                    className="text-[11px] text-slate-500"
                                  >
                                    <span>{itemSubline}</span>
                                  </p>
                                  {Array.isArray(item.toppings) &&
                                    item.toppings.length > 0 && (
                                      <p className="text-[10px] text-indigo-700 font-semibold">
                                        +{' '}
                                        {item.toppings
                                          .map(
                                            (tp) =>
                                              `${tp.toppingName} (x${tp.quantity})`
                                          )
                                          .join(', ')}
                                      </p>
                                    )}
                                  {item.note && (
                                    <p className="text-[10px] text-amber-700 italic">
                                      <span>Ghi chú: {item.note}</span>
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {canDeleteItem && (
                                    <button
                                      onClick={() =>
                                        handleCancelItem({
                                          ...item,
                                          source: item.source || bill.source,
                                        })
                                      }
                                      disabled={actionLoading}
                                      className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                      title="Xóa món"
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  )}

                                  {awaitingConfirmation ? (
                                    <button
                                      type="button"
                                      aria-label={`Xác nhận ${itemTitle}`}
                                      onClick={() => handleConfirmItems(bill, [item])}
                                      disabled={actionLoading}
                                      className="rounded-lg bg-amber-100 px-2.5 py-1.5 text-[11px] font-bold text-amber-950 hover:bg-amber-200 disabled:opacity-50"
                                    >
                                      Xác nhận món
                                    </button>
                                  ) : item.status === 'COMPLETED' ? (
                                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                                      <span className="rounded-md bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-800">
                                        Pha xong
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleServeItem({
                                            ...item,
                                            source: item.source || bill.source,
                                          })
                                        }
                                        disabled={actionLoading}
                                        className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-xs transition active:scale-95 cursor-pointer disabled:opacity-50"
                                      >
                                        <CheckCircle2 size={13} />
                                        <span>Đã bưng</span>
                                      </button>
                                    </div>
                                  ) : (
                                    <span
                                      className={`text-[10px] font-bold px-2 py-1 rounded-md inline-flex items-center gap-1 ${
                                        isInCart
                                          ? 'bg-slate-200 text-slate-600'
                                          : item.status === 'SERVED'
                                          ? 'bg-emerald-100 text-emerald-800'
                                          : item.status === 'PREPARING'
                                          ? 'bg-blue-100 text-blue-700'
                                          : item.status === 'PENDING'
                                          ? 'bg-amber-100 text-amber-800'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {isInCart && <Edit3 size={10} />}
                                      <span>
                                        {isInCart
                                          ? 'Khách đang chọn'
                                          : item.status === 'SERVED'
                                          ? 'Đã bưng'
                                          : item.status === 'PREPARING'
                                          ? 'Đang pha chế'
                                          : item.status === 'PENDING'
                                          ? 'Chờ pha chế'
                                          : item.status}
                                      </span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}

                          {cancelledItems.length > 0 && (
                            <div className="pt-1.5 border-t border-slate-100 space-y-1">
                              {cancelledItems.map((item, cIdx) => (
                                <div
                                  key={`cancel-${bill.source}-${
                                    item.itemId || item.id || cIdx
                                  }`}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-50/70 border border-rose-100 flex justify-between items-center gap-2 opacity-80"
                                >
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-bold text-slate-500 line-through truncate">
                                      <span>
                                        {`${item.productName || 'Món nước'} (x${
                                          item.quantity || 1
                                        })`}
                                      </span>
                                    </p>
                                    {item.note && (
                                      <p className="text-[10px] text-rose-600">
                                        <span>{item.note}</span>
                                      </p>
                                    )}
                                  </div>
                                  <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 shrink-0">
                                    Đã hủy
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </details>
                    );
                  })
                ) : (
                  <div className="flex flex-col items-center justify-center gap-2 py-5 text-slate-400">
                    <Coffee size={36} className="opacity-30" />
                    <p className="text-sm text-center">
                      {isSelectedTableInUse
                        ? 'Bàn chưa có món nào được gọi'
                        : 'Bàn đang trống, sẵn sàng đón khách'}
                    </p>
                  </div>
                )}
              </div>

              {/* TỔNG KẾT PHIÊN & NÚT HÀNH ĐỘNG */}
              <div className="p-4 border-t bg-slate-50/80 space-y-3">
                {isSelectedTableInUse && (
                  <div className="space-y-1 text-xs">
                    {selectedTable.paidAmount > 0 &&
                      selectedTable.unpaidAmount > 0 && (
                        <div className="space-y-1">
                          <div className="flex justify-between text-slate-500 font-semibold">
                            <span>Tổng cả phiên:</span>
                            <span translate="no">
                              {Number(
                                selectedTable.sessionTotalAmount || 0
                              ).toLocaleString('vi-VN')}
                              đ
                            </span>
                          </div>
                          <div className="flex justify-between text-emerald-700 font-bold">
                            <span>Đã thanh toán:</span>
                            <span translate="no">
                              {Number(
                                selectedTable.paidAmount || 0
                              ).toLocaleString('vi-VN')}
                              đ
                            </span>
                          </div>
                        </div>
                      )}
                    <div className="flex justify-between items-center pt-0.5">
                      <span className="text-sm font-bold text-slate-700">
                        {hasUnpaidBills
                          ? 'Cần thanh toán:'
                          : 'Tổng đã thanh toán:'}
                      </span>
                      <span
                        translate="no"
                        className={`text-lg font-black ${
                          hasUnpaidBills ? 'text-amber-600' : 'text-emerald-600'
                        }`}
                      >
                        {Number(
                          hasUnpaidBills
                            ? selectedTable.unpaidAmount ||
                                selectedTable.totalAmount
                            : selectedTable.sessionTotalAmount ||
                                selectedTable.totalAmount
                        ).toLocaleString('vi-VN')}
                        đ
                      </span>
                    </div>
                  </div>
                )}

                {isSelectedTableInUse && selectedTable.status!=='PAYMENT_REQUESTED' && <button disabled={actionLoading} onClick={handleTransferTable} className="border rounded-xl p-2 text-xs font-bold">Chuyển sang bàn trống</button>}
                {isSelectedTableInUse && (selectedTable.bills || []).filter((bill) => bill.paymentStatus === 'UNPAID').map((bill) => (
                  <div key={`pay-${bill.source}-${bill.orderId}`} className="flex flex-wrap items-center gap-2 rounded-lg border p-2 text-xs">
                    <strong>Đơn #{bill.orderId} · {formatMoneyVnd(Number(bill.totalAmount || 0))}</strong>
                    {bill.cashRequested ? (
                      <>
                        <span className="font-semibold text-amber-800">Chờ thu tiền mặt</span>
                        <button type="button" disabled={actionLoading} onClick={() => handleCancelCash(bill)}
                          className="rounded-lg border border-amber-300 px-2 py-2 font-semibold text-amber-900 disabled:opacity-50">
                          Hủy yêu cầu thu tiền
                        </button>
                      </>
                    ) : !isSelectedTablePaymentRequested && (
                      <button type="button" disabled={actionLoading || staffPayment.busy} onClick={() => handleRequestPayment(bill)}
                        className="rounded-lg bg-amber-500 px-2 py-2 font-semibold text-slate-900 disabled:opacity-50">
                        Yêu cầu thanh toán tiền mặt
                      </button>
                    )}
                    {!bill.cashRequested && (!isSelectedTablePaymentRequested || bill.paypalPending) && (
                      <button type="button" disabled={staffPayment.busy || actionLoading}
                        className="rounded-lg bg-blue-700 px-2 py-2 text-white disabled:opacity-50" onClick={() => staffPayment.pay(bill, 'PAYPAL')}>
                        {bill.paypalPending ? 'Mở lại PayPal' : 'QR PayPal'}
                      </button>
                    )}
                  </div>
                ))}
                {isSelectedTableInUse ? (
                  <div>
                    <button
                      onClick={handleReleaseTable}
                      disabled={actionLoading}
                      title={
                        !canReleaseSelected
                          ? selectedTable.releaseBlockReason
                          : 'Dọn dẹp và trả bàn về trống'
                      }
                      className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition-colors disabled:opacity-50 ${
                        canReleaseSelected
                          ? 'border-emerald-700 bg-emerald-700 text-white hover:bg-emerald-800'
                          : 'border-[#e6d6c1] bg-[#f8f1e7] text-[#513620] hover:bg-[#f0e3d0]'
                      }`}
                    >
                      {canReleaseSelected ? (
                        <Trash2 size={16} />
                      ) : (
                        <Lock size={15} />
                      )}
                      <span>Dọn bàn</span>
                    </button>
                  </div>
                ) : selectedTable.status === 'RESERVED' ? selectedCheckIn === 'OPEN' ? (
                  <button
                    onClick={() => handleCheckInBooking()}
                    disabled={actionLoading}
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-md transition active:scale-95 cursor-pointer"
                  >
                    {actionLoading ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <UserCheck size={18} />
                    )}
                    <span>Check-in Khách Đặt Bàn (Chuyển Order)</span>
                  </button>
                ) : (
                  <p className="text-xs font-semibold text-slate-600">
                    {selectedCheckIn === 'EARLY' ? earlyCheckInNote
                      : selectedCheckIn === 'ENDED' ? 'Đã quá thời gian giữ bàn.'
                      : 'Mở lịch đặt bàn để xem giờ nhận khách.'}
                  </p>
                ) : selectedTable.status === 'OUT_OF_SERVICE' ? (
                  <div className="w-full py-2.5 bg-slate-200 text-slate-500 rounded-xl font-bold text-xs text-center">
                    Bàn đang tạm ngưng phục vụ
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedTable.bookingInfo &&
                      selectedTable.bookingInfo.status === 'APPROVED' && selectedCheckIn === 'OPEN' && (
                        <button
                          onClick={() =>
                            handleCheckInBooking(
                              selectedTable.bookingInfo.bookingId
                            )
                          }
                          disabled={actionLoading}
                          className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition active:scale-95 cursor-pointer"
                        >
                          <UserCheck size={16} />
                          <span>
                            Check-in Đặt Bàn #
                            {selectedTable.bookingInfo.bookingId}
                          </span>
                        </button>
                      )}
                  </div>
                )}
              </div>
            </div>
          </aside>
        )}
        {selectedTable && (
          <div role="group" aria-label="Thao tác tại bàn"
            className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-2 gap-2 border-t border-[#e8dac8] bg-[#f8f2e8] px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] lg:hidden">
            <button type="button" aria-controls="waiter-order-menu" aria-pressed={!showMobileBill}
              onClick={() => switchMobilePanel(false)}
              className="min-h-11 rounded-xl border border-[#e8dac8] px-2 text-sm font-bold text-[#38271b] aria-pressed:border-[#dec198] aria-pressed:bg-[#eddbbd]">Gọi món</button>
            <button type="button" aria-controls="waiter-table-bills" aria-pressed={showMobileBill}
              onClick={() => switchMobilePanel(true)}
              className="min-h-11 rounded-xl border border-[#e8dac8] px-2 text-sm font-bold text-[#38271b] aria-pressed:border-[#dec198] aria-pressed:bg-[#eddbbd]">Đơn tại bàn</button>
          </div>
        )}
      </main>}

      {editingOrderItem && (
        <StaffOrderItemEditDialog
          item={editingOrderItem.item}
          bill={editingOrderItem.bill}
          onClose={() => setEditingOrderItem(null)}
          onSaved={() => selectedTable?.id ? fetchSelectedTableDetail(selectedTable.id, true) : undefined}
        />
      )}

      {/* SLOT 7: MODAL DANH SÁCH ĐẶT BÀN HÔM NAY & SẮP TỚI */}
      <div id="waiter-booking-list-slot">
        {isBookingDrawerOpen && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white w-full max-w-2xl max-h-[82vh] rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
              <div className="p-4 bg-indigo-950 text-white flex justify-between items-center">
                <div className="flex items-center gap-2">
                  <CalendarClock size={20} className="text-indigo-300" />
                  <h3 className="font-black text-base">
                    Lịch Đặt Bàn Hôm Nay & Sắp Tới ({upcomingBookings.length})
                  </h3>
                </div>
                <button
                  onClick={() => setIsBookingDrawerOpen(false)}
                  className="p-1.5 rounded-full hover:bg-indigo-900 text-indigo-200 hover:text-white transition cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="flex-1 p-4 overflow-y-auto space-y-3">
                {bookingsLoading ? (
                  <LoadingState tone="staff" variant="rows" message="Đang tải danh sách đặt bàn…" className="p-4 sm:p-5" />
                ) : bookingError ? (
                  <div role="alert" className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
                    <p>{bookingError}</p>
                    <button type="button" onClick={() => fetchUpcomingBookings(false)} className="font-semibold underline">Thử lại</button>
                  </div>
                ) : upcomingBookings.length === 0 ? (
                  <div className="py-12 text-center text-slate-400 text-xs">
                    Chưa có lịch đặt bàn nào trong khoảng thời gian này.
                  </div>
                ) : (
                  groupBookingRows(upcomingBookings).map((bk) => {
                    const isApproved = bk.status === 'APPROVED';
                    const checkInState = getBookingCheckInState(bk.bookingTime, bookingNow);
                    const canCheckIn = isApproved && checkInState === 'OPEN' && !bk.groupBookingId;
                    const isCompleted = bk.status === 'COMPLETED';
                    const isCancelled =
                      bk.status === 'CANCELLED' || bk.status === 'REJECTED';
                    const selectedOverride =
                      bookingOverrideTables[bk.bookingId] || '';

                    return (
                      <div
                        key={`bk-row-${bk.bookingId}`}
                        className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex flex-col gap-2.5"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-black text-slate-900">
                                #{bk.bookingId} •{' '}
                                {bk.customerName || 'Khách đặt bàn'}
                              </span>
                              <span
                                className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                                  isApproved
                                    ? 'bg-indigo-100 text-indigo-800'
                                    : isCompleted
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : isCancelled
                                    ? 'bg-rose-100 text-rose-700'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {bk.status}
                              </span>
                              {bk.tableName && (
                                <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full">
                                  {[bk.tableName, bk.areaName].filter(Boolean).join(' · ')}
                                </span>
                              )}
                              {bk.hasPreOrder && (
                                <span className="text-[10px] font-bold bg-amber-500 text-white px-2 py-0.5 rounded-full">
                                  Có đặt món trước
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 font-semibold">
                              Giờ hẹn: {formatDateFullShort(bk.bookingTime)}
                              {bk.holdUntilTime &&
                                ` • Giữ đến ${formatDateTimeShort(
                                  bk.holdUntilTime
                                )}`}
                              {bk.numberOfPeople
                                ? ` • ${bk.numberOfPeople} người`
                                : ''}
                            </p>
                            {bk.customerPhone && (
                              <p className="text-[11px] text-slate-500">
                                SĐT: {bk.customerPhone}
                              </p>
                            )}
                          </div>
                        </div>

                        {isApproved && checkInState === 'EARLY' && (
                          <p className="text-xs font-semibold text-slate-600">{earlyCheckInNote}</p>
                        )}
                        <BookingGroupActions booking={bk} open={checkInState === 'OPEN'} busy={actionLoading}
                          onCheckIn={(id) => handleCheckInBooking(id)}
                          onCheckInGroup={(id) => handleCheckInBooking(id, null, true)} />
                        {canCheckIn && (
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-200/80">
                            <select
                              value={selectedOverride}
                              onChange={(e) =>
                                setBookingOverrideTables((prev) => ({
                                  ...prev,
                                  [bk.bookingId]: e.target.value,
                                }))
                              }
                              className="bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 text-xs font-bold text-slate-700 focus:outline-none focus:border-indigo-500"
                            >
                              <option value="">
                                Giữ nguyên bàn đặt trước ({bk.tableName || 'Mặc định'})
                              </option>
                              {allEmptyTables.map((et) => (
                                <option key={`empty-${et.id}`} value={et.id}>
                                  Đổi sang: {et.name} ({et.zoneLabel})
                                </option>
                              ))}
                            </select>

                            <button
                              onClick={() => {
                                setIsBookingDrawerOpen(false);
                                handleCheckInBooking(
                                  bk.bookingId,
                                  selectedOverride
                                    ? Number(selectedOverride)
                                    : null
                                );
                              }}
                              disabled={actionLoading}
                              className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-xs transition cursor-pointer shrink-0"
                            >
                              <UserCheck size={15} />
                              <span>Check-in Nhận Bàn</span>
                            </button>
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
      </div>
    </div>
  );
}
