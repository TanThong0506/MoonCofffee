import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createApi, resolveApiBase } from '../src/http.js';
import { getProfile, portals, signIn } from '../src/access.js';
import { bookingSlot, checkCustomerPayPal, hasOrderItems, isPaid, isPositiveWhole, orderLines, paypalUrl, tableFromQr } from '../src/orders.js';

test('an empty or fully cancelled order has no items to collect payment for', () => {
  assert.equal(hasOrderItems({ items: [] }), false);
  assert.equal(hasOrderItems({ items: [{ quantity: 1, status: 'CANCELLED' }] }), false);
  assert.equal(hasOrderItems({ items: [{ quantity: 1, status: 'IN_CART' }] }), false);
  assert.equal(hasOrderItems({ items: [{ quantity: 1, status: 'PENDING' }, { quantity: 1, status: 'CANCELLED' }] }), true);
});

test('a guest can call the public catalog without a token', async () => {
  const api = createApi('https://api.example.test/api/v1', async (url, options) => {
    assert.equal(url, 'https://api.example.test/api/v1/public/products?includeCombos=true');
    assert.equal(options.headers.Authorization, undefined);
    return Response.json([{ id: 2, name: 'Cà phê muối' }]);
  });
  assert.equal((await api('/public/products?includeCombos=true'))[0].id, 2);
});

test('all apps share one API origin and the LAN fallback is development-only', () => {
  assert.equal(resolveApiBase('https://api.example.test/api/v1/', null, false), 'https://api.example.test/api/v1');
  assert.equal(resolveApiBase('', '192.168.1.20:8082', true), 'http://192.168.1.20:8080/api/v1');
  assert.equal(resolveApiBase('', '192.168.1.20:8082', false), '');
});

test('each app selects its existing login endpoint and rejects other roles', async () => {
  for (const [portal, path, role, deniedRole] of [
    [portals.customer, '/auth/cutomerlogin', 'CUSTOMER', 'WAITER'],
    [portals.staff, '/auth/stafflogin', 'WAITER', 'CUSTOMER'],
    [portals.staff, '/auth/stafflogin', 'BARISTA', 'OWNER'],
    [portals.staff, '/auth/stafflogin', 'CASHIER', 'MANAGER'],
    [portals.manager, '/auth/managerlogin', 'OWNER', 'ADMIN'],
    [portals.manager, '/auth/managerlogin', 'MANAGER', 'BARISTA'],
  ]) {
    const login = (roleName) => async (requestedPath, options) => {
      assert.equal(requestedPath, path);
      assert.equal(options.method, 'POST');
      return { role: roleName, token: 'mock-token' };
    };
    assert.equal(await signIn(login(role), portal, 'example@example.test', 'placeholder'), 'mock-token');
    await assert.rejects(() => signIn(login(deniedRole), portal, 'example@example.test', 'placeholder'), { status: 404 });
  }
});

test('restoring a session verifies the profile role before opening the app', async () => {
  const api = async (path, { token }) => {
    assert.equal(path, '/users/me');
    assert.equal(token, 'mock-token');
    return { id: 3, roleName: 'WAITER' };
  };
  assert.equal((await getProfile(api, portals.staff, 'mock-token')).id, 3);
  await assert.rejects(() => getProfile(api, portals.manager, 'mock-token'), { status: 404 });
});

test('API keeps backend validation text and protected requests carry the token', async () => {
  const api = createApi('https://api.example.test/api/v1', async (_, options) => {
    assert.equal(options.headers.Authorization, 'Bearer mock-token');
    return Response.json({ message: 'Dữ liệu không hợp lệ.', fieldErrors: { email: 'Email không hợp lệ.' } }, { status: 400 });
  });
  await assert.rejects(() => api('/users/me', { token: 'mock-token' }), (error) =>
    error.status === 400 && error.message === 'Dữ liệu không hợp lệ.' && error.fields.email === 'Email không hợp lệ.');
});

test('the native client retains the plain-text response for an order without feedback', async () => {
  const api = createApi('https://api.example.test/api/v1', async () =>
    new Response('Đơn hàng #18 chưa có đánh giá!', { status: 400, headers: { 'Content-Type': 'text/plain;charset=UTF-8' } }));
  await assert.rejects(() => api('/customer/feedback/order/18'), {
    status: 400, message: 'Đơn hàng #18 chưa có đánh giá!',
  });
});

test('guest takeaway can retain the ownership token from creation and send it when reopening the order', async () => {
  const api = createApi('https://api.example.test/api/v1', async (url, options) => {
    if (url.endsWith('/takeaway')) return Response.json({ data: { id: 5 }, accessToken: 'takeaway-only' });
    assert.equal(options.headers['X-Takeaway-Token'], 'takeaway-only');
    assert.equal(options.headers.Authorization, undefined);
    return Response.json({ data: { id: 5, paymentStatus: 'UNPAID' } });
  });
  const created = await api('/public/orders/takeaway', { method: 'POST', raw: true, body: { items: [] } });
  assert.equal(created.data.id, 5);
  assert.equal((await api('/public/orders/5', { headers: { 'X-Takeaway-Token': created.accessToken } })).paymentStatus, 'UNPAID');
});

test('image uploads keep form parts and leave the multipart boundary to the native fetch implementation', async () => {
  const body = new FormData();
  body.append('name', 'Hiên');
  const api = createApi('https://api.example.test/api/v1', async (_, options) => {
    assert.equal(options.body, body);
    assert.equal(options.headers['Content-Type'], undefined);
    return Response.json({ id: 1 });
  });
  assert.equal((await api('/admin/areas', { method: 'POST', body })).id, 1);
});

test('native order input validates table QR, calendar dates, quantities and payment links', () => {
  assert.equal(tableFromQr('https://moon.example.test/order/table/3'), 3);
  assert.equal(tableFromQr('https://moon.example.test/order/table/-3'), null);
  assert.equal(tableFromQr('https://moon.example.test/product/3'), null);
  assert.equal(bookingSlot('2026-02-29', '18:00'), null);
  assert.equal(bookingSlot('2028-02-29', '23:59'), '2028-02-29T23:59:00');
  assert.equal(isPositiveWhole('-1'), false);
  assert.equal(isPositiveWhole('1.3'), false);
  assert.equal(isPaid({ paymentStatus: 'FULLY_PAID' }), true);
  assert.equal(isPaid({ paymentStatus: 'PAYPAL_PENDING' }), false);
  assert.equal(paypalUrl('https://www.paypal.com/checkoutnow?token=sample'), 'https://www.paypal.com/checkoutnow?token=sample');
  assert.equal(paypalUrl('https://www.paypal.com.example.test/'), null);
  assert.deepEqual(orderLines([{ productId: 3, comboId: null, quantity: 2, sizeName: 'M', note: 'Ít đá',
    toppings: [{ toppingId: 7, quantity: 1, price: 5000 }], total: 63000 }]),
  [{ productId: 3, comboId: null, quantity: 2, sizeName: 'M', note: 'Ít đá', toppings: [{ toppingId: 7, quantity: 1 }] }]);
});

test('mobile PayPal checks the exact checkout and forwards the guest takeaway token', async () => {
  const api = createApi('https://api.example.test/api/v1', async (url, options) => {
    assert.equal(url, 'https://api.example.test/api/v1/public/paypal/check/77');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['X-PayPal-Order-Id'], 'checkout-77');
    assert.equal(options.headers['X-Takeaway-Token'], 'guest-access');
    return Response.json({ paymentStatus: 'PAID', bookingReviewRequired: false, failed: false });
  });
  const reply = await checkCustomerPayPal(api, { orderId: 77, paypalOrderId: 'checkout-77' },
    { 'X-Takeaway-Token': 'guest-access' });
  assert.equal(isPaid(reply), true);
  assert.throws(() => checkCustomerPayPal(api, { orderId: 77 }), /Thiếu mã giao dịch/);
});
