import TablePlan from '../../../../components/TablePlan';
import BookingCalendar from '../../../staff/pages/shared/BookingCalendar';
import { CheckCircle, Utensils, Users, Phone, Mail } from 'lucide-react';
import BookingTableGrid from './BookingTableGrid';
import { formatVND, formatTime, formatDateTime, isPaidStatus } from './adminActivityUtils';
import { earlyCheckInNote, getBookingCheckInState, useBookingCheckInClock } from '../../../staff/pages/shared/useBookingCheckInClock';
import BookingGroupActions, { groupBookingCalendarRows, groupBookingRows } from '../../../staff/pages/shared/BookingGroupActions';

export default function AdminBookingView({ state, access }) {
 const { activeTab, bookings, processingId, bookingStatusFilter, setBookingStatusFilter, bookingDateFilter, setBookingDateFilter, bookingTableOverrides, setBookingTableOverrides, emptyTables, filteredBookingsList, openBookingPaymentConfirm, handleUpdateBooking, renderBillItemWithAdminStatus } = state;
 const bookingNow = useBookingCheckInClock(filteredBookingsList);
 const calendarRows = groupBookingCalendarRows(bookings);
 return (<>
{activeTab === 'BOOKINGS' && (
        <div className="space-y-4">
          <h2 className="text-xl font-black text-white">Lịch đặt bàn</h2>
          <div className="bg-slate-900 border border-slate-800 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {[
                { key: 'ALL', label: `Tất cả (${calendarRows.length})` },
                { key: 'PENDING', label: `Chờ duyệt (${calendarRows.filter((booking) => booking.status === 'PENDING').length})` },
                { key: 'APPROVED', label: 'Đã duyệt' },
                { key: 'CANCEL_REQUESTED', label: 'Yêu cầu hủy' },
                { key: 'COMPLETED', label: 'Đã nhận bàn' },
                { key: 'REJECTED', label: 'Từ chối' },
                { key: 'CANCELLED', label: 'Đã hủy' },
              ].map((st) => (
                <button
                  key={st.key}
                  onClick={() => setBookingStatusFilter(st.key)}
                  className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-black cursor-pointer ${
                    bookingStatusFilter === st.key
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

          </div>

          <BookingCalendar bookings={calendarRows} day={bookingDateFilter} onDayChange={setBookingDateFilter} statusFilter={bookingStatusFilter} />

          {filteredBookingsList.length > 0 && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
              {groupBookingRows(filteredBookingsList).map((bk) => {
                const bid = bk.bookingId ?? bk.id;
                const tableName = bk.tableName || (bk.tableId ? `Bàn #${bk.tableId}` : 'Chưa xếp bàn');
                const overrideId = bookingTableOverrides[bid] || '';
                const overrideTable = emptyTables.find((table) => String(table.id) === overrideId);
                const st = String(bk.status || '').toUpperCase();
                const checkInState = getBookingCheckInState(bk.bookingTime, bookingNow);
                const canCheckIn = st === 'APPROVED' && checkInState === 'OPEN' && !bk.groupBookingId;
                const bkPayStatus = String(bk.paymentStatus || 'UNPAID').toUpperCase();
                const orderedItems = Array.isArray(bk.orderedItems)
                  ? bk.orderedItems
                  : Array.isArray(bk.items)
                  ? bk.items
                  : [];
                const isPrepaid = isPaidStatus(bkPayStatus);
                const isPartialPaid = bkPayStatus === 'PARTIALLY_PAID';
                const canReview = st === 'PENDING' && access.canReviewBooking;
                const canApproveCancellation = st === 'CANCEL_REQUESTED' && access.canReviewBooking;
                const canConfirmBookingPayment =
                  orderedItems.length > 0 &&
                  !isPrepaid &&
                  Boolean(bk.orderDetailId) &&
                  st === 'COMPLETED' && bkPayStatus === 'UNPAID';

                return (
                  <div
                    key={bid}
                    id={`booking-detail-${bk.groupBookingId ?? bid}`}
                    className="scroll-mt-8 p-5 rounded-2xl bg-slate-900 border border-slate-800 target:border-amber-400 space-y-3.5 flex flex-col justify-between"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-black text-base text-white">
                            #{bid} • {bk.customerName || 'Khách đặt bàn'}
                          </span>
                          <span
                            className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                              st === 'PENDING'
                                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                                : st === 'APPROVED'
                                ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                                : st === 'CANCEL_REQUESTED'
                                ? 'bg-orange-500/20 text-orange-200 border border-orange-400/40'
                                : st === 'COMPLETED'
                                ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                                : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'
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

                          {Boolean(bk.hasPendingItemUpdate) && (
                            <span className="text-xs font-black px-2.5 py-0.5 rounded-full bg-purple-500/25 text-purple-200 border border-purple-400/40">
                              ✏️ Chờ duyệt đổi món
                            </span>
                          )}

                          {orderedItems.length > 0 && (
                            <span
                              className={`text-xs font-black px-2.5 py-0.5 rounded-full ${
                                isPrepaid
                                  ? 'bg-emerald-600 text-white'
                                  : isPartialPaid
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-amber-500 text-slate-950'
                              }`}
                            >
                              {isPrepaid
                                ? `Đã trả trước (${bk.paymentMethod || 'ONLINE'})`
                                : isPartialPaid
                                ? 'Đã cọc 1 phần'
                                : 'Đặt món - Chưa trả'}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-slate-300">
                        <span className="inline-flex items-center gap-1.5">
                          <Phone size={14} className="text-emerald-400" />
                          <span>{bk.customerPhone || 'Chưa có SĐT'}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Mail size={14} className="text-sky-400" />
                          <span>{bk.customerEmail || 'Chưa có Email'}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-slate-300">
                        <TablePlan className="table-plan--compact shrink-0" />
                        <div className="min-w-0">
                          <strong className="break-words text-white">{tableName}</strong>
                          {bk.areaName && <p className="break-words text-xs text-slate-400">{bk.areaName}</p>}
                        </div>
                        {(bk.numberOfPeople || bk.tableCapacity) && (
                          <span className="inline-flex items-center gap-1">
                            <Users size={14} className="text-slate-400" />{' '}
                            {bk.numberOfPeople
                              ? `${bk.numberOfPeople} khách`
                              : `Sức chứa ${bk.tableCapacity} khách`}
                          </span>
                        )}
                        {bk.orderDetailId && (
                          <span className="text-xs font-bold text-amber-300">
                            • Đơn #{bk.orderDetailId}
                          </span>
                        )}
                      </div>

                      <BookingGroupActions booking={bk} open={checkInState === 'OPEN'} busy={processingId != null}
                        onCheckIn={(id) => handleUpdateBooking(id, 'check-in')}
                        onCheckInGroup={(id) => handleUpdateBooking(id, 'check-in-group')} />
                      <p className="text-sm text-sky-300 font-bold">
                        Giờ hẹn: {formatDateTime(bk.bookingTime)}
                        {bk.expectedEndTime ? ` → ${formatTime(bk.expectedEndTime)}` : ''}
                      </p>

                      {bk.note && (
                        <p className="text-xs text-amber-300 italic">Ghi chú: {bk.note}</p>
                      )}
                      {bk.cancelReason && (
                        <p className="text-xs text-rose-300 font-semibold">
                          Lý do hủy / từ chối: {bk.cancelReason}
                        </p>
                      )}

                      {orderedItems.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase text-sky-300 flex items-center gap-1.5">
                              <Utensils size={14} /> Món khách đặt trước ({orderedItems.length} món)
                            </span>
                            {bk.voucherCode && (
                              <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                                Voucher: {bk.voucherCode}
                              </span>
                            )}
                          </div>

                          <div className="space-y-2.5 divide-y divide-slate-800/80">
                            {orderedItems.map((item, iIdx) =>
                              renderBillItemWithAdminStatus(
                                {...item,readOnly:true},
                                item.source,
                                `bk-item-${bid}-${item.itemId || iIdx}`
                              )
                            )}
                          </div>

                          <div className="pt-2 border-t border-dashed border-slate-800 space-y-1 text-xs sm:text-sm">
                            {Number(bk.discountAmount || 0) > 0 && (
                              <div className="flex justify-between text-emerald-300 font-semibold">
                                <span>Giảm giá Voucher:</span>
                                <span>-{formatVND(bk.discountAmount)}</span>
                              </div>
                            )}
                            <div className="flex justify-between items-center font-black">
                              <span className="text-slate-300">Tổng đơn đặt trước:</span>
                              <span className="text-emerald-400">
                                {formatVND(bk.finalAmount ?? bk.totalAmount)}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {st === 'PENDING' && !access.canReviewBooking && (
                      <p className="text-xs text-slate-400">Admin cần cấp quyền duyệt và từ chối đặt bàn cho tài khoản này.</p>
                    )}

                    {st === 'APPROVED' && checkInState === 'EARLY' && (
                      <p className="text-xs text-slate-400">{earlyCheckInNote}</p>
                    )}
                    {(canReview || canApproveCancellation || canCheckIn || canConfirmBookingPayment) && (
                      <div className="pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                        {canCheckIn ? (
                          <details className="w-full min-w-0 space-y-2">
                            <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-200 [&::-webkit-details-marker]:hidden">
                              <TablePlan className="table-plan--compact shrink-0" />
                              {overrideTable ? `Đổi sang ${overrideTable.tableName}` : bk.tableId ? `Giữ ${tableName}` : 'Chọn bàn trống'}
                            </summary>
                            <BookingTableGrid tables={emptyTables} value={overrideId}
                              onChange={(tableId) => setBookingTableOverrides((previous) => ({ ...previous, [bid]: tableId }))}
                              clearLabel={bk.tableId ? `Giữ ${tableName}` : 'Bỏ chọn bàn'} />
                          </details>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {st === 'PENDING'
                              ? 'Xác nhận yêu cầu giữ bàn của khách'
                              : st === 'CANCEL_REQUESTED'
                                ? 'Khách đã yêu cầu hủy lịch đặt bàn'
                                : 'Đơn đặt trước có món chưa thu tiền'}
                          </span>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {canConfirmBookingPayment && (
                            <button
                              onClick={() => openBookingPaymentConfirm(bk, 'CASH')}
                              className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs sm:text-sm font-black flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle size={14} /> Xác Nhận Thanh Toán
                            </button>
                          )}

                          {canReview && (
                              <button
                                onClick={() => handleUpdateBooking(bid, 'approve')}
                                disabled={processingId === bid || bk.paymentMethod === 'PAYPAL'}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                              >
                                {bk.groupBookingId ? 'Duyệt nhóm' : 'Duyệt'}
                              </button>
                          )}
                          {canReview && (
                              <button
                                onClick={() => handleUpdateBooking(bid, 'reject')}
                                disabled={processingId === bid}
                                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                              >
                                {bk.groupBookingId ? 'Từ chối nhóm' : 'Từ chối'}
                              </button>
                          )}
                          {canApproveCancellation && (
                            <button
                              onClick={() => handleUpdateBooking(bid, 'approve-cancel')}
                              disabled={processingId === bid}
                              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-black cursor-pointer"
                            >
                              Duyệt yêu cầu hủy
                            </button>
                          )}
                          {canCheckIn && (
                            <>
                              <button
                                onClick={() => handleUpdateBooking(bid, 'check-in')}
                                disabled={processingId === bid}
                                className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs sm:text-sm font-black cursor-pointer"
                              >
                                Check-in Nhận Bàn
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
 </>);
}
