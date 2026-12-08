// Chuan hoa payload theo PlaceOrderRequest / CartItemRequest. Gia do backend tinh.
export const normalizeToppingsPayload = (toppings) => {
  if (!Array.isArray(toppings)) return [];
  return toppings
    .filter((t) => t && t.toppingId !== null && t.toppingId !== undefined)
    .map((t) => ({
      toppingId: Number(t.toppingId),
      quantity: Number(t.quantity) > 0 ? Number(t.quantity) : 1,
    }));
};

export const normalizeOrderItemsPayload = (items = []) =>
  (Array.isArray(items) ? items : []).map((item) => {
    const isComboItem =
      Boolean(item?.isCombo) ||
      (item?.comboId !== null && item?.comboId !== undefined);

    return {
      productId:
        !isComboItem &&
        item?.productId !== null &&
        item?.productId !== undefined
          ? Number(item.productId)
          : null,
      comboId:
        isComboItem && item?.comboId !== null && item?.comboId !== undefined
          ? Number(item.comboId)
          : null,
      quantity: Number(item?.quantity) > 0 ? Number(item.quantity) : 1,
      sizeName: isComboItem ? 'Combo' : item?.sizeName || 'Tiêu chuẩn',
      note: item?.note || '',
      toppings: isComboItem ? [] : normalizeToppingsPayload(item?.toppings),
    };
  });

