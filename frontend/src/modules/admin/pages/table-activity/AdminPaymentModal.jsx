import React from 'react';
import { CheckCircle, Loader2, X, Banknote, CreditCard, AlertCircle } from 'lucide-react';
import { formatVND, ITEM_STATUS_BADGE, CASH_QUICK_AMOUNTS } from './adminActivityUtils';

export default function AdminPaymentModal({state}) {
 const { paymentConfirmModal, setPaymentConfirmModal, paymentSubmitting, handleConfirmPaymentSubmit } = state;
 const cashReceived = paymentConfirmModal?.cashReceived?.trim();
 const cashInvalid = paymentConfirmModal?.method === 'CASH'
   && (!cashReceived || !Number.isFinite(Number(cashReceived)) || Number(cashReceived) < paymentConfirmModal.amountToPay);
 return (<>
{paymentConfirmModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-xs z-[65] flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[92vh]">
            <div className="p-5 bg-slate-950 border-b border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-lg text-emerald-400 flex items-center gap-2">
                  <CheckCircle size={20} /> {paymentConfirmModal.title}
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">{paymentConfirmModal.subtitle}</p>
              </div>
              <button
                onClick={() => !paymentSubmitting && setPaymentConfirmModal(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {Array.isArray(paymentConfirmModal.items) && paymentConfirmModal.items.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 max-h-48 overflow-y-auto">
                  <div className="text-xs font-black uppercase text-slate-400">
                    Chi tiết thanh toán ({paymentConfirmModal.items.length} mục)
                  </div>
                  <div className="space-y-1.5 divide-y divide-slate-800/70">
                    {paymentConfirmModal.items.map((it, idx) => {
                      const stBadge =
                        ITEM_STATUS_BADGE[String(it.status || 'PENDING').toUpperCase()] ||
                        ITEM_STATUS_BADGE.PENDING;
                      return (
                        <div
                          key={idx}
                          className="pt-1.5 first:pt-0 flex items-center justify-between text-xs sm:text-sm gap-2"
                        >
                          <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                            <span className="text-slate-200 truncate">
                              {it.productName} {it.sizeName ? `(${it.sizeName})` : ''}{' '}
                              <strong className="text-amber-300">x{it.quantity}</strong>
                            </span>
                            {it.status && (
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${stBadge.cls}`}
                              >
                                {stBadge.label}
                              </span>
                            )}
                          </div>
                          <span className="font-bold text-slate-100 shrink-0">
                            {formatVND(
                              it.subTotal ?? Number(it.price || 0) * Number(it.quantity || 1)
                            )}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-sm">
                <div className="flex justify-between text-slate-300">
                  <span>Tạm tính:</span>
                  <span className="font-bold">
                    {formatVND(
                      paymentConfirmModal.originalAmount || paymentConfirmModal.amountToPay
                    )}
                  </span>
                </div>
                {Number(paymentConfirmModal.discountAmount || 0) > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Giảm giá Voucher:</span>
                    <span className="font-bold">
                      -{formatVND(paymentConfirmModal.discountAmount)}
                    </span>
                  </div>
                )}
                <div className="pt-2 border-t border-slate-800 flex justify-between items-center">
                  <span className="font-black text-white">SỐ TIỀN CẦN THU:</span>
                  <span className="text-2xl font-black text-amber-300">
                    {formatVND(paymentConfirmModal.amountToPay)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black uppercase text-slate-300">
                  Phương thức thanh toán
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={paymentSubmitting}
                    aria-pressed={paymentConfirmModal.method === 'CASH'}
                    onClick={() =>
                      setPaymentConfirmModal((prev) => ({
                        ...prev,
                        method: 'CASH',
                      }))
                    }
                    className={`p-3.5 rounded-2xl border font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
                      paymentConfirmModal.method === 'CASH'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-lg shadow-emerald-500/20'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <Banknote size={18} /> Tiền mặt
                  </button>

                  <button
                    type="button"
                    disabled={paymentSubmitting}
                    aria-pressed={paymentConfirmModal.method === 'PAYPAL'}
                    onClick={() =>
                      setPaymentConfirmModal((prev) => ({ ...prev, method: 'PAYPAL' }))
                    }
                    className={`p-3.5 rounded-2xl border font-black text-sm flex items-center justify-center gap-2 transition cursor-pointer ${
                      paymentConfirmModal.method === 'PAYPAL'
                        ? 'bg-sky-500 text-slate-950 border-sky-400 shadow-lg shadow-sky-500/20'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <CreditCard size={18} /> PayPal / Online
                  </button>
                </div>
              </div>

              {paymentConfirmModal.method === 'CASH' && paymentConfirmModal.paypalPending && (
                <p className="text-sm text-amber-300">
                  Đơn đang có mã PayPal. Hệ thống sẽ kiểm tra giao dịch trước khi ghi nhận tiền mặt.
                </p>
              )}
              {paymentConfirmModal.method === 'CASH' && (
                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-black uppercase text-slate-300">
                      Tiền khách đưa (VNĐ)
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setPaymentConfirmModal((prev) => ({
                          ...prev,
                          cashReceived: String(prev.amountToPay || 0),
                        }))
                      }
                      className="text-xs font-black text-emerald-400 hover:underline cursor-pointer"
                    >
                      Thu đủ {formatVND(paymentConfirmModal.amountToPay)}
                    </button>
                  </div>

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={paymentConfirmModal.cashReceived}
                    onChange={(e) =>
                      setPaymentConfirmModal((prev) => ({
                        ...prev,
                        cashReceived: e.target.value,
                      }))
                    }
                    placeholder="Nhập số tiền khách đưa..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-base font-black text-white focus:outline-none focus:border-emerald-400"
                  />

                  <div className="flex flex-wrap gap-2">
                    {CASH_QUICK_AMOUNTS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          setPaymentConfirmModal((prev) => ({
                            ...prev,
                            cashReceived: String(preset),
                          }))
                        }
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        {formatVND(preset)}
                      </button>
                    ))}
                  </div>

                  {(() => {
                    if (!cashReceived) return null;
                    const received = Number(cashReceived);
                    const diff = received - Number(paymentConfirmModal.amountToPay || 0);
                    return diff < 0 ? (
                      <div className="flex items-center gap-2 text-xs font-bold text-rose-400 pt-1">
                        <AlertCircle size={15} />
                        <span>Khách đưa còn thiếu {formatVND(Math.abs(diff))}</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between pt-2 border-t border-slate-800 text-sm">
                        <span className="text-slate-300 font-semibold">Tiền thối lại khách:</span>
                        <span className="text-lg font-black text-emerald-400">
                          {formatVND(diff)}
                        </span>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="payment-member-contact" className="text-xs font-black uppercase text-slate-300">
                  Tài khoản tích điểm (tùy chọn)
                </label>
                <input
                  type="text"
                  id="payment-member-contact"
                  placeholder="Email hoặc SĐT thành viên"
                  value={paymentConfirmModal.email}
                  onChange={(e) =>
                    setPaymentConfirmModal((prev) => ({ ...prev, email: e.target.value, error: '' }))
                  }
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>
            </div>

            {paymentConfirmModal.error && (
              <p role="alert" className="mx-4 mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm font-medium text-rose-800">
                {paymentConfirmModal.error}
              </p>
            )}
            <div className="p-4 bg-slate-950 border-t border-slate-800 flex items-center gap-3">
              <button
                type="button"
                disabled={paymentSubmitting}
                onClick={() => setPaymentConfirmModal(null)}
                className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-sm cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={paymentSubmitting || cashInvalid}
                onClick={handleConfirmPaymentSubmit}
                className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer"
              >
                {paymentSubmitting ? (
                  <>
                    <Loader2 size={18} className="animate-spin" /> Đang xử lý...
                  </>
                ) : (
                  <>
                    <CheckCircle size={18} /> {paymentConfirmModal.method==='PAYPAL'?'Tạo QR PayPal':'Xác nhận đã thu tiền'}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
 </>);
}
