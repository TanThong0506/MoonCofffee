export const PRODUCT_VOUCHER_SCOPE = 'SPECIFIC_PRODUCT';

const storeDateTime = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Ho_Chi_Minh',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function voucherNow() {
  return storeDateTime.format(new Date()).replace(' ', 'T');
}

const asInput = (value) => String(value ?? '').slice(0, 16);

export function voucherDateChanged(form, original, field) {
  return !original || form[field] !== asInput(original[field]);
}

export function validateVoucherForm(form, original) {
  const errors = {};
  const today = voucherNow().slice(0, 10);
  const startChanged = voucherDateChanged(form, original, 'startDate');
  const endChanged = voucherDateChanged(form, original, 'endDate');
  const reactivating = Boolean(original && form.isActive && !original.isActive);
  if (startChanged && form.startDate && form.startDate.slice(0, 10) < today) {
    errors.startDate = 'Ngày bắt đầu phải từ hôm nay trở đi.';
  } else if (original?.startDate && !form.startDate) {
    errors.startDate = 'Vui lòng nhập ngày bắt đầu mới.';
  }
  if ((startChanged || endChanged || reactivating) && form.startDate && form.endDate && form.endDate < form.startDate) {
    errors.endDate = 'Ngày và giờ kết thúc không được trước ngày và giờ bắt đầu.';
  } else if ((endChanged || reactivating) && form.endDate && form.endDate.slice(0, 10) < today) {
    errors.endDate = 'Ngày kết thúc phải từ hôm nay trở đi.';
  } else if (original?.endDate && !form.endDate) {
    errors.endDate = 'Vui lòng nhập ngày kết thúc mới.';
  }
  if (form.voucherScope === PRODUCT_VOUCHER_SCOPE && !form.productIds?.length) {
    errors.productIds = 'Chọn ít nhất một sản phẩm áp dụng voucher.';
  }
  if (form.targetAll === false && !form.targetRanks?.length) {
    errors.targetRanks = 'Chọn ít nhất một hạng thành viên hoặc chọn Tất cả khách.';
  }
  if (form.targetAll === null && form.voucherScope === 'FIRST_REGISTER') {
    errors.targetRanks = 'Chọn các hạng thành viên áp dụng cho đơn đầu tiên.';
  }
  return errors;
}
