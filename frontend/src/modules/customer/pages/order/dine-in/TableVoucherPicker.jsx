import CustomerNotice from '../../../components/CustomerNotice';
import { vnd as sharedVnd } from '../../../../../utils/money';
import { useState } from 'react';
import { getApiErrorMessage } from '../../../../../api/apiErrors';
import { OrderDialog } from '../shared/OrderDialog';
import { voucherUnavailableLabel } from '../../../../../utils/voucherAvailability';

const money = sharedVnd;

function requestError(error, fallback) {
  if (error?.response?.status >= 500) return fallback;
  return getApiErrorMessage(error, fallback);
}

export default function TableVoucherPicker({ loadOptions, onApply, appliedCode }) {
  const [options, setOptions] = useState(null);
  const [selectedCode, setSelectedCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const open = async () => {
    setLoading(true);
    setNotice('');
    setError('');
    try {
      const response = await loadOptions();
      const vouchers = response?.data ?? response;
      if (!Array.isArray(vouchers)) throw new Error('Chưa nhận được danh sách mã ưu đãi. Vui lòng thử lại.');
      if (vouchers.length === 0) {
        setNotice(response?.message || 'Hiện chưa có mã ưu đãi áp dụng được cho đơn của bạn.');
        return;
      }
      setSelectedCode(vouchers.some((voucher) => voucher.code === appliedCode && !voucher.expired) ? appliedCode : '');
      setOptions(vouchers);
    } catch (err) {
      setError(requestError(err, 'Chưa tải được mã ưu đãi. Vui lòng thử lại.'));
    } finally {
      setLoading(false);
    }
  };

  const close = () => {
    setOptions(null);
    setError('');
  };

  const apply = async (event) => {
    event.preventDefault();
    if (!selectedCode || applying) return;
    setApplying(true);
    setError('');
    try {
      await onApply(selectedCode);
      close();
    } catch (err) {
      setError(requestError(err, 'Chưa áp dụng được mã ưu đãi. Vui lòng thử lại.'));
    } finally {
      setApplying(false);
    }
  };

  return (
    <>
      <button type="button" onClick={open} disabled={loading || options !== null}
        className="rounded-xl bg-[#3D291D] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
        {loading ? 'Đang tải mã ưu đãi…' : appliedCode ? 'Đổi mã ưu đãi' : 'Chọn mã ưu đãi'}
      </button>
      {notice && <CustomerNotice message={notice} floating onClose={() => setNotice('')} />}
      {error && !options && <CustomerNotice type="error" message={error} floating onClose={() => setError('')} />}

      {options && (
        <OrderDialog title="Chọn mã ưu đãi" onClose={close} busy={applying}>
          <form onSubmit={apply} className="space-y-4">
            <fieldset disabled={applying} className="space-y-2">
              <legend className="sr-only">Mã ưu đãi áp dụng được</legend>
              {options.map((voucher) => {
                const unavailable = voucher.code === appliedCode && !voucher.expired ? '' : voucherUnavailableLabel(voucher);
                return <label key={voucher.code} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#EADFCF] bg-white p-3 has-checked:border-[#8C6239] has-disabled:cursor-default">
                  <input type="radio" name="table-voucher" value={voucher.code} checked={selectedCode === voucher.code}
                    disabled={Boolean(unavailable)}
                    onChange={() => { setSelectedCode(voucher.code); setError(''); }} className="mt-1 accent-[#8C6239]" />
                  <span className="min-w-0 text-sm">
                    <strong>{voucher.code}</strong>
                    <span className="ml-2 text-[#5A4333]">
                      Giảm {voucher.discountType === 'PERCENTAGE' ? `${voucher.discountValue}%` : money.format(voucher.discountValue)}
                    </span>
                    {unavailable && (
                      <span className="mt-1 block text-xs font-semibold text-[#87532e]">{unavailable}</span>
                    )}
                    {Number(voucher.minOrderAmount) > 0 && (
                      <span className="mt-1 block text-xs text-[#5A4333]">Từ {money.format(voucher.minOrderAmount)} ở các món đủ điều kiện</span>
                    )}
                  </span>
                </label>;
              })}
            </fieldset>
            {error && <CustomerNotice type="error" message={error} onClose={() => setError('')} />}
            <button type="submit" disabled={!selectedCode || applying}
              className="w-full rounded-xl bg-[#3D291D] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50">
              {applying ? 'Đang áp dụng…' : 'Áp dụng mã'}
            </button>
          </form>
        </OrderDialog>
      )}
    </>
  );
}
