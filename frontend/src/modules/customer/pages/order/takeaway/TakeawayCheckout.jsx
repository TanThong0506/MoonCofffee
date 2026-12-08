import { AnimatePresence } from 'framer-motion';
import { getApiErrorMessage } from '../../../../../api/apiErrors';
import { useActionDialog } from '../../../../../components/ActionDialog';
import publicOrderApi from '../../../../../api/public/publicOrderApi';
import { useEffect, useState, useRef } from 'react';
import { PaymentErrorBanner } from '../payment/PaymentErrorBanner';
import { PayPalQrModal } from '../payment/PayPalQrModal';
import { useOrderPayment } from '../payment/useOrderPayment';
import { unwrapApiData } from '../shared/orderUtils';
import { TakeawayMiniCartPopover } from './TakeawayMiniCartPopover';
import { getTakeawayStage } from './takeawayOrders';

export function TakeawayCheckout({ currentOrder, showToast, syncOrder, updateTrackedOrder, hideTrackedOrder, setIsCartOpen, ...cart }) {
  const ask = useActionDialog();
  const orderId = currentOrder?.id;
  const [changingOrder, setChangingOrder] = useState(false);
  const changingRef = useRef(false);
  const payment = useOrderPayment({
    mode: 'TAKEAWAY',
    currentOrder,
    setCurrentOrder: updateTrackedOrder,
    showToast,
    onSyncAfterPayment: () => syncOrder(orderId),
    onPayPalSuccessTakeaway: updateTrackedOrder,
    onPayPalFailedTakeaway: () => syncOrder(orderId),
  });
  const paymentBusy = changingOrder || payment.isPaying || payment.isCancellingPayment;
  const { clearPendingPayment, setPaypalModalData, setPaymentErrorBanner } = payment;
  const stage = getTakeawayStage(currentOrder);
  const isPaid = currentOrder?.paymentStatus === 'PAID';

  useEffect(() => {
    if (isPaid || stage === 'CANCELLED') {
      clearPendingPayment();
      setPaypalModalData(null);
      setPaymentErrorBanner(null);
    }
  }, [isPaid, stage, clearPendingPayment, setPaypalModalData, setPaymentErrorBanner]);

  const changeOrder = async (action, fallback) => {
    if (!orderId || changingRef.current || paymentBusy) return false;
    changingRef.current = true;
    setChangingOrder(true);
    try {
      await action();
      return true;
    } catch (error) {
      showToast('error', getApiErrorMessage(error, fallback));
      return false;
    } finally {
      changingRef.current = false;
      setChangingOrder(false);
    }
  };

  const editItem = (itemId, change) => changeOrder(async () => {
    const response = change
      ? await publicOrderApi.updateTakeawayItem(orderId, itemId, change)
      : await publicOrderApi.removeTakeawayItem(orderId, itemId);
    const updated = unwrapApiData(response);
    if (Number(updated?.id) !== Number(orderId)) throw new Error('Chưa xác nhận được thay đổi trên đơn.');
    updateTrackedOrder(updated);
    showToast('info', `Đã cập nhật đơn #${orderId}.`);
  }, 'Chưa sửa được đơn mang về.');

  const requestCash = () => changeOrder(async () => {
    const updated = unwrapApiData(await publicOrderApi.requestTakeawayCash(orderId));
    if (Number(updated?.id) !== Number(orderId)) throw new Error('Chưa xác nhận được yêu cầu thu tiền mặt.');
    updateTrackedOrder(updated);
    showToast('info', `Vui lòng thanh toán tiền mặt cho đơn #${orderId} tại quầy thu ngân.`);
  }, 'Chưa gửi được yêu cầu thu tiền mặt.');

  const clearOrder = () => changeOrder(async () => {
    if (!['SERVED', 'CANCELLED'].includes(stage)) {
      if (!(await ask({
        title: 'Hủy đơn mang về',
        message: `Xác nhận hủy đơn #${orderId} chưa thanh toán?`,
        confirmLabel: 'Hủy đơn', danger: true,
      }))) return;
      const response = await publicOrderApi.cancelPayPalDraft(orderId);
      if (response?.success === false) throw new Error(response.message);
      const fresh = unwrapApiData(await publicOrderApi.getOrderById(orderId));
      if (fresh?.paymentStatus === 'PAID') {
        updateTrackedOrder(fresh);
        throw new Error('Đơn đã thanh toán, không thể hủy.');
      }
      if (Number(fresh?.id) !== Number(orderId) || getTakeawayStage(fresh) !== 'CANCELLED') {
        throw new Error('Chưa xác nhận được việc hủy đơn. Vui lòng kiểm tra lại.');
      }
      showToast('info', `Đã hủy đơn #${orderId}.`);
    }
    payment.clearPendingPayment();
    hideTrackedOrder(orderId);
  }, 'Chưa xác nhận được việc hủy đơn.');

  return (
    <>
      {payment.paymentErrorBanner && (
        <div className="fixed top-24 left-4 right-4 z-[60] sm:left-auto sm:w-96">
          <PaymentErrorBanner
            banner={payment.paymentErrorBanner}
            onOpenCart={() => { payment.setPaymentErrorBanner(null); setIsCartOpen(true); }}
            onClose={() => payment.setPaymentErrorBanner(null)}
          />
        </div>
      )}
      <TakeawayMiniCartPopover
        {...cart}
        currentOrder={currentOrder}
        onClose={() => setIsCartOpen(false)}
        onPaymentCash={requestCash}
        onPaymentPayPal={() => payment.handleRequestPayment('PAYPAL', () => setIsCartOpen(false))}
        isPaying={payment.isPaying}
        paymentBusy={paymentBusy}
        onClearTakeawayOrder={clearOrder}
        onEditItem={editItem}
      />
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
    </>
  );
}
