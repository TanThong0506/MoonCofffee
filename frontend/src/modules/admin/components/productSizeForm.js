let nextDraftKey = 0;

export function newProductSizeRowKey() {
  nextDraftKey += 1;
  return 'draft-size-' + nextDraftKey;
}

export function productSizeError(sizes) {
  if (!sizes.length) return 'Vui lòng thêm ít nhất một kích cỡ.';
  const names = new Set();
  for (const size of sizes) {
    const name = size.sizeName.trim().toLowerCase();
    const price = Number(size.price);
    if (!name || name.length > 50) return 'Mỗi kích cỡ cần tên từ 1 đến 50 ký tự.';
    if (names.has(name)) return 'Tên các kích cỡ không được trùng nhau.';
    if (!Number.isFinite(price) || price <= 0) return 'Giá của từng kích cỡ phải lớn hơn 0.';
    names.add(name);
  }
  return '';
}
