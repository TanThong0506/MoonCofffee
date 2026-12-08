import QuantityInput from '../../../../../components/QuantityInput';
import { formatVND as formatMoneyVnd } from '../../../../../utils/money';
import TableVoucherPicker from './TableVoucherPicker';
import MediaImage from '../../../../../components/MediaImage';
import { getLocalItemCupUnitPrice, DEFAULT_PRODUCT_IMAGE, ITEM_STATUS_CONFIG } from '../shared/orderUtils';
import { AnimatePresence, motion } from 'framer-motion';
import { Receipt, X, Coffee, UserCheck, Sparkles, Minus, Plus, Trash2, Ticket, RotateCcw, Send, CreditCard, QrCode } from 'lucide-react';
import React from 'react';
import '../shared/orderCatalog.css';

export const TableMiniCartPopover = ({
  isOpen,
  onClose,
  tableLabel,
  areaLabel,
  userProfile,
  staffAccount,
  onGoAuth,
  localCart,
  currentOrder,
  canModifyItems = false,
  tableStatus,
  loadVoucherOptions,
  onApplyVoucher,
  onUpdateLocalQty,
  onRemoveLocal,
  onCancelApi,
  cancellingItemId,
  onOpenAddToppingForOrderedItem,
  onPayment,
  onCancelPaymentRequest,
  isCancellingPayment,
  isPaying,
  onSubmitOrder,
  orderBlocked,
  isSubmittingOrder,
  sessionOrdersLabel,
  onOpenSessionBills,
}) => {
  const orderedItems = (currentOrder?.items || []).filter((item) => item.status !== 'CANCELLED');
  const isCartEmpty = localCart.length === 0 && orderedItems.length === 0;
  const isPaymentRequested = tableStatus === 'PAYMENT_REQUESTED';
  const isOutOfService = tableStatus === 'OUT_OF_SERVICE';

  const localTotalQty = localCart.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const localSubtotal = localCart.reduce(
    (sum, item) => getLocalItemCupUnitPrice(item) * (item.quantity || 1),
    0
  );

  const orderedDiscount = Number(currentOrder?.discountAmount || 0);
  const orderedFinal = Number(currentOrder?.totalAmount || 0);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0, scale: 0.85, y: 18 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.85, y: 18 }}
          transition={{ type: 'spring', damping: 24, stiffness: 300 }}
          style={{ transformOrigin: 'bottom right' }}
          className="coffee-order-cart bg-[#FAF6EE] rounded-[28px] border border-[#D9CBB5] shadow-[0_24px_60px_-15px_rgba(28,20,14,0.32)] flex flex-col overflow-hidden"
        >
          <div className="px-4 py-3.5 bg-[#1C140E] text-[#FAF6EE] flex items-center justify-between shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C6A15B] shrink-0" />
                <h3 className="text-sm font-bold truncate">{tableLabel}</h3>
                {localTotalQty > 0 && (
                  <span className="text-[10px] font-extrabold bg-[#C6A15B] text-[#1C140E] px-2 py-0.5 rounded-full shrink-0">
                    {localTotalQty} chưa gửi
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#E3CC9A]/80 truncate mt-0.5 pl-4">
                {areaLabel ? `Khu vực: ${areaLabel}` : 'Phục vụ tại bàn'}
              </p>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {sessionOrdersLabel && (
                <button
                  type="button"
                  onClick={onOpenSessionBills}
                  className="text-[11px] font-extrabold text-[#15803D] bg-[#DCFCE7] hover:bg-[#BBF7D0] px-2.5 py-1 rounded-full flex items-center gap-1 transition-colors"
                >
                  <Receipt size={12} /> {sessionOrdersLabel}
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-full text-[#E3CC9A]/80 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={17} />
              </button>
            </div>
          </div>

          {isCartEmpty ? (
            <div className="py-10 px-6 text-center text-[#7A6250] space-y-3">
              <div className="w-14 h-14 bg-white border border-[#EADFCF] rounded-2xl flex items-center justify-center mx-auto shadow-sm">
                <Coffee size={24} className="text-[#8C6239]" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#1C140E]">
                  {sessionOrdersLabel ? 'Chưa có món mới đang chờ' : 'Giỏ hàng tại bàn đang trống'}
                </p>
                <p className="text-xs mt-1">
                  {sessionOrdersLabel
                    ? 'Bạn có thể gọi thêm món mới hoặc xem các món đã gọi.'
                    : 'Chọn thức uống hoặc gói Combo ưu đãi để thêm vào giỏ nhé!'}
                </p>
              </div>
              {sessionOrdersLabel && (
                <button
                  type="button"
                  onClick={onOpenSessionBills}
                  className="inline-flex items-center gap-1.5 bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] px-4 py-2 rounded-full text-xs font-extrabold transition-colors"
                >
                  <Receipt size={14} /> Xem {sessionOrdersLabel.toLowerCase()}
                </button>
              )}
            </div>
          ) : (
            <div className="coffee-order-cart-scroll flex-1 space-y-3 p-3 sm:p-4">
              {userProfile ? (
                <div className="bg-white border border-[#EADFCF] px-3 py-2 rounded-xl flex items-center justify-between text-[11px]">
                  <span className="text-[#7A6250] flex items-center gap-1.5 truncate">
                    <UserCheck size={14} className="text-emerald-600 shrink-0" />
                    <span className="truncate">
                      Thành viên: <strong className="text-[#1C140E]">{userProfile.fullName}</strong>
                    </span>
                  </span>
                  <span className="text-[10px] font-extrabold text-[#8C6239] bg-[#F7F2EB] px-2 py-0.5 rounded-md shrink-0 uppercase">
                    {userProfile.rankName}
                  </span>
                </div>
              ) : staffAccount ? (
                <div className="bg-[#2B1D16] text-[#FAF6EE] px-3 py-2.5 rounded-2xl border border-[#C6A15B]/40 flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#E3CC9A]/90 leading-snug">
                    <strong className="text-[#C6A15B]">Hỗ trợ khách:</strong> Đơn tạo dạng{' '}
                    <strong>Khách vãng lai</strong>.
                  </span>
                  <button
                    type="button"
                    onClick={() => onGoAuth('login')}
                    className="px-2.5 py-1 rounded-lg bg-[#C6A15B] text-[#1C140E] text-[10px] font-extrabold shrink-0 hover:bg-[#E3CC9A] transition"
                  >
                    Đổi TK Khách
                  </button>
                </div>
              ) : (
                <div className="bg-gradient-to-r from-[#2B1D16] to-[#1C140E] text-[#FAF6EE] p-3 rounded-2xl border border-[#C6A15B]/40 flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#C6A15B] flex items-center gap-1">
                      <Sparkles size={12} /> Ưu đãi thành viên
                    </p>
                    <p className="text-[11px] text-[#E3CC9A]/90 leading-snug mt-0.5">
                      Đăng nhập để dùng Voucher & tự động lưu hóa đơn vào hồ sơ.
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onGoAuth('login')}
                      className="px-2.5 py-1 rounded-lg bg-[#C6A15B] text-[#1C140E] text-[10px] font-extrabold hover:bg-[#E3CC9A] transition"
                    >
                      Đăng nhập
                    </button>
                    <button
                      type="button"
                      onClick={() => onGoAuth('register')}
                      className="px-2.5 py-1 rounded-lg border border-[#C6A15B]/50 text-[#E3CC9A] text-[10px] font-bold hover:bg-white/10 transition"
                    >
                      Đăng ký
                    </button>
                  </div>
                </div>
              )}

              {localCart.length > 0 && (
                <div className="space-y-2.5">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#B45309] bg-[#FEF3C7] px-2 py-0.5 rounded-md inline-block">
                    Chưa gửi • {formatMoneyVnd(localSubtotal)}
                  </span>

                  <div className="space-y-2">
                    {localCart.map((item, idx) => {
                      const isComboItem = Boolean(item.isCombo) || Boolean(item.comboId);
                      const cupUnit = getLocalItemCupUnitPrice(item);
                      const lineTotal = cupUnit * (item.quantity || 1);

                      return (
                        <div
                          key={`local-${isComboItem ? `combo-${item.comboId}` : item.productId}-${
                            item.sizeName
                          }-${idx}`}
                          className="flex items-center gap-2.5 bg-white border border-[#EADFCF] p-2.5 rounded-2xl shadow-sm"
                        >
                          <MediaImage
                            src={item.cartImage || DEFAULT_PRODUCT_IMAGE}
                            alt={item.name}
                            className="w-11 h-11 rounded-xl object-cover bg-[#F5EFE6] shrink-0"
                          />

                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5">
                              {isComboItem && (
                                <span className="px-1.5 py-0.2 rounded bg-[#3D291D] text-[#C6A15B] text-[9px] font-black uppercase shrink-0">
                                  Combo
                                </span>
                              )}
                              <p className="font-extrabold text-[#1C140E] text-xs truncate">
                                {item.name}
                              </p>
                            </div>

                            <p className="text-[11px] text-[#7A6250] truncate">
                              {item.sizeName} •{' '}
                              <span className="font-bold text-[#8C6239]">
                                {formatMoneyVnd(lineTotal)}
                              </span>
                            </p>

                            {isComboItem &&
                              Array.isArray(item.comboItems) &&
                              item.comboItems.length > 0 && (
                                <p className="text-[10px] font-semibold text-[#8C6239] truncate">
                                  Gồm:{' '}
                                  {item.comboItems
                                    .map(
                                      (ci) =>
                                        `${ci.quantity}x ${ci.productName}${
                                          ci.sizeName ? ` (${ci.sizeName})` : ''
                                        }`
                                    )
                                    .join(', ')}
                                </p>
                              )}

                            {!isComboItem &&
                              Array.isArray(item.toppings) &&
                              item.toppings.length > 0 && (
                                <p className="text-[10px] font-semibold text-[#8C6239] truncate">
                                  +{' '}
                                  {item.toppings
                                    .map((t) =>
                                      t.quantity > 1
                                        ? `${t.toppingName} x${t.quantity}`
                                        : t.toppingName
                                    )
                                    .join(', ')}
                                </p>
                              )}

                            {item.note && (
                              <p className="text-[10px] text-[#8C7D70] italic truncate">
                                "{item.note}"
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onUpdateLocalQty(idx, -1)}
                              className="w-6 h-6 rounded-lg bg-[#FAF6EE] border border-[#E5DBCB] flex items-center justify-center text-[#1C140E] hover:bg-[#EADFCF]"
                            >
                              <Minus size={11} />
                            </button>
                            <QuantityInput value={item.quantity} onChange={(value) => onUpdateLocalQty(idx, value - item.quantity)} />
                            <button
                              type="button"
                              onClick={() => onUpdateLocalQty(idx, 1)}
                              className="w-6 h-6 rounded-lg bg-[#FAF6EE] border border-[#E5DBCB] flex items-center justify-center text-[#1C140E] hover:bg-[#EADFCF]"
                            >
                              <Plus size={11} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveLocal(idx)}
                              className="ml-1 text-[#B8ABA0] hover:text-red-500 p-1"
                              title="Xóa"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {orderedItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#5A4333] bg-[#EADFCF] px-2 py-0.5 rounded-md">
                      Đã gọi tại bàn ({orderedItems.length} mục)
                    </span>
                    {currentOrder?.id && (
                      <span className="text-[11px] font-bold text-[#7A6250]">
                        Bill #{currentOrder.id}
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-[#F3ECE1] border border-[#EADFCF] rounded-2xl px-3 bg-white">
                    {orderedItems.map((item) => {
                      const isComboOrdered = Boolean(item.comboId) || Boolean(item.isCombo);
                      const rawItemName = item.comboName || item.productName || 'Thức uống';
                      const displayItemName = isComboOrdered
                        ? rawItemName.replace(/^\[Combo\]\s*/i, '')
                        : rawItemName;
                      const statusInfo =
                        ITEM_STATUS_CONFIG[item.status] || ITEM_STATUS_CONFIG.PENDING;
                      const lineTotal = Number(
                        item.totalPrice ??
                          (Number(item.price || 0) + Number(item.toppingTotalPrice || 0)) *
                            (item.quantity || 1)
                      );
                      const canModifyPending =
                        canModifyItems &&
                        ['AWAITING_CONFIRMATION', 'PENDING', 'IN_CART'].includes(item.status) &&
                        !isPaymentRequested &&
                        !isOutOfService;

                      return (
                        <div key={item.id} className="flex items-start justify-between gap-2 py-2.5">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {isComboOrdered && (
                                <span className="px-1.5 py-0.2 rounded bg-[#3D291D] text-[#C6A15B] text-[9px] font-black uppercase shrink-0">
                                  Combo
                                </span>
                              )}
                              <p className="font-bold text-[#1C140E] text-xs truncate">
                                <span className="text-[#8C6239] font-extrabold mr-1">
                                  {item.quantity}x
                                </span>
                                {displayItemName}
                              </p>
                            </div>

                            <p className="text-[10px] text-[#7A6250] truncate">
                              {isComboOrdered ? 'Trọn gói ưu đãi' : item.sizeName || 'Tiêu chuẩn'} •{' '}
                              {formatMoneyVnd(lineTotal)}
                            </p>

                            {isComboOrdered &&
                              Array.isArray(item.comboItems) &&
                              item.comboItems.length > 0 && (
                                <p className="text-[10px] font-semibold text-[#8C6239] truncate mt-0.5">
                                  Gồm:{' '}
                                  {item.comboItems
                                    .map(
                                      (ci) =>
                                        `${ci.quantity}x ${ci.productName}${
                                          ci.sizeName ? ` (${ci.sizeName})` : ''
                                        }`
                                    )
                                    .join(', ')}
                                </p>
                              )}

                            {!isComboOrdered &&
                              Array.isArray(item.toppings) &&
                              item.toppings.length > 0 && (
                                <p className="text-[10px] font-semibold text-[#8C6239] truncate mt-0.5">
                                  +{' '}
                                  {item.toppings
                                    .map((t) =>
                                      t.quantity > 1
                                        ? `${t.toppingName} x${t.quantity}`
                                        : t.toppingName
                                    )
                                    .join(', ')}
                                </p>
                              )}
                          </div>

                          <div className="flex flex-col items-end gap-1 shrink-0">
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-md font-bold ${statusInfo.className}`}
                            >
                              {statusInfo.label}
                            </span>

                            {canModifyPending && (
                              <div className="flex items-center gap-1">
                                {!isComboOrdered && ['AWAITING_CONFIRMATION', 'PENDING'].includes(item.status) && item.productId && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenAddToppingForOrderedItem(item)}
                                    className="text-[10px] font-bold text-[#8C6239] bg-[#FBF6EE] hover:bg-[#F3ECE1] border border-[#E5DBCB] px-1.5 py-0.5 rounded-md"
                                  >
                                    + Topping
                                  </button>
                                )}

                                <button
                                  type="button"
                                  disabled={cancellingItemId === item.id}
                                  onClick={() => onCancelApi(item.id)}
                                  className="text-[10px] font-bold text-red-600 bg-red-50 hover:bg-red-100 px-1.5 py-0.5 rounded-md disabled:opacity-50"
                                >
                                  {cancellingItemId === item.id ? '...' : 'Hủy'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {orderedItems.length > 0 && !isPaymentRequested && !isOutOfService && (
                <div className="bg-white rounded-2xl p-3 border border-[#EADFCF] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold text-[#1C140E] flex items-center gap-1">
                      <Ticket size={13} className="text-[#8C6239]" /> Mã ưu đãi giảm giá
                    </span>
                    {currentOrder?.voucherCode && (
                      <span className="text-[10px] font-extrabold text-[#15803D] bg-[#DCFCE7] px-2 py-0.5 rounded-md">
                        {currentOrder.voucherCode}
                      </span>
                    )}
                  </div>

                  <TableVoucherPicker key={currentOrder?.id} loadOptions={loadVoucherOptions}
                    onApply={onApplyVoucher} appliedCode={currentOrder?.voucherCode} />

                </div>
              )}
            </div>
          )}

          {!isCartEmpty && (
            <div className="space-y-2 shrink-0 border-t border-[#EADFCF] bg-white p-3 sm:p-3.5">
              {orderedItems.length > 0 && (
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="font-bold text-[#7A6250]">
                    Tổng bill hiện tại
                    {orderedDiscount > 0 ? ` (giảm ${formatMoneyVnd(orderedDiscount)})` : ''}
                  </span>
                  <span className="text-base font-black text-[#8C6239]">
                    {formatMoneyVnd(orderedFinal)}
                  </span>
                </div>
              )}

              {localCart.length > 0 &&
                !isOutOfService && !orderBlocked &&
                (isPaymentRequested ? (
                  <button
                    type="button"
                    disabled={isCancellingPayment}
                    onClick={onCancelPaymentRequest}
                    className="w-full bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-[#F59E0B]/40 py-2.5 rounded-2xl font-extrabold text-xs flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
                  >
                    <RotateCcw size={14} />
                    {isCancellingPayment ? 'Đang mở khóa...' : 'Hủy yêu cầu tính tiền để gọi thêm'}
                  </button>
                ) : (
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.97 }}
                    disabled={isSubmittingOrder}
                    onClick={() => onSubmitOrder()}
                    className="w-full bg-[#3D291D] text-[#C6A15B] py-3 rounded-2xl font-extrabold text-sm hover:bg-[#2A1B12] transition-colors shadow-lg shadow-[#3D291D]/20 flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    {isSubmittingOrder ? (
                      'Đang gửi đơn...'
                    ) : (
                      <>
                        <Send size={15} /> GỌI MÓN, TRẢ SAU ({localTotalQty} MỤC •{' '}
                        {formatMoneyVnd(localSubtotal)})
                      </>
                    )}
                  </motion.button>
                ))}

              {localCart.length > 0 && !isOutOfService && !orderBlocked && !isPaymentRequested && (
                <details className="rounded-xl border border-[#EADFCF] px-3 py-2 text-xs font-semibold text-[#5A4333]">
                  <summary className="cursor-pointer">Gửi món và thanh toán ngay</summary>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => onSubmitOrder('CASH')} disabled={isSubmittingOrder || isPaying} className="rounded-lg bg-[#FBF6EE] px-2 py-2 disabled:opacity-50">Tiền mặt</button>
                    <button type="button" onClick={() => onSubmitOrder('PAYPAL')} disabled={isSubmittingOrder || isPaying} className="rounded-lg bg-blue-700 px-2 py-2 text-white disabled:opacity-50">PayPal</button>
                  </div>
                </details>
              )}

              {orderedItems.length > 0 && !isOutOfService && (
                <div className="grid grid-cols-2 gap-2">
                  {isPaymentRequested ? (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      disabled={isCancellingPayment}
                      onClick={onCancelPaymentRequest}
                      className="flex items-center justify-center gap-1.5 bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] py-2.5 rounded-xl font-bold hover:bg-[#FDE68A] transition-colors text-xs disabled:opacity-50"
                    >
                      <RotateCcw size={14} />
                      {isCancellingPayment ? 'Đang hủy...' : 'Hủy tính tiền'}
                    </motion.button>
                  ) : (
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      disabled={isPaying}
                      onClick={() => onPayment('CASH')}
                      className="flex items-center justify-center gap-1.5 bg-[#FCFAF7] text-[#1C140E] border border-[#E5DBCB] py-2.5 rounded-xl font-bold hover:bg-[#F3ECE1] transition-colors text-xs disabled:opacity-50"
                    >
                      <CreditCard size={15} className="text-[#8C6239]" /> Tiền mặt
                    </motion.button>
                  )}

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    disabled={isPaying}
                    onClick={() => onPayment('PAYPAL')}
                    className="flex items-center justify-center gap-1.5 bg-[#F5F7FA] text-[#003087] border border-blue-200/80 py-2.5 rounded-xl font-bold hover:bg-[#EBF0F5] transition-colors text-xs disabled:opacity-50"
                  >
                    <QrCode size={15} /> {isPaying ? 'Đang tạo QR...' : 'PayPal QR'}
                  </motion.button>
                </div>
              )}

              {isPaymentRequested && (
                <div className="bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] text-[11px] font-bold p-2.5 rounded-xl text-center">
                  {currentOrder?.paypalPending
                    ? 'Đang chờ xác nhận PayPal. Bạn có thể mở lại QR hoặc hủy giao dịch.'
                    : currentOrder?.cashRequested
                    ? 'Đang chờ thu ngân xác nhận tiền mặt. Bạn có thể hủy yêu cầu hoặc chọn PayPal QR.'
                    : 'Đang chờ xác nhận thanh toán.'}
                </div>
              )}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
