const calendar = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
const isoDate = (date) => date.toISOString().slice(0, 10);

export function moveDate(value, days) {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return isoDate(date);
}

export function startOfStoreWeek(now = new Date()) {
  const parts = Object.fromEntries(calendar.formatToParts(now).map(({ type, value }) => [type, value]));
  const today = parts.year + '-' + parts.month + '-' + parts.day;
  const weekday = new Date(today + 'T00:00:00Z').getUTCDay();
  return moveDate(today, -((weekday + 6) % 7));
}

export function weeklyReportPath(start) {
  return '/admin/dashboard/manager-sales?' + reportRange(start);
}

export function weeklyInvoicesPath(start) {
  return '/admin/dashboard/invoices-by-date?' + reportRange(start);
}

function reportRange(start) {
  return 'startDate=' + start + '&endDate=' + moveDate(start, 6);
}

export function invoiceTime(invoice) {
  return invoice.paidAt || invoice.paymentTime || invoice.startTime;
}

export function invoicesOnDate(invoices, date) {
  return date ? invoices.filter((invoice) => invoiceTime(invoice)?.slice(0, 10) === date) : invoices;
}

export function fillWeek(start, rows) {
  const byDate = new Map(rows.map((row) => [row.date, row]));
  return Array.from({ length: 7 }, (_, index) => {
    const date = moveDate(start, index);
    const row = byDate.get(date);
    return {
      date,
      totalRevenue: Number(row?.totalRevenue) || 0,
      drinksSold: row?.drinksSold ?? [],
      toppingsSold: row?.toppingsSold ?? [],
    };
  });
}

export function tallySales(items, topping = false) {
  const sales = new Map();
  for (const item of items) {
    const name = topping ? item.toppingName : item.productName;
    const key = item.comboId != null ? 'combo-' + item.comboId
      : item.productId != null ? 'product-' + item.productId
      : item.toppingId != null ? 'topping-' + item.toppingId : 'name-' + name;
    const quantity = Number(item.totalQuantity);
    if (!name || !Number.isFinite(quantity) || quantity <= 0) continue;
    const current = sales.get(key);
    if (current) current.quantity += quantity;
    else sales.set(key, { key, name, quantity });
  }
  return [...sales.values()].sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, 'vi'));
}
