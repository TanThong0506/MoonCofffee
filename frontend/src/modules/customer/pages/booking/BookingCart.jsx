import QuantityInput from '../../../../components/QuantityInput';
import { useId } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ShoppingBag, X, Minus, Plus, Trash2, Ticket, Wallet, CreditCard, Loader2 } from 'lucide-react';
import { formatVND } from './bookingUtils';

export default function BookingCart({ model, areaName }) {
  const {
    bookingCartButtonRef, bookingDateFormatted, bookingTimeFormatted, cartItems, discountAmount, finalTotal, generalNote,
    handleRemoveCartItem, handleUpdateItemNote, handleUpdateQuantity, isBookingCartOpen,
    isSelectedDateTimeInPast, loadingSubmit, loadingTables, paymentMethod, pendingBookingId,
    selectedTable, selectedTables, selectedVoucher, setGeneralNote, setIsBookingCartOpen, setPaymentMethod,
    setSelectedVoucher, subTotal, vouchers, matchingVouchers, voucherCatalog, voucherEligibleTotal, retryVouchers, wantPreorder,
  } = model;
  const panelId = useId();
  const reducedMotion = useReducedMotion();
  const itemCount = cartItems.reduce((total, item) => total + Number(item.quantity ?? 0), 0);
  const hidden = { opacity: 0, y: reducedMotion ? 0 : 12 };
  const voucherSelectVisible = !selectedVoucher && vouchers.length > 0;
  const minimumVoucherAmount = vouchers.length === 0 && matchingVouchers.length > 0
    ? Math.min(...matchingVouchers.map((voucher) => Number(voucher.minOrderAmount ?? 0))) : null;

  return (
    <div className="coffee-booking-cart-dock" onKeyDown={(event) => {
      if (event.key === 'Escape' && isBookingCartOpen) {
        setIsBookingCartOpen(false);
        bookingCartButtonRef.current?.focus();
      }
    }}>
      <button ref={bookingCartButtonRef} type="button"
        aria-label={itemCount ? 'Giỏ đặt bàn, ' + itemCount + ' món' : 'Giỏ đặt bàn'}
        aria-expanded={isBookingCartOpen} aria-controls={isBookingCartOpen ? panelId : undefined}
        onClick={() => setIsBookingCartOpen((open) => !open)}
        className="relative grid size-16 place-items-center rounded-full border-2 border-[#C6A15B]/50 bg-[#1C140E] text-[#C6A15B] shadow-[0_14px_30px_-6px_rgba(28,20,14,0.48)] hover:bg-[#352417]">
        {isBookingCartOpen ? <X size={24} aria-hidden="true" /> : <ShoppingBag size={24} aria-hidden="true" />}
        {itemCount > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-6 min-w-6 place-items-center rounded-full border-2 border-[#FAF6EE] bg-[#C6A15B] px-1 text-xs font-black text-[#1C140E]">
            {itemCount}
          </span>
        )}
      </button>

      <AnimatePresence initial={false}>
        {isBookingCartOpen && (
          <motion.section id={panelId} aria-labelledby={panelId + '-title'} className="coffee-booking-checkout"
            initial={hidden} animate={{ opacity: 1, y: 0 }} exit={{ ...hidden, pointerEvents: 'none' }}
            transition={{ duration: reducedMotion ? 0 : .2 }}>
            <header className="border-b border-[#EADFCF] bg-[#F5E8D5] px-4 py-3">
              <h2 id={panelId + '-title'} className="font-serif text-lg font-bold text-[#3D291D]">Thông tin đặt bàn</h2>
            </header>
            <div className="coffee-booking-cart-body space-y-4 p-4">
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 rounded-2xl border border-[#E5DBCB] bg-[#FCFAF7] p-3.5 text-xs text-[#5A4333]">
                <dt>Thời gian</dt>
                <dd className="text-right font-semibold text-[#1C140E]">{bookingDateFormatted} lúc {bookingTimeFormatted}</dd>
                {areaName && <>
                  <dt>Khu vực</dt>
                  <dd className="break-words text-right font-semibold">{areaName}</dd>
                </>}
                <dt>Bàn</dt>
                <dd className="break-words text-right font-semibold text-[#8C6239]">
                  {selectedTables.map((table) => table.tableName || 'Bàn ' + table.id).join(', ')}
                </dd>
                {selectedTables.length > 1 && <>
                  <dt>Món đặt trước</dt>
                  <dd className="text-right font-semibold">Phục vụ tại {selectedTable.tableName || 'Bàn ' + selectedTable.id}</dd>
                </>}
              </dl>

              {/* DANH SÁCH MÓN ĐÃ CHỌN */}
              {wantPreorder && cartItems.length > 0 && (
                <div className="space-y-2.5">
                  <span className="text-[10px] font-bold uppercase text-[#7A6250]">MÓN ĐẶT TRƯỚC ({cartItems.length})</span>
                  {cartItems.map((item) => (
                    <div key={item.cartItemId} className="p-2.5 border border-[#EADFCF] rounded-2xl bg-[#FCFAF7] space-y-1.5">
                      <div className="flex flex-wrap items-start justify-between gap-2 text-xs">
                        <div className="min-w-0 break-words">
                          <span className="font-bold text-[#2C1E16]">{item.name}</span>
                          {item.sizeName && (
                            <span className="ml-1 text-[10px] font-bold text-[#8C6239] bg-amber-100 px-1.5 py-0.5 rounded">
                              {item.isCombo ? item.sizeName : 'Size ' + item.sizeName}
                            </span>
                          )}
                          {item.toppings?.length > 0 && (
                            <div className="text-[10px] text-[#7A6250] mt-0.5">
                              + Topping: {item.toppings.map((t) => `${t.toppingName} (x${t.quantity})`).join(', ')}
                            </div>
                          )}
                          {item.allowVoucher === false && (
                            <div className="mt-0.5 text-[11px] text-[#765334]">Không áp dụng voucher</div>
                          )}
                          <div className="text-[11px] font-bold text-[#8C6239] mt-0.5">
                            {formatVND(item.price * item.quantity)}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button type="button" onClick={() => handleUpdateQuantity(item.cartItemId, -1)} className="p-1 rounded bg-[#EADFCF]"><Minus size={11} /></button>
                          <QuantityInput value={item.quantity} onChange={(value) => handleUpdateQuantity(item.cartItemId, value - item.quantity)} />
                          <button type="button" onClick={() => handleUpdateQuantity(item.cartItemId, 1)} className="p-1 rounded bg-[#EADFCF]"><Plus size={11} /></button>
                          <button type="button" onClick={() => handleRemoveCartItem(item.cartItemId)} className="p-1 text-rose-500"><Trash2 size={12} /></button>
                        </div>
                      </div>
                      <input
                        type="text"
                        value={item.note}
                        onChange={(e) => handleUpdateItemNote(item.cartItemId, e.target.value)}
                        placeholder="Ghi chú món (ít đường, không đá...)"
                        className="w-full bg-white border border-[#E5DBCB] rounded-xl py-1 px-2 text-[11px] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              )}

              {/* VOUCHER */}
              {wantPreorder && cartItems.length > 0 && (
                <div className="pt-2 border-t border-[#EADFCF]">
                  <label htmlFor={voucherSelectVisible ? panelId + '-voucher' : undefined} className="text-xs font-bold text-[#65432d] mb-1.5 flex items-center gap-1">
                    <Ticket size={15} className="text-[#8C6239]" aria-hidden="true" /> Voucher cho món đặt trước
                  </label>
                  {voucherEligibleTotal <= 0 ? (
                    <p className="text-xs text-[#7A6250]">Giỏ chưa có món đủ điều kiện áp dụng voucher.</p>
                  ) : selectedVoucher ? (
                    <div className="p-2 border border-[#C6A15B] bg-[#FBF6EE] rounded-xl flex items-center justify-between">
                      <span className="font-bold text-xs text-[#8C6239]">{selectedVoucher.code}</span>
                      <button type="button" onClick={() => setSelectedVoucher(null)} className="text-rose-600 text-xs font-bold underline">Hủy</button>
                    </div>
                  ) : voucherSelectVisible ? (
                    <select
                      id={panelId + '-voucher'}
                      value=""
                      onChange={(e) => {
                        const found = vouchers.find((v) => v.code === e.target.value);
                        setSelectedVoucher(found || null);
                      }}
                      className="w-full bg-[#FCFAF7] border border-[#E5DBCB] rounded-xl py-2 px-3 text-xs focus:outline-none"
                    >
                      <option value="">Chọn voucher</option>
                      {vouchers.map((v) => (
                        <option key={v.id} value={v.code} disabled={v.expired || v.remainingUses === 0}>
                          {v.code} · Giảm {v.discountType === 'PERCENTAGE' ? `${v.discountValue}%` : formatVND(v.discountValue)}
                          {v.voucherScope === 'SPECIFIC_PRODUCT' ? ' · Món được chọn' : ''}
                          {Number(v.minOrderAmount) > 0 ? ' · từ ' + formatVND(v.minOrderAmount) : ''}
                          {v.expired ? ' · Voucher đã hết hạn' : v.remainingUses === 0 ? ' · Hết lượt sử dụng' : ''}
                        </option>
                      ))}
                    </select>
                  ) : !voucherCatalog.loading && !voucherCatalog.error && (
                    <p className="text-xs text-[#7A6250]">
                      {minimumVoucherAmount !== null
                        ? `Cần ít nhất ${formatVND(minimumVoucherAmount)} tiền món đủ điều kiện để áp voucher.`
                        : 'Chưa có voucher phù hợp cho đơn này.'}
                    </p>
                  )}
                  {voucherEligibleTotal > 0 && voucherCatalog.loading && <p role="status" className="mt-1 text-xs text-[#7A6250]">Đang tải voucher…</p>}
                  {voucherEligibleTotal > 0 && voucherCatalog.error && (
                    <p role="status" className="mt-1 text-xs text-[#7A6250]">
                      {voucherCatalog.error}{' '}
                      <button type="button" className="font-semibold underline" onClick={retryVouchers}>Thử lại</button>
                    </p>
                  )}
                  {voucherEligibleTotal > 0 && voucherEligibleTotal < subTotal && (
                    <p className="mt-1 text-xs text-[#7A6250]">Tiền món đủ điều kiện {formatVND(voucherEligibleTotal)}</p>
                  )}
                </div>
              )}

              {/* BẢNG TÍNH TIỀN */}
              {wantPreorder && (
                <div className="space-y-1.5 pt-3 border-t border-[#EADFCF] text-xs">
                  <div className="flex justify-between text-[#7A6250]"><span>Tiền món & topping:</span><span>{formatVND(subTotal)}</span></div>
                  {discountAmount > 0 && <div className="flex justify-between text-emerald-700 font-bold"><span>Giảm Voucher:</span><span>-{formatVND(discountAmount)}</span></div>}
                  <div className="flex justify-between text-sm font-extrabold text-[#1C140E] pt-2 border-t border-dashed border-[#EADFCF]">
                    <span>Tổng thanh toán (100%):</span>
                    <span className="text-[#8C6239]">{formatVND(finalTotal)}</span>
                  </div>
                </div>
              )}

              {/* HÌNH THỨC THANH TOÁN */}
              {wantPreorder && cartItems.length > 0 && <div className="pt-1">
                <p className="block text-xs font-bold text-[#7A6250] mb-2">
                  {finalTotal > 0 ? 'Bạn muốn thanh toán món đặt trước lúc nào?' : 'Tiền món đặt trước còn 0 ₫.'}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('CASH')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                      paymentMethod === 'CASH' ? 'border-[#8C6239] bg-[#F7F2EB] text-[#3D291D]' : 'border-[#E5DBCB] text-[#7A6250]'
                    }`}
                  >
                    <Wallet size={14} /> Trả tiền mặt tại quán
                  </button>
                  <button
                    type="button"
                    disabled={finalTotal <= 0}
                    onClick={() => setPaymentMethod('PAYPAL')}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 ${
                      finalTotal <= 0
                        ? 'border-stone-200 bg-stone-100 text-stone-400 cursor-not-allowed'
                        : paymentMethod === 'PAYPAL'
                        ? 'border-[#8C6239] bg-[#F7F2EB] text-[#3D291D]'
                        : 'border-[#E5DBCB] text-[#7A6250]'
                    }`}
                  >
                    <CreditCard size={14} /> Trả trước qua PayPal
                  </button>
                </div>
                {paymentMethod === 'CASH' && <p className="mt-2 text-xs text-[#7A6250]">
                  Chờ chủ quán, admin hoặc thu ngân duyệt.{finalTotal > 0 && ' Hóa đơn thanh toán tại quán.'}
                </p>}
              </div>}

              <textarea
                rows={2}
                value={generalNote}
                onChange={(e) => setGeneralNote(e.target.value)}
                placeholder="Ghi chú vị trí bàn hoặc yêu cầu thêm..."
                className="w-full bg-[#FCFAF7] border border-[#E5DBCB] rounded-xl p-2.5 text-xs focus:outline-none"
              />
            </div>
            <footer className="border-t border-[#EADFCF] px-4 py-3">
              <button
                type="submit"
                disabled={loadingSubmit || isSelectedDateTimeInPast || Boolean(pendingBookingId) || loadingTables}
                className="w-full py-3.5 rounded-full bg-[#3D291D] hover:bg-[#2A1B12] disabled:opacity-50 text-[#FDFBF7] font-bold text-xs uppercase tracking-widest shadow-lg flex items-center justify-center gap-2"
              >
                {loadingSubmit ? (
                  <Loader2 className="animate-spin" size={18} />
                ) : paymentMethod === 'PAYPAL' ? (
                  'TIẾP TỤC VỚI PAYPAL'
                ) : (
                  'GỬI YÊU CẦU ĐẶT BÀN'
                )}
              </button>
            </footer>
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
