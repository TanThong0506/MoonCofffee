import { vnd as sharedVnd } from '../utils/money';
import { useState } from 'react';
import { getApiErrorMessage } from '../api/apiErrors';
import { staffActivityApi } from '../api/staff/staffActivityApi';
import { useActionDialog } from './ActionDialog';
import { voucherUnavailableLabel } from '../utils/voucherAvailability';

const money = sharedVnd;

export default function VoucherPickerButton({ loadOptions, onPick, value, disabled, className, orderLabel }) {
  const ask = useActionDialog();
  const [busy, setBusy] = useState(false);

  const open = async () => {
    if (busy || disabled) return;
    setBusy(true);
    try {
      const response = await loadOptions();
      const list = response?.data ?? response;
      if (!Array.isArray(list)) throw new Error('Dữ liệu voucher không hợp lệ.');
      if (!list.length) {
        await ask({ title: 'Voucher', message: 'Chưa có voucher phù hợp cho khách và đơn này.', notice: true, confirmLabel: 'Đóng' });
        return;
      }
      const code = await ask({
        title: orderLabel ? `Chọn voucher · ${orderLabel}` : 'Chọn voucher',
        field: 'Voucher đủ điều kiện',
        initialValue: list.some((voucher) => voucher.code === value && !voucherUnavailableLabel(voucher)) ? value : '',
        options: list.map((voucher) => {
          const discount = voucher.discountType === 'PERCENTAGE'
            ? `${voucher.discountValue}%` : money.format(voucher.discountValue);
          const minimum = voucher.minOrderAmount ? ` · từ ${money.format(voucher.minOrderAmount)}` : '';
          const unavailable = voucherUnavailableLabel(voucher);
          const scope = voucher.voucherScope === 'SPECIFIC_PRODUCT' ? ' · Món được chọn' : '';
          return { value: voucher.code, label: `${voucher.code} · giảm ${discount}${scope}${minimum}${unavailable ? ' · ' + unavailable : ''}`, disabled: Boolean(unavailable) };
        }),
        confirmLabel: 'Chọn',
      });
      if (code) await onPick(code);
    } catch (error) {
      const message = Number(error?.response?.status) >= 500
        ? 'Hệ thống voucher đang gặp sự cố. Vui lòng thử lại.'
        : getApiErrorMessage(error, 'Không thể tải hoặc áp voucher.');
      await ask({ type: 'error', title: 'Voucher', message,
        notice: true, confirmLabel: 'Đóng' });
    } finally {
      setBusy(false);
    }
  };

  return <button type="button" onClick={open} disabled={disabled || busy} className={className}>
    {busy ? 'Đang xử lý…' : value || 'Chọn voucher'}{orderLabel && ` · ${orderLabel}`}
  </button>;
}

export function StaffVoucherPicker({ order, customerId, onClear, showOrderLabel, ...props }) {
  const orderId = order?.orderId ?? order?.id;
  const loadOptions = order
    ? () => staffActivityApi.getVoucherOptionsForOrder(orderId, order.source)
    : () => staffActivityApi.getVoucherOptionsForCustomer(customerId);

  return (
    <>
      <VoucherPickerButton {...props} loadOptions={loadOptions}
        orderLabel={showOrderLabel && orderId ? `Hóa đơn #${orderId}` : undefined}
        disabled={props.disabled || (order && (!orderId || !order.source))} />
      {props.value && onClear && <button type="button" onClick={onClear} className="px-2 text-xs underline">Bỏ chọn</button>}
    </>
  );
}
