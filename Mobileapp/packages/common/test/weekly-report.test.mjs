import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fillWeek, invoicesOnDate, moveDate, startOfStoreWeek, tallySales, weeklyInvoicesPath, weeklyReportPath } from '../../../apps/moon-manager/weeklyStats.mjs';
import { invoiceAmounts, invoiceItemSubtotal } from '../src/invoice.js';

test('weekly reports follow the store calendar at a Sunday to Monday rollover', () => {
  assert.equal(startOfStoreWeek(new Date('2026-11-29T16:59:00Z')), '2026-11-23');
  assert.equal(startOfStoreWeek(new Date('2026-11-29T17:00:00Z')), '2026-11-30');
  assert.equal(moveDate('2026-12-28', 6), '2027-01-03');
  assert.equal(weeklyReportPath('2026-12-28'), '/admin/dashboard/manager-sales?startDate=2026-12-28&endDate=2027-01-03');
  assert.equal(weeklyInvoicesPath('2026-12-28'), '/admin/dashboard/invoices-by-date?startDate=2026-12-28&endDate=2027-01-03');
});

test('opening a chart column matches the invoice payment day for both report endpoints', () => {
  const invoices = [
    { id: 1, paidAt: '2026-12-02T00:02:00' },
    { id: 2, paymentTime: '2026-12-02T23:59:00', startTime: '2026-12-01T23:50:00' },
    { id: 3, paymentTime: '2026-12-03T00:00:00', startTime: '2026-12-02T23:59:00' },
    { id: 4, startTime: '2026-12-02T10:00:00' },
  ];
  assert.deepEqual(invoicesOnDate(invoices, '2026-12-02').map(({ id }) => id), [1, 2, 4]);
  assert.equal(invoicesOnDate(invoices, null), invoices);
});

test('a paid invoice uses server totals and never deducts combo savings twice', () => {
  assert.deepEqual(invoiceAmounts({ totalAmount: 80000, finalAmount: 70000, pricing: { comboSavings: 30000 } }),
    { subtotal: 80000, total: 70000, comboSavings: 30000, voucherDiscount: 10000 });
  assert.deepEqual(invoiceAmounts({ totalAmount: 45000, finalAmount: 0 }),
    { subtotal: 45000, total: 0, comboSavings: 0, voucherDiscount: 45000 });
  assert.equal(invoiceItemSubtotal({ price: 35000, quantity: 2, toppings: [{ price: 5000, quantity: 2 }] }), 90000);
  assert.equal(invoiceItemSubtotal({ subTotal: 45000, price: 35000, quantity: 2 }), 45000);
});

test('empty days show no revenue and the chart excludes dates outside the requested week', () => {
  const week = fillWeek('2026-11-30', [
    { date: '2026-11-29', totalRevenue: 65000 },
    { date: '2026-12-01', totalRevenue: '105000', drinksSold: [{ productId: 3, productName: 'Bạc xỉu', totalQuantity: 3 }] },
  ]);
  assert.equal(week.length, 7);
  assert.equal(week[0].totalRevenue, 0);
  assert.equal(week[1].totalRevenue, 105000);
  assert.equal(week[6].date, '2026-12-06');
  assert.equal(week.reduce((sum, row) => sum + row.totalRevenue, 0), 105000);
});

test('sales combine repeated products but keep products, combos and toppings distinct', () => {
  const sales = tallySales([
    { productId: 3, productName: 'Cà phê', totalQuantity: 5 },
    { comboId: 3, productName: 'Cà phê', totalQuantity: 2 },
    { productId: 3, productName: 'Cà phê', totalQuantity: 4 },
  ]);
  assert.deepEqual(sales.map(({ key, quantity }) => [key, quantity]), [['product-3', 9], ['combo-3', 2]]);
  assert.deepEqual(tallySales([{ toppingId: 1, toppingName: 'Trân châu', totalQuantity: 3 }], true),
    [{ key: 'topping-1', name: 'Trân châu', quantity: 3 }]);
});
