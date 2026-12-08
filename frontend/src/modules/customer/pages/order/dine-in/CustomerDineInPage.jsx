import CustomerNotice from '../../../components/CustomerNotice';
import TablePlan from '../../../../../components/TablePlan';
import dineInPhoto from '../../../../../assets/about/dine-in.webp';
import { useOrderBellSound } from '../hooks/useOrderBellSound';
import CatalogCover from '../../../components/CatalogCover';
import OrderMenu from '../shared/OrderMenu';
import CartFlightLayer from '../shared/CartFlightLayer';
import { useDineInOrder } from './useDineInOrder';
import { AnimatePresence } from 'framer-motion';
import { AlertCircle, Layers, LogOut, Receipt, Clock, PhoneForwarded, UserCheck, ShieldCheck, Crown, LogIn, Sparkles, UserPlus, RotateCcw } from 'lucide-react';
import { PaymentErrorBanner } from '../payment/PaymentErrorBanner';
import OrderDock from '../shared/OrderDock';
import OrderStoreGate from '../shared/OrderStoreGate';
import { TableMiniCartPopover } from './TableMiniCartPopover';
import { TakeawayComboModal } from '../takeaway/TakeawayComboModal';
import { TakeawayProductModal } from '../takeaway/TakeawayProductModal';
import { AddToppingToOrderedItemModal, CallStaffModal } from './DineInOrderDialogs';
import { PayPalQrModal } from '../payment/PayPalQrModal';
import { PaidReceiptModal } from '../payment/PaidReceiptModal';
import { isPaidStatus } from '../../../../../api/paymentStatus';
import React from 'react';
import { Link } from 'react-router-dom';

export const CustomerDineInPage = (props) => (
  <OrderStoreGate title="Gọi món tại bàn">
    <DineInOrderContent {...props} />
  </OrderStoreGate>
);

function DineInOrderContent(props) {
  const order = useDineInOrder(props);
  const {
    navigate,
    isMissingTable,
    resolvedTableId,
    userProfile,
    staffAccount,
    loadingProfile,
    handleGoAuth,
    handleReleaseSavedQrTable,
    isCartOpen,
    setIsCartOpen,
    tableInfo,
    currentOrder,
    localCart,
    isReceiptModalOpen,
    setIsReceiptModalOpen,
    selectedReceiptOrderId,
    feedbackReceiptOrderId,
    setSelectedReceiptOrderId,
    isPrintingReceipt,
    selectedComboModal,
    setSelectedComboModal,
    selectedProductModal,
    setSelectedProductModal,
    addToppingTargetItem,
    setAddToppingTargetItem,
    isAddingItemToppings,
    searchTerm,
    setSearchTerm,
    flyingItems,
    isSubmittingOrder,
    cancellingItemId,
    isCallStaffOpen,
    setIsCallStaffOpen,
    isCallingStaff,
    callCooldown,
    wsConnected,
    bellRinging,
    toast,
    payment,
    handleRequestPrintReceipt,
    handleAddToCart,
    handleFlyComplete,
    handleUpdateLocalQty,
    handleRemoveFromLocalCart,
    handleSubmitOrder,
    handleConfirmAddToppingsToOrderedItem,
    handleCancelApiItem,
    loadVoucherOptions,
    handleApplyVoucher,
    handleConfirmCallStaff,
    activeCurrentBill,
    canModifyCurrentItems,
    sessionBills: allSessionBills,
    handleOpenPaidBillsModal,
    isOutOfService,
    tableLabel,
    areaLabel
  } = order;
  useOrderBellSound(bellRinging);
  const cancellations = allSessionBills.flatMap((bill) => (bill.cancelledItems ?? []).map((item) => ({
    ...item, key: `${bill.source}-${bill.orderId}-${item.itemId}`,
  })));
  const sessionBills = allSessionBills.filter((bill) => isPaidStatus(bill.paymentStatus) || bill.items?.length > 0);
  const paidInvoiceCount = sessionBills.filter((bill) => isPaidStatus(bill.paymentStatus)).length;
  const sessionOrdersLabel = paidInvoiceCount === sessionBills.length ? `Hóa đơn (${paidInvoiceCount})` : 'Đơn tại bàn';

  return (
    <div className="coffee-customer-page coffee-order-page relative" data-order-dock="table">
      <CartFlightLayer items={flyingItems} onComplete={handleFlyComplete} />

      {toast && <CustomerNotice {...toast} noticeKey={toast} floating />}

      <div className="coffee-customer-frame space-y-6">
        <CatalogCover title="Gọi món tại bàn" image={dineInPhoto}
          search={searchTerm} onSearch={setSearchTerm} />
        {cancellations.length > 0 && <div className="coffee-customer-surface px-4 py-3" aria-live="polite">
          <p className="font-semibold">Quán đã hủy món</p>
          <ul className="mt-1 space-y-1 text-sm text-[#8b4732]">
            {cancellations.map(({ key, productName, reason }) => <li key={key}>{productName} · {reason}</li>)}
          </ul>
        </div>}

        {/* Banner báo lỗi PayPal dùng chung */}
        <PaymentErrorBanner
          banner={payment.paymentErrorBanner}
          onOpenCart={() => {
            payment.setPaymentErrorBanner(null);
            setIsCartOpen(true);
          }}
          onClose={() => payment.setPaymentErrorBanner(null)}
        />

        <div className="coffee-order-context space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
              <div className="bg-[#FCFAF7] border border-[#E5DBCB] rounded-2xl p-3.5 flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#3D291D] text-[#C6A15B] flex items-center justify-center shrink-0">
                  <Layers size={19} />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#7A6250] block">
                    Khu vực
                  </span>
                  <p className="text-sm font-extrabold text-[#1C140E] truncate">{areaLabel}</p>
                </div>
              </div>

              <div className="bg-[#FCFAF7] border border-[#E5DBCB] rounded-2xl p-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-[#3D291D] text-[#C6A15B] flex items-center justify-center shrink-0">
                    <TablePlan className="table-plan--compact" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#7A6250] block">
                      Bàn của bạn
                    </span>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-extrabold text-[#8C6239] truncate">
                        {tableLabel}
                      </p>
                      {!isMissingTable && tableInfo?.capacity && (
                        <span className="text-[10px] font-bold bg-[#EADFCF]/70 text-[#3D291D] px-2 py-0.5 rounded-full shrink-0">
                          {tableInfo.capacity} chỗ
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {!isMissingTable && (
                  <button
                    type="button"
                    onClick={handleReleaseSavedQrTable}
                    title="Thoát bàn này / Chuyển sang Mang về"
                    className="p-2 rounded-xl text-[#7A6250] hover:text-rose-600 hover:bg-rose-50 transition shrink-0"
                  >
                    <LogOut size={15} />
                  </button>
                )}
              </div>
            </div>

            <div className="coffee-order-context-actions flex flex-wrap items-center justify-end gap-2 shrink-0">
              {props.switchTablePath && (
                <Link to={props.switchTablePath}
                  className="rounded-full border border-[#E5DBCB] bg-[#FCFAF7] px-3.5 py-2 text-xs font-bold text-[#70513a] hover:bg-[#F0E4D1]">
                  Đổi bàn
                </Link>
              )}
              {!isMissingTable && (
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-2 rounded-full border ${
                    wsConnected
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-[#FCFAF7] border-[#E5DBCB] text-[#7A6250]'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      wsConnected ? 'bg-emerald-500 animate-pulse' : 'bg-stone-400'
                    }`}
                  />
                  {wsConnected ? 'Kết nối quầy' : 'Đang đồng bộ'}
                </span>
              )}

              {sessionBills.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleOpenPaidBillsModal()}
                  className="flex items-center gap-1.5 bg-[#DCFCE7] hover:bg-[#BBF7D0] text-[#15803D] border border-[#BBF7D0] px-3.5 py-2 rounded-full font-extrabold text-xs transition-all shadow-sm"
                >
                  <Receipt size={15} />
                  <span>
                    {sessionOrdersLabel}
                  </span>
                  {activeCurrentBill && (
                    <span
                      title="Có đơn đang phục vụ"
                      className="w-2 h-2 rounded-full bg-[#D97706] animate-pulse"
                    />
                  )}
                </button>
              )}

              {!isMissingTable && (
                <button
                  type="button"
                  disabled={callCooldown > 0}
                  onClick={() => setIsCallStaffOpen(true)}
                  className="flex items-center gap-2 bg-[#3D291D] hover:bg-[#2A1B12] text-[#C6A15B] px-4 py-2 rounded-full font-bold text-xs transition-all shadow-sm disabled:opacity-60"
                >
                  {callCooldown > 0 ? (
                    <>
                      <Clock size={14} />
                      <span>Đợi {callCooldown}s</span>
                    </>
                  ) : (
                    <>
                      <PhoneForwarded size={14} />
                      <span>Gọi phục vụ</span>
                    </>
                  )}
                </button>
              )}

            </div>
          </div>

          <div className="pt-3.5 border-t border-[#EADFCF]">
            {userProfile ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#FBF6EE] border border-[#E5DBCB] rounded-2xl px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-[#1C140E]">
                    <UserCheck size={15} className="text-emerald-600" />
                    {userProfile.fullName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#7A6250]">
                    <ShieldCheck size={13} className="text-[#8C6239]" />
                    Thông tin liên hệ được bảo mật
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#3D291D] text-[#C6A15B] text-[10px] font-extrabold uppercase tracking-wider">
                    <Crown size={12} /> Hạng {userProfile.rankName}
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-700 hidden md:inline">
                    • Tự động áp Voucher & lưu hóa đơn
                  </span>
                </div>
              </div>
            ) : staffAccount ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#2B1D16] text-[#FAF6EE] border border-[#C6A15B]/40 rounded-2xl px-4 py-2.5">
                <div className="flex items-start sm:items-center gap-2.5 text-xs text-[#E3CC9A]/90">
                  <ShieldCheck size={16} className="text-[#C6A15B] shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    <strong className="text-[#C6A15B]">
                      Chế độ hỗ trợ ({staffAccount.fullName}):
                    </strong>{' '}
                    Đơn này sẽ tạo dưới dạng <strong className="text-white">Khách vãng lai</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleGoAuth('login')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#C6A15B] text-[#1C140E] text-[11px] font-extrabold shrink-0 hover:bg-[#E3CC9A] transition"
                >
                  <LogIn size={13} /> Đổi sang tài khoản Khách
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1C140E] text-[#FAF6EE] rounded-2xl px-4 py-3">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[#C6A15B]/15 text-[#C6A15B] shrink-0">
                    <Sparkles size={17} />
                  </div>
                  <p className="text-xs text-[#E3CC9A]/90 leading-relaxed">
                    <strong className="text-white">
                      {loadingProfile ? 'Đang kiểm tra tài khoản...' : 'Bạn đang dùng chế độ Khách:'}
                    </strong>{' '}
                    Đăng nhập hoặc Đăng ký để áp dụng{' '}
                    <span className="text-[#C6A15B] font-bold">Voucher ưu đãi</span> và{' '}
                    <span className="text-[#C6A15B] font-bold">lưu hóa đơn vào lịch sử</span>.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleGoAuth('login')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#C6A15B] hover:bg-[#E3CC9A] text-[#1C140E] text-xs font-extrabold transition"
                  >
                    <LogIn size={14} /> Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGoAuth('register')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#C6A15B]/60 hover:bg-white/10 text-[#E3CC9A] text-xs font-bold transition"
                  >
                    <UserPlus size={14} /> Đăng ký
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {tableInfo?.reservation?.message && (
          <div role="status" className="flex items-center gap-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            <Clock size={18} className="shrink-0" />
            <span>{tableInfo.reservation.message}{tableInfo.reservation.relocationRequired &&
              ['OCCUPIED', 'PAYMENT_REQUESTED'].includes(tableInfo.status) && (
              <> Vui lòng báo nhân viên để được hỗ trợ chuyển chỗ.</>
            )}</span>
          </div>
        )}

        {isOutOfService && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-2xl text-sm font-bold flex items-center gap-2">
            <AlertCircle size={18} /> {tableLabel} hiện đang tạm ngưng phục vụ.
          </div>
        )}

        {tableInfo?.status === 'PAYMENT_REQUESTED' && (
          <div className="bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] px-4 py-3 rounded-2xl text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <Clock size={18} className="shrink-0" />
              <span>
                {currentOrder
                  ? (currentOrder.paypalPending
                    ? 'Đang chờ xác nhận thanh toán PayPal. Bạn có thể mở lại QR hoặc hủy giao dịch.'
                    : currentOrder.cashRequested
                    ? 'Bàn đang yêu cầu tính tiền mặt. Bạn có thể xem đơn hoặc hủy yêu cầu.'
                    : 'Đang chờ xác nhận thanh toán.')
                  : 'Hóa đơn đã hoàn tất. Bạn vẫn có thể xem lại hóa đơn đã trả cho đến khi nhân viên dọn bàn.'}
              </span>
            </div>

            {currentOrder && (
              <button
                type="button"
                disabled={payment.isCancellingPayment}
                onClick={() => payment.handleCancelPaymentRequest(false, activeCurrentBill)}
                className="bg-[#3D291D] text-[#C6A15B] px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 hover:bg-[#2A1B12] transition-colors shrink-0 disabled:opacity-50"
              >
                <RotateCcw size={13} />
                {payment.isCancellingPayment ? 'Đang mở...' : 'Hủy để gọi thêm'}
              </button>
            )}
          </div>
        )}

        <OrderMenu search={searchTerm} onClearSearch={() => setSearchTerm('')} disabled={isOutOfService || tableInfo?.reservation?.isAvailable === false}
          onSelectCombo={setSelectedComboModal}
          onSelectProduct={(product, initialSizeIdx) => setSelectedProductModal({ product, initialSizeIdx })} />
      </div>

      <TableMiniCartPopover
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        tableLabel={tableLabel}
        areaLabel={areaLabel}
        userProfile={userProfile}
        staffAccount={staffAccount}
        onGoAuth={handleGoAuth}
        localCart={localCart}
        currentOrder={currentOrder}
        canModifyItems={canModifyCurrentItems}
        tableStatus={tableInfo?.status}
        loadVoucherOptions={loadVoucherOptions}
        onApplyVoucher={handleApplyVoucher}
        onUpdateLocalQty={handleUpdateLocalQty}
        onRemoveLocal={handleRemoveFromLocalCart}
        onCancelApi={handleCancelApiItem}
        cancellingItemId={cancellingItemId}
        onOpenAddToppingForOrderedItem={(item) => setAddToppingTargetItem(item)}
        onPayment={(method) => payment.handleRequestPayment(method, () => setIsCartOpen(false), currentOrder)}
        onCancelPaymentRequest={() => payment.handleCancelPaymentRequest(false, activeCurrentBill)}
        isCancellingPayment={payment.isCancellingPayment}
        isPaying={payment.isPaying}
        onSubmitOrder={handleSubmitOrder}
        orderBlocked={tableInfo?.reservation?.isAvailable === false}
        isSubmittingOrder={isSubmittingOrder}
        sessionOrdersLabel={sessionBills.length > 0 ? sessionOrdersLabel : null}
        onOpenSessionBills={() => {
          setIsCartOpen(false);
          handleOpenPaidBillsModal();
        }}
      />

      <OrderDock order={order} cartLabel="Mở giỏ hàng" notificationLabel="Thông báo đơn hàng"
        notificationTitle={'Thông báo tại ' + tableLabel} emptyMessage="Trạng thái pha chế và phục vụ sẽ hiện ở đây." />

      <AnimatePresence>
        {selectedComboModal && (
          <TakeawayComboModal
            combo={selectedComboModal}
            onClose={() => setSelectedComboModal(null)}
            onAddToCart={handleAddToCart}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedProductModal && (
          <TakeawayProductModal
            product={selectedProductModal.product}
            initialSizeIdx={selectedProductModal.initialSizeIdx}
            notePlaceholder="VD: Ít ngọt, nhiều đá..."
            onClose={() => setSelectedProductModal(null)}
            onAddToCart={handleAddToCart}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {addToppingTargetItem && (
          <AddToppingToOrderedItemModal
            orderItem={addToppingTargetItem}
            onClose={() => setAddToppingTargetItem(null)}
            onConfirmAddToppings={handleConfirmAddToppingsToOrderedItem}
            isSaving={isAddingItemToppings}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {!isMissingTable && isCallStaffOpen && (
          <CallStaffModal
            tableName={tableLabel}
            areaName={areaLabel}
            onClose={() => setIsCallStaffOpen(false)}
            onConfirm={handleConfirmCallStaff}
            isCalling={isCallingStaff}
          />
        )}
      </AnimatePresence>

      {/* Modal PayPal QR dùng chung */}
      <AnimatePresence>
        {payment.paypalModalData && (
          <PayPalQrModal
            paypalModalData={payment.paypalModalData}
            onClose={payment.handleClosePayPalModal}
            onCancelPayment={payment.handleCancelPayPal}
            isClosing={payment.isCancellingPayment}
            onRegenerateQr={payment.handleRegeneratePayPalQr}
            isRegenerating={payment.isPaying}
            onCheckStatus={payment.handleManualCheckPayPal}
            isChecking={payment.isCheckingPayPal}
          />
        )}
      </AnimatePresence>

      {/* Modal Hóa Đơn Điện Tử dùng chung */}
      <AnimatePresence>
        {!isMissingTable && isReceiptModalOpen && sessionBills.length > 0 && (
          <PaidReceiptModal
            bills={sessionBills}
            selectedBillId={selectedReceiptOrderId}
            selectedBillSource={selectedReceiptOrderId === feedbackReceiptOrderId ? 'ORDER_DETAIL' : undefined}
            onSelectBill={(billId) => setSelectedReceiptOrderId(billId)}
            tableName={tableLabel}
            areaName={areaLabel}
            tableStatus={tableInfo?.status}
            currentBill={activeCurrentBill}
            userProfile={userProfile}
            onGoAuth={handleGoAuth}
            onClose={() => setIsReceiptModalOpen(false)}
            onNavigateFeedback={(orderId, productId, mode) => {
              const query = new URLSearchParams({
                orderId: String(orderId),
                mode,
                returnTableId: String(resolvedTableId),
              });
              if (productId) query.set('productId', String(productId));
              setIsReceiptModalOpen(false);
              navigate(`/customer/feedback?${query}`);
            }}
            onRequestPrint={handleRequestPrintReceipt}
            isPrinting={isPrintingReceipt}
            onCancelApiItem={handleCancelApiItem}
            cancellingItemId={cancellingItemId}
            onOpenAddToppingForOrderedItem={(item) => setAddToppingTargetItem(item)}
            onPayment={(method, bill) => payment.handleRequestPayment(method, undefined, bill)}
            onCancelPaymentRequest={(bill) => payment.handleCancelPaymentRequest(false, bill)}
            isCancellingPayment={payment.isCancellingPayment}
            isPaying={payment.isPaying}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
