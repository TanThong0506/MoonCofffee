import CustomerNotice from '../../../components/CustomerNotice';

export function PaymentErrorBanner({ banner, onClose, onOpenCart }) {
  if (!banner) return null;

  return (
    <CustomerNotice type="error" title={banner.title} message={banner.message} noticeKey={banner} transient onClose={onClose}>
      {onOpenCart && <button type="button" onClick={onOpenCart} className="mt-2 font-bold underline">Xem giỏ hàng</button>}
    </CustomerNotice>
  );
}
