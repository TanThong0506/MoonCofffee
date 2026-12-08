import { PRODUCT_VOUCHER_SCOPE } from './voucherForm';

export function voucherUnavailableLabel(voucher) {
  if (voucher.expired) return 'Voucher đã hết hạn';
  if (voucher.remainingUses === 0) return 'Hết lượt sử dụng';
  return '';
}
export function voucherEligibleAmount(items, voucher) {
  const productIds = voucher?.voucherScope === PRODUCT_VOUCHER_SCOPE
    ? new Set(voucher.productIds ?? []) : null;
  return items.reduce((sum, item) => {
    if (item.allowVoucher === false || (productIds &&
        (item.isCombo || item.comboId != null || !productIds.has(Number(item.productId))))) return sum;
    return sum + Number(item.price) * Number(item.quantity);
  }, 0);
}

