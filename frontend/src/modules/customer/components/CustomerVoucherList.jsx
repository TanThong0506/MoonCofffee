import { useState } from 'react';
import { Ticket } from 'lucide-react';
import { customerBookingApi } from '../../../api/public/publicBookingApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { formatVND } from '../../../utils/money';
import { voucherUnavailableLabel } from '../../../utils/voucherAvailability';
import { OrderDialog } from '../pages/order/shared/OrderDialog';

export default function CustomerVoucherList() {
  const [open, setOpen] = useState(false);
  const [vouchers, setVouchers] = useState(null);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    setVouchers(null);
    try {
      const response = await customerBookingApi.getMyVouchers();
      const list = response?.data ?? response;
      if (!Array.isArray(list)) throw new Error('Danh sách voucher chưa khả dụng.');
      setVouchers(list);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Chưa tải được voucher. Vui lòng thử lại.'));
    }
  };

  return (
    <>
      <button type="button" onClick={() => { setOpen(true); void load(); }}
        className="coffee-customer-pill inline-flex min-h-10 items-center gap-2 px-3 text-sm font-semibold">
        <Ticket size={16} aria-hidden="true" /> Voucher của tôi
      </button>
      {open && <OrderDialog title="Voucher của tôi" onClose={() => setOpen(false)}>
        {error ? <div role="alert" className="text-sm text-rose-700">
          {error} <button type="button" onClick={load} className="underline">Thử lại</button>
        </div> : vouchers == null ? <p role="status">Đang tải voucher…</p> : vouchers.length === 0 ? (
          <p className="text-sm">Hiện chưa có voucher dành cho tài khoản của bạn.</p>
        ) : <ul className="space-y-2">{vouchers.map((voucher) => {
          const status = voucherUnavailableLabel(voucher);
          return <li key={voucher.id} className="rounded-xl border border-[#eadfcf] px-3 py-2.5 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <strong>{voucher.code}</strong>
              <span className={status ? 'font-semibold text-rose-700' : 'text-emerald-700'}>{status || 'Còn hiệu lực'}</span>
            </div>
            <p>Giảm {voucher.discountType === 'PERCENTAGE' ? `${voucher.discountValue}%` : formatVND(voucher.discountValue)}
              {voucher.voucherScope === 'SPECIFIC_PRODUCT' && ' · Món được chọn'}
              {Number(voucher.minOrderAmount) > 0 && ' · Từ ' + formatVND(voucher.minOrderAmount)}</p>
            {voucher.description && <p className="mt-1 text-[#705744]">{voucher.description}</p>}
          </li>;
        })}</ul>}
      </OrderDialog>}
    </>
  );
}
