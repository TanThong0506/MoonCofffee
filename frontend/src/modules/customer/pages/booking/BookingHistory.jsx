import { Loader2, Calendar as CalendarIcon, AlertCircle, ChevronDown, CreditCard, Receipt, Edit3, Ban, LogIn } from 'lucide-react';
import { useId, useState } from 'react';
import { STATUS_META, bookingArrivalNote, formatVND } from './bookingUtils';
import { isPaidStatus } from '../../../../api/paymentStatus';
import LoadingState from '../../../../components/LoadingState';
import CustomerDisclosure from '../../components/CustomerDisclosure';
import CustomerHistoryControls from '../../components/CustomerHistoryControls';


export default function BookingHistory({ model }) {
  const { activeTab, history, handleRetryPayPal, historyStatusFilter, historyTimeFilter, openEditBookingModal, retryingBookingId, setCancelModalBooking, setCancelReason, setHistoryStatusFilter, setHistoryTimeFilter, setInvoiceBooking, signedIn, openAuth } = model;
  const [expandedBookingId, setExpandedBookingId] = useState(null);
  const historyId = useId();
  if (activeTab === 'history' && !signedIn) {
    return (
      <section className="coffee-customer-surface mx-auto max-w-4xl space-y-3 p-6 text-center">
        <p className="text-sm text-[#6d574a]">Đăng nhập để xem lịch đặt bàn của bạn.</p>
        <button type="button" aria-haspopup="dialog" className="coffee-customer-pill coffee-customer-primary" onClick={() => openAuth()}>
          <LogIn size={15} aria-hidden="true" /> Đăng nhập
        </button>
      </section>
    );
  }
  return (
<>
{activeTab === 'history' && (
          <div className="coffee-booking-history max-w-4xl mx-auto space-y-4">
            <div className="coffee-customer-surface flex flex-col justify-between gap-3 p-3.5 sm:flex-row sm:items-center">
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { id: 'UPCOMING', label: 'Sắp tới' },
                  { id: 'PAST', label: 'Lịch sử' },
                  { id: 'ALL', label: 'Tất cả' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={historyTimeFilter === tab.id}
                    onClick={() => setHistoryTimeFilter(tab.id)}
                    className="coffee-customer-pill"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <select
                aria-label="Lọc trạng thái đặt bàn"
                value={historyStatusFilter}
                onChange={(e) => setHistoryStatusFilter(e.target.value)}
                className="coffee-customer-pill max-w-full"
              >
                <option value="ALL">Tất cả trạng thái</option>
                <option value="PENDING">Đang chờ duyệt</option>
                <option value="APPROVED">Đã được duyệt</option>
                <option value="COMPLETED">Đã nhận bàn</option>
                <option value="CANCEL_REQUESTED">Đang chờ duyệt hủy</option>
                <option value="REJECTED">Bị từ chối</option>
                <option value="CANCELLED">Đã hủy</option>
              </select>
            </div>

            {history.loading ? (
              <LoadingState message="Đang tải lịch đặt bàn của bạn…" />
            ) : history.items.length === 0 ? !history.error && (
              <div className="coffee-customer-surface grid justify-items-center gap-3 p-8 text-center">
                <CalendarIcon size={26} aria-hidden="true" className="text-[var(--coffee-accent)]" />
                <p className="text-sm text-[var(--coffee-muted)]">Không có lịch đặt bàn phù hợp.</p>
              </div>
            ) : (
              <div className="coffee-booking-history-list coffee-invoice-list">{history.items.map((b) => {
                const st = STATUS_META[b.status] || { label: b.status, badge: 'bg-stone-100 text-stone-700' };
                const isUnpaidPayPal =
                  b.paymentMethod === 'PAYPAL' && b.paymentStatus !== 'PAID' && b.status === 'PENDING';
                const checkedInCount = b.groupTables?.filter((table) => table.status === 'COMPLETED').length ?? 0;
                const anyCheckedIn = checkedInCount > 0;
                const groupStatusLabel = anyCheckedIn && checkedInCount < b.groupTables.length
                  ? `Đã nhận ${checkedInCount}/${b.groupTables.length} bàn` : null;
                const canModifyOrCancel = !anyCheckedIn && !b.isPast && b.paymentStatus !== 'PAID' && !b.isPrepaid && (b.status === 'PENDING' || b.status === 'APPROVED');
                const canRequestPaidCancellation = !anyCheckedIn && b.status === 'APPROVED' && b.paymentMethod === 'PAYPAL' && b.paymentStatus === 'PAID';
                const showArrivalNote = b.status === 'APPROVED';
                const paid = isPaidStatus(b.paymentStatus);
                const hasOrderOrPaid = b.items?.length > 0 || paid;
                const expanded = expandedBookingId === b.bookingId;
                const panelId = historyId + '-' + b.bookingId;

                return (
                  <article key={b.bookingId} className="coffee-invoice-row">
                    <button type="button" aria-controls={panelId} aria-expanded={expanded}
                      onClick={() => setExpandedBookingId(expanded ? null : b.bookingId)}
                      className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 p-4 text-left hover:bg-[#f9f0e5] focus-visible:outline-amber-800 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,.8fr)_auto] sm:gap-x-5 sm:p-5">
                      <span className="min-w-0">
                        <span className="block text-xs font-extrabold uppercase text-[#8C6239]">{b.groupBookingId ? 'Nhóm' : 'Đơn'} #{b.bookingId}</span>
                        <strong className="mt-0.5 block break-words font-serif text-base text-[#1C140E] sm:text-lg">
                          {b.groupTables?.length ? b.groupTables.map((table) => table.tableName).join(', ') : b.tableName || `Bàn #${b.tableId}`}
                          {b.areaName ? ` · ${b.areaName}` : ''}
                        </strong>
                        <time className="mt-0.5 block text-xs text-[#7A6250]" dateTime={b.bookingTime}>
                          {new Date(b.bookingTime).toLocaleString('vi-VN')}
                        </time>
                      </span>
                      <span className="col-start-1 row-start-2 flex flex-wrap items-center gap-1.5 sm:col-start-2 sm:row-start-1">
                          <span
                            className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                              isUnpaidPayPal
                                ? 'bg-rose-100 text-rose-800 border-rose-200'
                                : st.badge
                            }`}
                          >
                            {isUnpaidPayPal ? 'Chờ thanh toán PayPal' : groupStatusLabel || st.label}
                          </span>
                          {b.hasPendingItemUpdate && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                              Đang chờ duyệt cập nhật
                            </span>
                          )}
                      </span>
                      <span className="col-span-2 row-start-3 text-left sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:text-right">
                        <span className="block text-[11px] font-bold text-[#5A4333]">
                          {b.paymentMethod === 'PAYPAL' ? 'PayPal' : 'Tiền mặt tại quán'}
                        </span>
                        <span className={`mt-0.5 block text-[11px] font-bold ${paid ? 'text-emerald-700' : 'text-amber-700'}`}>
                          {paid ? 'Đã thanh toán' : 'Chưa thanh toán'}
                        </span>
                        {(Number(b.finalAmount) > 0 || hasOrderOrPaid) && (
                          <span className="text-sm font-extrabold text-[#8C6239] block mt-0.5">
                            {formatVND(b.finalAmount)}
                          </span>
                        )}
                      </span>
                      <ChevronDown size={18} aria-hidden="true" className={`col-start-2 row-start-1 text-[#87532e] motion-safe:transition-transform sm:col-start-4 ${expanded ? 'rotate-180' : ''}`} />
                    </button>

                    <CustomerDisclosure id={panelId} expanded={expanded}>
                    <div className="space-y-3 border-t border-[#EADFCF] bg-[#fffdf9] p-4 sm:p-5">
                    {b.groupTables?.length > 0 && (
                      <ul className="text-sm text-[#624635]">
                        {b.groupTables.map((table) => <li key={table.bookingId}>
                          {table.tableName} · {STATUS_META[table.status]?.label || table.status}
                        </li>)}
                      </ul>
                    )}

                    {isUnpaidPayPal && !b.isPast && (
                      <div className="bg-rose-50 border border-rose-200 rounded-xl p-2.5 text-[11px] text-rose-800 font-medium flex items-center gap-2">
                        <AlertCircle size={15} className="shrink-0 text-rose-600" />
                        <span>
                          Đơn chưa hoàn tất thanh toán PayPal nên hệ thống <strong>chưa xác nhận giữ bàn</strong>. Hệ thống sẽ đối soát giao dịch quá hạn. Không trả tiền lần nữa nếu đã bị trừ tiền.
                        </span>
                      </div>
                    )}

                    {/* DANH SÁCH MÓN ĐẶT TRƯỚC */}
                    {b.items && b.items.length > 0 && (
                      <div className="bg-[#FCFAF7] border border-[#E5DBCB] rounded-xl p-3 space-y-1.5">
                        <span className="text-[10px] font-bold uppercase text-[#7A6250] block">Món đặt trước:</span>
                        {b.items.map((it, idx) => (
                          <div key={idx} className="text-xs flex justify-between items-start gap-2">
                            <div>
                              <span className="font-bold text-[#2C1E16]">
                                {it.quantity}x {it.productName}
                              </span>
                              {it.sizeName && <span className="text-[10px] text-[#8C6239] ml-1">({it.sizeName})</span>}
                              {it.toppings?.length > 0 && (
                                <span className="block text-[10px] text-[#7A6250]">
                                  + {it.toppings.map((tp) => `${tp.toppingName} x${tp.quantity}`).join(', ')}
                                </span>
                              )}
                              {it.note && <span className="block text-[10px] italic text-stone-500">Ghi chú: {it.note}</span>}
                            </div>
                            <span className="font-bold text-[#5A4333] shrink-0">{formatVND(it.itemTotal)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {!b.items?.length && <p className="text-xs text-[#7A6250]">Đơn này chưa có món đặt trước.</p>}

                    {b.note && <p className="text-xs text-[#6B5647] italic">Ghi chú đặt bàn: {b.note}</p>}
                    {b.cancelReason && <p className="text-xs text-rose-600 font-medium">Lý do hủy: {b.cancelReason}</p>}

                    {/* CÁC NÚT THAO TÁC */}
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {isUnpaidPayPal && !b.isPast && (
                        <button
                          type="button"
                          disabled={retryingBookingId === b.bookingId}
                          onClick={() => handleRetryPayPal(b)}
                          className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1 shadow-sm"
                        >
                          {retryingBookingId === b.bookingId ? (
                            <Loader2 size={13} className="animate-spin" />
                          ) : (
                            <CreditCard size={13} />
                          )}
                          Thanh toán PayPal ngay
                        </button>
                      )}

                      {hasOrderOrPaid && (
                        <button
                          type="button"
                          onClick={() => setInvoiceBooking(b)}
                          className="px-3 py-1.5 rounded-xl border border-[#C6A15B] bg-[#FBF6EE] text-[#8C6239] text-xs font-bold flex items-center gap-1"
                        >
                          <Receipt size={13} /> {paid ? 'Xem hóa đơn' : 'Xem món đặt trước'}
                        </button>
                      )}

                      {canModifyOrCancel && (
                        <>
                          {!isUnpaidPayPal && !b.groupBookingId && (
                            <button
                              type="button"
                              onClick={() => openEditBookingModal(b)}
                              className="px-3 py-1.5 rounded-xl border border-[#E5DBCB] bg-[#FCFAF7] hover:bg-[#EADFCF]/50 text-[#3D291D] text-xs font-bold flex items-center gap-1"
                            >
                              <Edit3 size={13} /> Cập nhật bàn / giờ / món
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setCancelModalBooking(b);
                              setCancelReason('');
                            }}
                            className="px-3 py-1.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1"
                          >
                            <Ban size={13} /> {isUnpaidPayPal ? 'Hủy đơn ngay' : 'Yêu cầu hủy'}
                          </button>
                        </>
                      )}

                      {canRequestPaidCancellation && (
                        <button type="button" onClick={() => { setCancelReason(''); setCancelModalBooking(b); }} className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-700">Yêu cầu hủy</button>
                      )}
                      {showArrivalNote && <p className="text-xs font-semibold">{bookingArrivalNote}</p>}
                    </div>
                    </div>
                    </CustomerDisclosure>
                  </article>
                );
              })}</div>
            )}
            <CustomerHistoryControls history={history} />
          </div>
        )}
</>
  );
}
