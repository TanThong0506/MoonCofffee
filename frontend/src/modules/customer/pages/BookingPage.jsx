import { ChevronLeft } from 'lucide-react';
import { PayPalQrModal } from './order/payment/PayPalQrModal';
import { OrderDialog } from './order/shared/OrderDialog';
import CartFlightLayer from './order/shared/CartFlightLayer';
import { useBooking } from './booking/useBooking';
import BookingHeader from './booking/BookingHeader';
import BookingPaymentBanner from './booking/BookingPaymentBanner';
import BookingStatusBanner from './booking/BookingStatusBanner';
import BookingPendingPayment from './booking/BookingPendingPayment';
import BookingCreateForm from './booking/BookingCreateForm';
import BookingHistory from './booking/BookingHistory';
import BookingProductModal from './booking/BookingProductModal';
import BookingEditModal from './booking/BookingEditModal';
import BookingCancelModal from './booking/BookingCancelModal';
import BookingInvoiceModal from './booking/BookingInvoiceModal';
import BookingClockModal from './booking/BookingClockModal';
import '../components/catalogBook.css';

export default function BookingPage() {
  const model = useBooking();
  const { cancelPendingBooking, handleClosePayPalModal, handleManualCheckPayPal, isCancellingPayment, isCheckingPayPal, paypalModalData, pendingCancelBusy } = model;
  return (
    <div className="coffee-customer-frame coffee-customer-page" data-order-dock="booking">
        {/* HEADER BRAND */}
        <BookingHeader model={model} />

        {/* BANNER LỖI THANH TOÁN DÙNG CHUNG TỪ OrderPaymentModule_3 */}
        <BookingPaymentBanner model={model} />

        {/* BANNER THÔNG BÁO TRẠNG THÁI ĐẶT BÀN / THANH TOÁN */}
        <BookingStatusBanner model={model} />

        {/* PENDING_PAYPAL */}
        <BookingPendingPayment model={model} />

        {/* ==================== TAB 1: TẠO ĐẶT BÀN ==================== */}
        <BookingCreateForm model={model} />

        {/* ==================== TAB 2: LỊCH SỬ ĐẶT BÀN ==================== */}
        <BookingHistory model={model} />

        {/* ==================== MODAL QR PAYPAL DÙNG CHUNG TỪ OrderPaymentModule_3 ==================== */}
        <PayPalQrModal
          paypalModalData={paypalModalData}
          onClose={handleClosePayPalModal}
          onCancelPayment={cancelPendingBooking}
          isClosing={isCancellingPayment || pendingCancelBusy}
          onCheckStatus={handleManualCheckPayPal}
          isChecking={isCheckingPayPal}
        />

        {/* ==================== MODAL CHỌN SIZE + TOPPING + NOTE ==================== */}
        <BookingProductModal model={model} />
        <CartFlightLayer items={model.flyingItems} onComplete={model.finishCartFlight} />

        {/* ==================== MODAL CẬP NHẬT ĐẶT BÀN ==================== */}
        <BookingEditModal model={model} />

        {/* ==================== MODAL YÊU CẦU HỦY BÀN ==================== */}
        <BookingCancelModal model={model} />

        {/* ==================== MODAL XEM HÓA ĐƠN ==================== */}
        <BookingInvoiceModal model={model} />

        {/* MODAL ĐỒNG HỒ CHỌN GIỜ */}
        <BookingClockModal model={model} />

        {model.showPayPalTerms && (
          <OrderDialog title="Xác nhận thanh toán PayPal" onClose={() => model.setShowPayPalTerms(false)}>
            <p className="mb-4 text-sm leading-6">Sau khi PayPal thu tiền, giờ hẹn, bàn và món đặt trước sẽ được khóa. Bạn vẫn có thể gửi yêu cầu hủy trong lịch sử đặt bàn.</p>
            <div className="flex flex-wrap justify-end gap-3">
              <button aria-label="Quay lại đặt bàn" type="button" onClick={() => model.setShowPayPalTerms(false)} className="coffee-customer-pill"><ChevronLeft size={20} aria-hidden="true" /></button>
              <button type="button" onClick={() => model.handleSubmitBooking(null, true)} className="coffee-customer-pill coffee-customer-primary">Xác nhận và mở PayPal</button>
            </div>
          </OrderDialog>
        )}

    </div>
  );
}
