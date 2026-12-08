export function invoiceItemSubtotal(item) {
  if (item.subTotal != null) return Number(item.subTotal);
  const toppings = (item.toppings ?? []).reduce((sum, topping) =>
    sum + Number(topping.price ?? 0) * (topping.quantity ?? 1), 0);
  return (Number(item.price ?? 0) + toppings) * (item.quantity ?? 1);
}

export function invoiceAmounts(invoice) {
  const subtotal = Number(invoice.totalAmount ?? invoice.finalAmount ?? 0);
  const total = Number(invoice.finalAmount ?? subtotal);
  const comboSavings = Number(invoice.pricing?.comboSavings ?? 0);
  return {
    subtotal,
    total,
    comboSavings,
    voucherDiscount: Math.max(0, subtotal - total),
  };
}
