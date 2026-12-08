import { useCallback, useState } from 'react';
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import { appendImage, ImageField, imageRequest } from './media.jsx';
import { bookingTime, money, query, rows, useAction, useResource } from './data.js';
import { activeSource, isPaid, orderId } from './orders.js';
import { invoiceAmounts, invoiceItemSubtotal } from './invoice.js';
import { OrderSummary, PayPalPanel } from './ordering.jsx';
import { ActionNotice, Body, Button, Card, Choice, Field, Heading, Label, LoadState, Row, Scene, Sheet, Tabs, useWorkspaceNotification } from './ui.jsx';
import { makeQr } from './QrCode.jsx';

const activity = '/staff/common/activity';
const currencyInput = (value) => /^\d{0,12}$/.test(value);
const clean = (value) => String(value ?? '').replace(/[&<>"']/g, (character) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);

function printWebReceipt(html) {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('title', 'Bản in MOON COFFEE');
    frame.style.cssText = 'position:fixed;width:1px;height:1px;border:0;left:-10000px;top:0';
    const expires = setTimeout(() => {
      frame.remove();
      reject(new Error('Chưa mở được bản in. Vui lòng thử lại.'));
    }, 5000);
    frame.addEventListener('load', () => {
      clearTimeout(expires);
      try {
        const output = frame.contentWindow;
        const cleanup = setTimeout(() => frame.remove(), 120000);
        output.addEventListener('afterprint', () => { clearTimeout(cleanup); frame.remove(); }, { once: true });
        output.print();
        resolve();
      } catch (error) {
        frame.remove();
        reject(error);
      }
    }, { once: true });
    frame.srcdoc = html;
    document.body.append(frame);
  });
}

function printReceipt({ title, label, items, finalAmount, voucher, printedBy, qr, footer = true, discount, details, totals }) {
  const source = qr && String(qr).startsWith('data:') ? qr : qr ? 'data:image/png;base64,' + qr : '';
  const trustedImage = /^data:image\/(?:png|gif);base64,[A-Za-z0-9+/=]+$/.test(source);
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><style>
    body{color:#271d16;font:15px sans-serif;margin:24px}table{border-collapse:collapse;width:100%}
    td{padding:8px 0;border-bottom:1px solid #ddd}td+td{text-align:right}img{display:block;margin:12px auto}h1,h2{text-align:center}
  </style></head><body><h1>MOON COFFEE</h1><h2>${clean(title)}</h2><p>${clean(label)}</p>
    ${(details ?? []).map((entry) => `<p>${clean(entry)}</p>`).join('')}
    <table>${(items ?? []).map((item) => `<tr><td>${clean(item.quantity)} × ${clean(item.productName ?? item.name)}
    ${item.sizeName ? ` · ${clean(item.sizeName)}` : ''}
    ${(item.details ?? []).map((entry) => `<br><small>${clean(entry)}</small>`).join('')}</td>
    <td>${item.totalPrice != null || item.totalAmount != null ? clean(money(item.totalPrice ?? item.totalAmount)) : ''}</td></tr>`).join('')}</table>
    <p>Voucher ${clean(voucher ?? 'Không áp dụng')}</p>${discount > 0 ? `<p>Giảm ${clean(money(discount))}</p>` : ''}
    ${(totals ?? []).map((entry) => `<p>${clean(entry)}</p>`).join('')}
    <p><strong>Tổng cộng ${clean(money(finalAmount))}</strong></p>${printedBy ? `<p>Người in ${clean(printedBy)}</p>` : ''}
    ${trustedImage ? `<img width="200" height="200" src="${source}" alt="QR PayPal">` : ''}
    ${footer ? '<p>Hẹn gặp lại bạn tại MOON COFFEE.</p>' : ''}</body></html>`;
  return Platform.OS === 'web' ? printWebReceipt(html) : Print.printAsync({ html });
}

export function printInvoice(invoice, printedBy) {
  const id = orderId(invoice);
  const { subtotal, total, comboSavings, voucherDiscount } = invoiceAmounts(invoice);
  const pricing = new Map((invoice.pricing?.lines ?? []).map((line) => [line.itemId, line]));
  const method = { CASH: 'Tiền mặt', PAYPAL: 'PayPal' }[invoice.paymentMethod];
  const qr = invoice.paymentMethod === 'PAYPAL'
    ? makeQr(`MOON COFFEE | Invoice #${id} | PayPal${invoice.paymentReference ? ` | ${invoice.paymentReference}` : ''}`).createDataURL(4)
    : null;
  return printReceipt({
    title: 'Hóa đơn #' + id,
    label: [bookingTime(invoice.paymentTime ?? invoice.paidAt ?? invoice.startTime), invoice.tableName, invoice.areaName].filter(Boolean).join(' · '),
    details: [method && 'Thanh toán ' + method, invoice.customerName && 'Khách ' + invoice.customerName,
      invoice.waiterName && 'Phục vụ ' + invoice.waiterName, invoice.cashierName && 'Thu ngân ' + invoice.cashierName,
      invoice.pricing?.paypalRequestedBy && 'Mở PayPal ' + invoice.pricing.paypalRequestedBy].filter(Boolean),
    items: (invoice.items ?? []).filter((item) => !['CANCELLED', 'IN_CART'].includes(item.status)).map((item) => {
      const price = pricing.get(item.itemId ?? item.id);
      return { ...item, totalPrice: invoiceItemSubtotal(item), details: [
        ...(item.toppings ?? []).map((topping) => `+ ${topping.toppingName} × ${topping.quantity ?? 1}`),
        item.baristaName && 'Pha chế ' + item.baristaName,
        price?.originalUnitPrice != null && 'Giá lẻ ' + money(price.originalUnitPrice),
        Number(price?.comboSaving) > 0 && 'Tiết kiệm combo ' + money(price.comboSaving),
        Number(price?.voucherDiscount) > 0 && 'Voucher món −' + money(price.voucherDiscount),
      ].filter(Boolean) };
    }),
    voucher: invoice.voucherCode || invoice.pricing?.voucherCode,
    totals: ['Tạm tính ' + money(subtotal), comboSavings > 0 && 'Đã tiết kiệm nhờ combo ' + money(comboSavings),
      voucherDiscount > 0 && 'Giảm trên tạm tính −' + money(voucherDiscount),
      invoice.paymentMethod === 'CASH' && invoice.cashReceived != null && 'Tiền khách đưa ' + money(invoice.cashReceived),
      invoice.paymentMethod === 'CASH' && invoice.cashChange != null && 'Tiền thối ' + money(invoice.cashChange)].filter(Boolean),
    finalAmount: total, printedBy, qr,
  });
}

export function StaffPaymentActions({ api, bill, profile, tableId, waiter, refresh }) {
  const id = orderId(bill);
  const source = activeSource(bill.source);
  const total = Number(bill.finalAmount ?? bill.totalAmount ?? 0);
  const [cash, setCash] = useState(null);
  const [payment, setPayment] = useState(null);
  const [vouchers, setVouchers] = useState(null);
  const [invoiceEmail, setInvoiceEmail] = useState(null);
  const action = useAction(refresh);
  const workspace = useWorkspaceNotification();
  const orderPath = activity + '/orders/' + id;
  const emailPath = '/staff/cashier/orders/' + id + '/invoice-email';
  const receipt = async () => {
    const invoice = await api('/staff/cashier/orders/' + id + '/invoice' + query({ source, cashierId: profile.id }));
    return printInvoice({ ...invoice, orderId: invoice.orderId ?? id }, profile.fullName);
  };
  if (!id || !source) return null;
  const createPayPal = () => action.run(async () => {
    const info = await api(orderPath + '/paypal', { method: 'POST', body: { source } });
    if (!info?.approveUrl) throw new Error('Chưa nhận được mã QR PayPal.');
    return info;
  }, '', setPayment);
  const sendCashRequest = () => action.run(() => api(
    activity + '/tables/' + tableId + '/orders/' + id + '/request-cash' + query({ source }),
    { method: 'POST' },
  ), 'Đã gửi yêu cầu thanh toán tiền mặt.');
  const cancelCashRequest = () => action.run(() => api(activity + '/tables/' + tableId + '/orders/' + id + '/request-cash', {
    method: 'DELETE',
  }), 'Đã hủy yêu cầu để có thể gọi thêm món.');
  return <>
    <ActionNotice action={action} />
    {isPaid(bill) ? <Row>
        {!waiter && <Button secondary disabled={action.pending} onPress={() => action.run(receipt)}>In hóa đơn</Button>}
        {profile.roleName === 'MANAGER' && source === 'ORDER_DETAIL' && <Button secondary disabled={action.pending}
          onPress={() => action.run(() => api(emailPath), '', (result) => setInvoiceEmail(result?.email ?? ''))}>Gửi hóa đơn qua email</Button>}
      </Row>
      : <Row>
        {waiter ? tableId && <Button secondary disabled={action.pending || bill.paypalPending}
          onPress={bill.cashRequested ? cancelCashRequest : sendCashRequest}>
          {bill.cashRequested ? 'Hủy yêu cầu tính tiền' : 'Yêu cầu thu tiền mặt'}
        </Button> : <Button secondary disabled={action.pending || bill.paypalPending} onPress={() => setCash('')}>Thu tiền mặt</Button>}
        <Button disabled={action.pending || (waiter && bill.cashRequested)} onPress={createPayPal}>
          {bill.paypalPending ? 'Mở PayPal' : 'PayPal QR'}</Button>
        <Button secondary disabled={action.pending || bill.paypalPending} onPress={() => action.run(
          () => api(orderPath + '/voucher' + query({ source })), '', (value) => setVouchers(rows(value)),
        )}>Chọn voucher</Button>
      </Row>}
    {invoiceEmail !== null && <Sheet title={'Gửi hóa đơn #' + id} onClose={() => setInvoiceEmail(null)}>
      <Field text="Email nhận hóa đơn" value={invoiceEmail} onChangeText={setInvoiceEmail} keyboardType="email-address"
        autoCapitalize="none" maxLength={254} />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !invoiceEmail.trim()} onPress={() => action.run(() => api(emailPath, {
        method: 'POST', body: { email: invoiceEmail.trim() },
      }), 'Đã gửi hóa đơn qua email.', () => setInvoiceEmail(null))}>Gửi hóa đơn</Button>
    </Sheet>}
    {cash !== null && <Sheet title={'Thu tiền · Đơn #' + id} onClose={() => setCash(null)}>
      <Label>Cần thu {money(total)}</Label>
      <Field text="Tiền khách đưa (VND)" value={cash} keyboardType="number-pad" maxLength={12}
        onChangeText={(value) => { if (currencyInput(value)) setCash(value); }} />
      <Row>{[50000, 100000, 200000, 500000].map((amount) => <Choice key={amount} onPress={() => setCash(String(amount))}>
        {money(amount)}
      </Choice>)}</Row>
      <Label>Tiền thối lại {money(Math.max(0, Number(cash) - total))}</Label>
      <ActionNotice action={action} />
      <Button disabled={action.pending || !cash || Number(cash) < total} onPress={() => action.run(() => api(
        '/staff/common/orders/' + id + '/confirm-payment', { method: 'PUT', body: {
          source, paymentMethod: 'CASH', cashReceived: Number(cash), expectedAmount: total,
        } },
      ), 'Đã xác nhận thu tiền.', () => setCash(null))}>Xác nhận đã thu tiền</Button>
    </Sheet>}
    {payment && <PayPalPanel payment={payment} onClose={() => setPayment(null)} cancelOnClose={!waiter}
      onCheck={() => api(orderPath + '/payment-status', { headers: { 'X-PayPal-Order-Id': payment.paypalOrderId } })}
      onPaid={() => { setPayment(null); void refresh?.(); workspace.notify?.('success', 'PayPal đã thanh toán thành công. Hóa đơn đã được cập nhật.'); }}
      onCancel={payment.paypalOrderId && !waiter ? async () => {
        await api(orderPath + '/paypal', { method: 'DELETE', headers: { 'X-PayPal-Order-Id': payment.paypalOrderId } });
        void refresh?.();
      } : undefined}
      onPrint={payment.qrCodeBase64 ? () => printReceipt({
        title: 'Đơn #' + id + ' · Chờ thanh toán PayPal', finalAmount: payment.vndAmount ?? total,
        items: bill.items, voucher: bill.voucherCode, printedBy: profile.fullName, qr: payment.qrCodeBase64,
      }) : undefined} />}
    {vouchers && <Sheet title="Voucher phù hợp" onClose={() => setVouchers(null)}>
      {vouchers.length === 0 && <Body>Chưa có voucher khả dụng cho đơn này.</Body>}
      {vouchers.map((entry) => <Button secondary key={entry.code} disabled={action.pending || entry.expired || entry.remainingUses === 0}
        onPress={() => action.run(() => api(orderPath + '/voucher' + query({ source, voucherCode: entry.code }), { method: 'PUT' }),
          'Đã áp dụng voucher.', () => setVouchers(null))}>{entry.code}{entry.expired ? ' · Đã hết hạn' : ''}</Button>)}
      <ActionNotice action={action} />
    </Sheet>}
  </>;
}

export function CashierShiftInvoices({ api, profile }) {
  const load = useCallback((signal) => api('/staff/cashier/invoices/current-shift', { signal }), [api]);
  const current = useResource(load);
  const action = useAction(current.refresh);
  const data = current.data;
  return <Scene>
    <Row><Heading>Hóa đơn trong ca</Heading><Button secondary onPress={current.refresh} disabled={current.pending}>Cập nhật</Button></Row>
    <LoadState resource={current} />
    <ActionNotice action={action} />
    {data && <>
      {data.shiftStart && <Label>{bookingTime(data.shiftStart)} {data.shiftEnd ? '– ' + bookingTime(data.shiftEnd) : ''}</Label>}
      {rows(data.invoices ?? data).length === 0 && <Body>Chưa có hóa đơn trong ca này.</Body>}
      {rows(data.invoices ?? data).map((bill) => <OrderSummary key={orderId(bill)} order={bill}>
        {isPaid(bill) && <StaffPaymentActions api={api} bill={{ source: 'ORDER_DETAIL', ...bill }} profile={profile} />}
      </OrderSummary>)}
    </>}
  </Scene>;
}

export function CashVouchers({ api, profile, review = false }) {
  const canCreate = profile.permissions?.includes('CASH_VOUCHER_CREATE');
  const canView = profile.permissions?.includes('CASH_VOUCHER_VIEW');
  const canApprove = review && profile.permissions?.includes('CASH_VOUCHER_APPROVE');
  const canEdit = review && profile.permissions?.includes('CASH_VOUCHER_UPDATE');
  const canDelete = review && profile.permissions?.includes('CASH_VOUCHER_DELETE');
  const [form, setForm] = useState(null);
  const [reject, setReject] = useState(null);
  const [detail, setDetail] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const path = review ? '/admin/cash-vouchers' : '/staff/cashier/cash-vouchers';
  const load = useCallback((signal) => canView ? api(path, { signal }) : Promise.resolve([]), [api, path, canView]);
  const list = useResource(load);
  const action = useAction(list.refresh);
  return <Scene>
    <Row><Heading>Phiếu thu chi</Heading>{canCreate && <Button onPress={() => setForm({ type: 'RECEIPT', title: '', amount: '', note: '', image: null })}>Tạo phiếu</Button>}</Row>
    <ActionNotice action={action} />
    {canView && <>
      <LoadState resource={list} empty="Chưa có phiếu thu chi." />
      {rows(list.data).map((entry) => <Card key={entry.id}>
        <Heading>{entry.title}</Heading><Label>{money(entry.amount)} · {entry.status === 'APPROVED' ? 'Đã duyệt' : entry.status === 'REJECTED' ? 'Từ chối' : 'Chờ duyệt'}</Label>
        <Row><Button secondary disabled={action.pending} onPress={() =>
          review ? setDetail(entry) : action.run(() => api(path + '/' + entry.id), '', setDetail)}>Chi tiết</Button>
          {canApprove && entry.status === 'PENDING' && <>
            <Button disabled={action.pending} onPress={() => action.run(
              () => api(path + '/' + entry.id + '/approve', { method: 'PUT' }), 'Đã duyệt phiếu.',
            )}>Duyệt</Button>
            <Button secondary disabled={action.pending} onPress={() => setReject({ id: entry.id, reason: '' })}>Từ chối</Button>
          </>}
        </Row>
      </Card>)}
    </>}
    {form && <Sheet title={form.id ? 'Sửa phiếu thu chi' : 'Tạo phiếu thu chi'} onClose={() => setForm(null)}>
      <Tabs tabs={[{ id: 'RECEIPT', label: 'Phiếu thu' }, { id: 'PAYMENT', label: 'Phiếu chi' }]} active={form.type}
        onSelect={(type) => setForm({ ...form, type })} />
      <Field text="Nội dung" value={form.title} onChangeText={(title) => setForm({ ...form, title })} />
      <Field text="Số tiền (VND)" keyboardType="number-pad" value={form.amount}
        onChangeText={(amount) => { if (currencyInput(amount)) setForm({ ...form, amount }); }} />
      <Field text="Ghi chú" value={form.note} onChangeText={(note) => setForm({ ...form, note })} />
      <ImageField image={form.image} onChange={(image) => setForm({ ...form, image })} />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !form.title.trim() || !(Number(form.amount) > 0) || (!review && form.type === 'PAYMENT' && !form.image)} onPress={() => action.run(() => {
        if (review) return imageRequest(api, form.id ? path + '/' + form.id : path, {
          method: form.id ? 'PUT' : 'POST', image: form.image, field: 'receiptImage',
          data: { voucherType: form.type, title: form.title.trim(), amount: Number(form.amount), note: form.note.trim() } });
        const body = new FormData();
        body.append('voucherType', form.type);
        body.append('title', form.title.trim());
        body.append('amount', form.amount);
        body.append('note', form.note.trim());
        if (form.image) appendImage(body, 'receiptImage', form.image);
        return api(path, { method: 'POST', body });
      }, form.id ? 'Đã cập nhật phiếu thu chi.' : 'Đã gửi phiếu thu chi.', () => setForm(null))}>Lưu phiếu</Button>
    </Sheet>}
    {reject && <Sheet title="Từ chối phiếu" onClose={() => setReject(null)}>
      <Field text="Lý do" value={reject.reason} onChangeText={(reason) => setReject({ ...reject, reason })} />
      <Button disabled={action.pending || !reject.reason.trim()} onPress={() => action.run(() =>
        api(path + '/' + reject.id + '/reject' + query({ reason: reject.reason.trim() }), { method: 'PUT' }),
      'Đã từ chối phiếu.', () => setReject(null))}>Xác nhận từ chối</Button>
      <ActionNotice action={action} />
    </Sheet>}
    {detail && <Sheet title={detail.title} onClose={() => setDetail(null)}>
      <Label>{money(detail.amount)}</Label>
      <Body>{detail.note || detail.title}</Body>
      {detail.createdAt && <Body>Lập lúc {bookingTime(detail.createdAt)} · {detail.creatorName}</Body>}
      {detail.approvedByName && <Body>Người duyệt {detail.approvedByName}</Body>}
      {detail.rejectReason && <Body>Lý do từ chối · {detail.rejectReason}</Body>}
      <Button secondary disabled={action.pending} onPress={() => action.run(() => printReceipt({
        title: detail.title, label: detail.note, finalAmount: detail.amount, printedBy: profile.fullName, footer: false,
      }))}>In phiếu thu chi</Button>
      {canEdit && <Button secondary onPress={() => {
        setForm({ id: detail.id, type: detail.voucherType, title: detail.title, amount: String(detail.amount), note: detail.note ?? '', image: null });
        setDetail(null);
      }}>Sửa phiếu</Button>}
      {canDelete && <Button secondary onPress={() => { setDeleting(detail); setDetail(null); }}>Xóa phiếu</Button>}
      <ActionNotice action={action} />
    </Sheet>}
    {deleting && <Sheet title="Xóa phiếu thu chi" onClose={() => setDeleting(null)}>
      <Body>{deleting.title} · {money(deleting.amount)}</Body>
      <ActionNotice action={action} />
      <Button disabled={action.pending} onPress={() => action.run(() => api(path + '/' + deleting.id, { method: 'DELETE' }),
        'Đã xóa phiếu thu chi.', () => setDeleting(null))}>Xác nhận xóa</Button>
    </Sheet>}
  </Scene>;
}
