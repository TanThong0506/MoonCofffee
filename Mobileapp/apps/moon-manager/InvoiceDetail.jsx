import { useCallback, useState } from 'react';
import {
  ActionNotice, Body, Button, Card, Choice, Field, Heading, Label, LoadState, Row, Sheet,
  bookingTime, invoiceAmounts, invoiceItemSubtotal, itemStatuses, money, printInvoice, useAction, useResource,
} from '@moon-coffee/mobile-common';

export const paymentMethods = { CASH: 'Tiền mặt', PAYPAL: 'PayPal' };
export const invoiceStatuses = { PAID: 'Đã thanh toán', PAID_ADVANCE: 'Đã thanh toán trước', FULLY_PAID: 'Đã thanh toán' };
export const orderTypes = { DINE_IN: 'Tại bàn', TAKEAWAY: 'Mang về', BOOKING: 'Đặt bàn' };

export default function InvoiceDetail({ api, id, profile, onUpdated, onDeleted }) {
  const path = '/admin/dashboard/invoices/' + id;
  const load = useCallback((signal) => api(path, { signal }), [api, path]);
  const detail = useResource(load);
  const action = useAction();
  const [latest, setLatest] = useState(null);
  const [form, setForm] = useState(null);
  const invoice = latest ?? detail.data;
  if (!invoice) return <LoadState resource={detail} />;

  const canUpdate = profile.permissions?.includes('INVOICE_UPDATE');
  const canDelete = profile.permissions?.includes('INVOICE_DELETE');
  const deleting = form?.mode === 'delete';
  const { subtotal, total, comboSavings, voucherDiscount } = invoiceAmounts(invoice);
  const pricing = new Map((invoice.pricing?.lines ?? []).map((line) => [line.itemId, line]));
  const voucher = invoice.voucherCode || invoice.pricing?.voucherCode;
  const noteChanged = form?.note?.trim() !== (invoice.note ?? '').trim();
  const methodChanged = Boolean(paymentMethods[form?.method] && form.method !== invoice.paymentMethod);
  const changeForm = (name, value) => setForm((previous) => ({ ...previous, [name]: value }));
  const confirm = () => {
    const reason = form.reason.trim();
    if (!reason) return;
    if (deleting && canDelete) {
      void action.run(() => api(path, { method: 'DELETE', body: { reason } }), '', (result) => {
        onDeleted(result?.message || 'Đã xóa hóa đơn #' + id + '.');
      });
    } else if (canUpdate && (noteChanged || methodChanged)) {
      const body = { reason, ...(methodChanged && { paymentMethod: form.method }),
        ...(noteChanged && { note: form.note.trim() || null }) };
      void action.run(() => api(path, { method: 'PUT', body }), 'Đã cập nhật hóa đơn.', (updated) => {
        setLatest(updated);
        setForm(null);
        onUpdated();
      });
    }
  };

  return <>
    <Card>
      <Row><Heading>Hóa đơn #{id}</Heading><Label>{invoiceStatuses[invoice.paymentStatus] ?? 'Đã thanh toán'}</Label></Row>
      <Body>{[bookingTime(invoice.paymentTime ?? invoice.startTime), orderTypes[invoice.orderType], invoice.areaName, invoice.tableName].filter(Boolean).join(' · ')}</Body>
      <Body>{invoice.customerName || 'Khách vãng lai'}</Body>
      {invoice.waiterName && <Label>Phục vụ · {invoice.waiterName}</Label>}
      {invoice.cashierName && <Label>Thu ngân · {invoice.cashierName}</Label>}
      {invoice.pricing?.paypalRequestedBy && <Label>Mở PayPal · {invoice.pricing.paypalRequestedBy}</Label>}
      {invoice.note && <Body>Ghi chú · {invoice.note}</Body>}
    </Card>
    {(invoice.items ?? []).map((item) => {
      const price = pricing.get(item.id);
      const cancelled = ['CANCELLED', 'IN_CART'].includes(item.status);
      return <Card key={item.id}>
        <Row><Label>{item.quantity} × {item.productName}{item.sizeName ? ' · ' + item.sizeName : ''}</Label>
          {!cancelled && <Label>{money(invoiceItemSubtotal(item))}</Label>}</Row>
        {item.price != null && !cancelled && <Body>Đơn giá {money(item.price)}</Body>}
        {(item.toppings ?? []).map((topping) => <Body key={topping.id ?? topping.toppingId}>
          + {topping.toppingName} × {topping.quantity ?? 1}{topping.price != null && ' · ' + money(topping.price)}
        </Body>)}
        <Body>{[itemStatuses[item.status], item.baristaName && 'Pha chế · ' + item.baristaName, item.note].filter(Boolean).join(' · ')}</Body>
        {price?.originalUnitPrice != null && <Label>Giá lẻ {money(price.originalUnitPrice)}</Label>}
        {Number(price?.comboSaving) > 0 && <Label>Đã tiết kiệm nhờ combo {money(price.comboSaving)}</Label>}
        {Number(price?.voucherDiscount) > 0 && <Label>Voucher món −{money(price.voucherDiscount)}</Label>}
      </Card>;
    })}
    <Card>
      <Label>{voucher ? 'Voucher · ' + voucher : 'Voucher · Không áp dụng'}</Label>
      {Boolean(invoice.pricing?.voucherRanks?.length) && <Body>Voucher theo hạng · {invoice.pricing.voucherRanks.join(', ')}</Body>}
      <Row><Body>Tạm tính</Body><Label>{money(subtotal)}</Label></Row>
      {comboSavings > 0 && <Body>Đã tiết kiệm nhờ combo {money(comboSavings)}</Body>}
      {voucherDiscount > 0 && <Row><Body>Giảm trên tạm tính</Body><Label>−{money(voucherDiscount)}</Label></Row>}
      <Row><Heading>Đã thanh toán</Heading><Heading>{money(total)}</Heading></Row>
      {paymentMethods[invoice.paymentMethod] && <Label>{paymentMethods[invoice.paymentMethod]}</Label>}
      {invoice.paymentMethod === 'CASH' && invoice.cashReceived != null && <Label>Tiền khách đưa {money(invoice.cashReceived)}</Label>}
      {invoice.paymentMethod === 'CASH' && invoice.cashChange != null && <Label>Tiền thối {money(invoice.cashChange)}</Label>}
      {!form && <ActionNotice action={action} />}
      <Row>
        <Button secondary disabled={action.pending} onPress={() => action.run(() => printInvoice(invoice, profile.fullName))}>In hóa đơn</Button>
        {canUpdate && <Button secondary disabled={action.pending} onPress={() => setForm({ mode: 'edit',
          note: invoice.note ?? '', method: invoice.paymentMethod, reason: '' })}>Sửa hóa đơn</Button>}
        {canDelete && <Button secondary disabled={action.pending} onPress={() => setForm({ mode: 'delete', reason: '' })}>Xóa hóa đơn</Button>}
      </Row>
    </Card>
    {form && <Sheet title={(deleting ? 'Xóa hóa đơn #' : 'Sửa hóa đơn #') + id}
      onClose={() => { if (!action.pending) setForm(null); }}>
      {deleting ? <Body>Hóa đơn {money(total)} sẽ bị xóa vĩnh viễn. Lý do được ghi trong nhật ký hoạt động.</Body> : <>
        <Label>Phương thức thanh toán</Label>
        <Row>{Object.entries(paymentMethods).map(([method, label]) => <Choice key={method} selected={form.method === method}
          disabled={action.pending} onPress={() => changeForm('method', method)}>{label}</Choice>)}</Row>
        <Field text="Ghi chú hóa đơn" value={form.note} onChangeText={(value) => changeForm('note', value)} multiline editable={!action.pending} />
      </>}
      <Field text={deleting ? 'Lý do xóa' : 'Lý do chỉnh sửa'} value={form.reason} onChangeText={(value) => changeForm('reason', value)}
        multiline editable={!action.pending} />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !form.reason.trim() || (!deleting && !noteChanged && !methodChanged)}
        onPress={confirm}>{deleting ? 'Xác nhận xóa hóa đơn' : 'Lưu hóa đơn'}</Button>
    </Sheet>}
  </>;
}
