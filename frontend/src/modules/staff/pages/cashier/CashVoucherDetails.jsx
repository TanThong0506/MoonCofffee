import { useEffect, useState } from 'react';
import { staffCashVoucherApi } from '../../../../api/staff/staffCashVoucherApi';
import { getApiErrorMessage } from '../../../../api/apiErrors';
import CashVoucherReceipt from '../../../../components/CashVoucherReceipt';

export default function CashVoucherDetails({ voucherId, onClose }) {
  const [voucher, setVoucher] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const request = new AbortController();
    staffCashVoucherApi.getCashVoucher(voucherId, { signal: request.signal }).then((detail) => {
      if (!request.signal.aborted) setVoucher(detail);
    }).catch((err) => {
      if (!request.signal.aborted) setError(getApiErrorMessage(err, 'Không tải được chi tiết phiếu.'));
    });
    return () => request.abort();
  }, [voucherId]);

  if (error) return <p role="alert" className="text-xs text-rose-700">{error}</p>;
  if (!voucher) return <p role="status" className="text-xs text-slate-500">Đang tải chi tiết phiếu…</p>;

  return <CashVoucherReceipt voucher={voucher} onClose={onClose} />;
}
