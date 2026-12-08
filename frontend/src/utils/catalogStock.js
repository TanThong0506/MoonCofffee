export const outOfStockLabel = 'Hết nguyên liệu';
export const comboUnavailableLabel = 'Không khả dụng';

export function availableQuantity(item) {
  return Number.isSafeInteger(item?.availableQuantity) && item.availableQuantity >= 0
    ? item.availableQuantity : undefined;
}

export function cartStockError(cart, products = [], combos = []) {
  const demand = new Map();
  const byProduct = new Map(products.map((item) => [String(item.productId ?? item.id), item]));
  const byCombo = new Map(combos.map((item) => [String(item.comboId ?? item.id), item]));
  const add = (key, item, quantity, current) => {
    const previous = demand.get(key);
    demand.set(key, {
      quantity: (previous?.quantity ?? 0) + quantity,
      limit: current?.isAvailable === false ? 0 : availableQuantity(current) ?? availableQuantity(item) ?? previous?.limit,
      name: item.productName || item.name || previous?.name || 'Món đã chọn',
    });
  };
  for (const item of cart) {
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) return 'Số lượng món phải là số nguyên dương.';
    const comboId = item.comboId ?? (item.isCombo ? item.id : null);
    if (comboId != null) {
      const combo = byCombo.get(String(comboId));
      add('combo-' + comboId, item, item.quantity, combo);
      for (const component of combo?.comboItems ?? combo?.items ?? item.comboItems ?? []) {
        add('product-' + component.productId, component, item.quantity * (component.quantity ?? 1),
          byProduct.get(String(component.productId)));
      }
    } else {
      const productId = item.productId ?? item.id;
      add('product-' + productId, item, item.quantity, byProduct.get(String(productId)));
    }
  }
  for (const { quantity, limit, name } of demand.values()) {
    if (limit != null && quantity > limit) {
      return limit === 0 ? `${name} đã hết nguyên liệu.` : `${name} chỉ còn ${limit} phần có thể đặt.`;
    }
  }
  return '';
}
