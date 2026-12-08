import { useCallback, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Animated, AppState, Platform, StyleSheet, Text, View } from 'react-native';
import {
  ActionNotice, Body, Button, Card, checkCustomerPayPal, Choice, colors, Field, hasOrderItems, isPaid, isPositiveWhole, itemId, Label, LoadState, Notice,
  OrderComposer, orderId, orderLines, OrderSummary, PayPalPanel, query, Row, rows, Scene, Sheet, StatusPill,
  takeawayHeaders, Tabs, useAction, useLiveEvents, useMenu, useResource,
} from '@moon-coffee/mobile-common';
import { BackLink, Hero, photos, RecordRow, Reveal, Title, useCustomerTransition } from './CustomerPresentation';
import TableScanner from './TableScanner';
import CustomerOrderMenu from './CustomerOrderMenu';
import OrderBell, { useOrderAlerts } from './OrderBell';

const STORE_NETWORK_TOPIC = '/topic/store-network';
const takeawayMessages = {
  TAKEAWAY_CONFIRMED: 'Nhân viên đã xác nhận đơn.',
  TAKEAWAY_PREPARING: 'Quán đang chuẩn bị món.',
  TAKEAWAY_READY: 'Món đã sẵn sàng. Bạn có thể nhận món cạnh quầy thu ngân.',
  TAKEAWAY_COMPLETED: 'Đơn đã được giao.',
  ITEM_CANCELLED: 'Đơn có món đã hủy. Mở đơn để xem chi tiết.',
  ORDER_PAID: 'Đã thanh toán.',
  PAYMENT_COMPLETED: 'Đã thanh toán.',
  PAYMENT_FAILED: 'Thanh toán chưa thành công.',
};

async function readStoreAccess(api, signal) {
  try {
    return await api('/public/orders/store-access', { signal });
  } catch (error) {
    if (signal.aborted || error.status !== 403) throw error;
    return { allowed: false, message: error.message };
  }
}

function useOrderNetworkRefresh(topics, token, refresh, receive) {
  const connected = useLiveEvents([...topics, STORE_NETWORK_TOPIC], token, (event, destination) => {
    receive?.(event, destination);
    void refresh();
  });
  useEffect(() => {
    if (connected) void refresh();
  }, [connected, refresh]);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => subscription.remove();
  }, [refresh]);
}

function Access({ value }) {
  return <>{value.pending && <Label>Đang kiểm tra kết nối tại quán…</Label>}
    {value.error && <LoadState resource={value} />}
    {value.data && !value.data.allowed && <>
      <Notice>{value.data.message || 'Bạn không ở trong khu vực quán. Vui lòng đến quán để gọi món.'}</Notice>
      {value.refresh && <Button secondary onPress={value.refresh} disabled={value.pending}>Kiểm tra lại Wi-Fi</Button>}
    </>}</>;
}

function OrderGate({ access, onMenu }) {
  return <View style={styles.gate}>
    <Title small>Gọi món tại quán</Title>
    {access.data?.allowed === false && <StatusPill tone="warning">Cần Wi-Fi của quán</StatusPill>}
    {!access.error && !access.data && access.pending && <Body>Đang kiểm tra kết nối Wi-Fi…</Body>}
    {!!access.error && <Notice>{access.error}</Notice>}
    {access.data?.allowed === false && <Body>Vui lòng kết nối Wi-Fi của MOON COFFEE để gọi món nhé.</Body>}
    {(access.error || access.data?.allowed === false) && <Button disabled={access.pending} onPress={access.refresh}>Kiểm tra lại kết nối</Button>}
    <Button secondary onPress={onMenu}>Xem thực đơn</Button>
  </View>;
}

function PayDialog({ payment, invalidate, onClose, onSuccess }) {
  return <PayPalPanel checkoutOnDevice autoCheck payment={payment.info} onClose={onClose} onCheck={payment.check}
    onCancel={payment.cancel && (async () => { await payment.cancel(); await invalidate(); })}
    onPaid={(result) => { payment.paid?.(result); void invalidate(); onSuccess?.(); onClose(); }} />;
}

function CancelledItems({ bills }) {
  const updates = bills.flatMap((bill) => (bill.cancelledItems ?? []).map((item) => ({
    ...item, key: `${bill.source ?? ''}-${orderId(bill)}-${item.itemId}`,
  })));
  if (!updates.length) return null;
  return <View accessibilityLiveRegion="polite" style={styles.cancelled}>
    <Text style={styles.cancelledTitle}>Quán đã hủy {updates.length} món</Text>
    {updates.map(({ key, productName, reason }) => <Text key={key} style={styles.cancelledText}>{productName} · {reason}</Text>)}
  </View>;
}

function TableOrders({ tableId, api, token, fallback, categories, onBack, scrollToTop, getScrollY }) {
  const load = useCallback(async (signal) => {
    const access = await readStoreAccess(api, signal);
    if (access?.allowed !== true) return { access };
    const [table, list] = await Promise.all([
      api(`/public/orders/table/${tableId}/info`, { signal }),
      api(`/public/orders/table/${tableId}/session-bills`, { signal }),
    ]);
    return { table, bills: rows(list?.bills ?? list), access };
  }, [api, tableId]);
  const resource = useResource(load);
  const menu = useMenu(api);
  const action = useAction(resource.refresh);
  const [draft, setDraft] = useState([]);
  const [showMenu, setShowMenu] = useState(true);
  const [payment, setPayment] = useState(null);
  const [vouchers, setVouchers] = useState(null);
  const [cancelItem, setCancelItem] = useState(null);
  const [staffConfirmation, setStaffConfirmation] = useState('');
  const feed = useOrderAlerts();
  const cancellation = useAction(resource.refresh);
  const transition = useCustomerTransition();
  const switchTab = (show) => {
    if (show !== showMenu) transition.change(() => { setShowMenu(show); scrollToTop(); }, show ? -1 : 1);
  };
  useOrderNetworkRefresh([`/topic/table/${tableId}`], token, resource.refresh, (event, destination) => {
    if (destination !== STORE_NETWORK_TOPIC && typeof event.message === 'string') feed.add(event.message);
    if (event.type === 'CALL_WAITER_RESOLVED' && event.message) setStaffConfirmation(event.message);
  });
  useEffect(() => {
    if (!staffConfirmation) return;
    const timer = setTimeout(() => setStaffConfirmation(''), 4500);
    return () => clearTimeout(timer);
  }, [staffConfirmation]);
  const base = `/public/orders/table/${tableId}`;
  const requestPayment = (bill, method) => action.run(async () => {
    if (!hasOrderItems(bill)) throw new Error('Đơn đã hết món cần thanh toán.');
    const id = orderId(bill);
    const info = await api(base + '/request-payment' + query({ paymentMethod: method, orderId: id, source: bill.source }), { method: 'POST' });
    if (method !== 'PAYPAL') return;
    if (!info?.approveUrl) throw new Error('Chưa mở được thanh toán PayPal.');
    setPayment({
      info, check: () => checkCustomerPayPal(api, info),
      cancel: () => api('/public/paypal/cancel-draft/' + info.orderId + query({ token: info.paypalOrderId }), { method: 'DELETE' }),
    });
  }, method === 'CASH' ? 'Đã gửi yêu cầu thu tiền mặt.' : '');
  const { table, bills, access } = resource.data ?? {};
  const visibleBills = (bills ?? []).filter((bill) => isPaid(bill) || hasOrderItems(bill));
  const hasSentUpdates = visibleBills.length > 0 || (bills ?? []).some((bill) => bill.cancelledItems?.length);
  const reservation = table?.reservation;
  const inStore = !resource.error && access?.allowed === true;
  const canOrder = table?.status !== 'OUT_OF_SERVICE' && reservation?.isAvailable !== false;
  return <Scene>
    <View style={styles.toolbar}>
      <BackLink label="Quay lại chọn bàn" onPress={onBack}>Quét bàn khác</BackLink>
      <Button secondary onPress={resource.refresh} disabled={resource.pending}>Làm mới</Button>
    </View>
    <LoadState resource={resource} />
    <Access value={{ data: access }} />
    {table && <>
      <View style={styles.tableHeader}>
        <View style={styles.tableCopy}>
          {!!table.areaName && <Label>{table.areaName}</Label>}
          <Title small style={styles.tableTitle}>{table.tableName ?? table.name ?? 'Bàn ' + tableId}</Title>
        </View>
        {inStore && <Button secondary disabled={action.pending}
          onPress={() => action.run(() => api(base + '/call-staff', { method: 'POST' }), 'Đã gọi nhân viên phục vụ.')}>Gọi phục vụ</Button>}
      </View>
      {reservation?.message && <Notice>{reservation.message}</Notice>}
      {reservation?.relocationRequired && <Body>Vui lòng liên hệ nhân viên nếu bạn cần đổi chỗ ngồi.</Body>}
      <ActionNotice action={action} />
      {staffConfirmation && <Notice kind="success">{staffConfirmation}</Notice>}
      <CancelledItems bills={bills ?? []} />
      <Tabs stretch tabs={[{ id: 'menu', label: 'Thực đơn' }, { id: 'bills', label: `Đơn tại bàn (${visibleBills.length})` }]}
        active={showMenu ? 'menu' : 'bills'} onSelect={(tab) => switchTab(tab === 'menu')} />
      <Animated.View style={[styles.group, transition.style]}>
          <OrderComposer menu={menu} draft={draft} onChange={setDraft} fallback={fallback} customer
            menuVisible={showMenu && inStore && canOrder} cartError={action.error} cartPending={action.pending}
            dockAccessory={<OrderBell title="Thông báo tại bàn" feed={feed} />}
            onViewOrders={visibleBills.length ? () => switchTab(false) : undefined}
            renderMenu={(props) => <CustomerOrderMenu {...props} categories={categories} scrollToTop={scrollToTop} getScrollY={getScrollY} />}
            cartStatus={hasSentUpdates ? <>
              <CancelledItems bills={bills ?? []} />
              {visibleBills.map((bill) => <OrderSummary key={bill.source + orderId(bill)} order={bill} initiallyOpen />)}
            </> : null}
            cartAction={inStore && canOrder && draft.length > 0 && <Button disabled={action.pending}
              onPress={() => action.run(() => api('/public/orders/table', {
                method: 'POST', body: { tableId, items: orderLines(draft) },
              }), 'Đã gửi món. Vui lòng chờ nhân viên xác nhận.', () => { setDraft([]); switchTab(false); })}>
                {action.pending ? 'Đang gửi món…' : 'Gửi món đến quán'}</Button>} />
      {!showMenu && <>
        {!visibleBills.length && <Body>Bàn chưa có món đang phục vụ hoặc hóa đơn đã thanh toán.</Body>}
        {visibleBills.map((bill) => <OrderSummary key={bill.source + orderId(bill)} order={bill}>
          {inStore && <>
            {!isPaid(bill) && <Row>
              {bill.cashRequested ? <Button secondary disabled={action.pending}
                onPress={() => action.run(() => api(base + '/cancel-payment' + query({ orderId: orderId(bill) }), { method: 'POST' }),
                  'Đã hủy yêu cầu thanh toán.')}>Hủy yêu cầu thu tiền</Button> : <>
                <Button secondary disabled={action.pending} onPress={() => requestPayment(bill, 'CASH')}>Tiền mặt</Button>
                <Button disabled={action.pending} onPress={() => requestPayment(bill, 'PAYPAL')}>PayPal</Button>
              </>}
              {!!token && <Button secondary disabled={action.pending} onPress={() => action.run(
                () => api(base + '/available-vouchers'), '', (result) => setVouchers(rows(result)),
              )}>Voucher</Button>}
            </Row>}
            {isPaid(bill) && <Button secondary disabled={action.pending} onPress={() => action.run(() => api(
              base + '/print-receipt' + query({ orderId: orderId(bill) }), { method: 'POST' }), 'Đã gửi yêu cầu in hóa đơn.')}>Yêu cầu in hóa đơn</Button>}
            {bill.source === 'ORDER_TABLE' && !isPaid(bill) && bill.items?.filter((item) =>
              ['AWAITING_CONFIRMATION', 'PENDING'].includes(item.status)).map((item) => <Button key={itemId(item)}
                secondary disabled={action.pending} onPress={() => setCancelItem(item)}>Hủy {item.productName}</Button>)}
          </>}
        </OrderSummary>)}
      </>}
      </Animated.View>
    </>}
    {payment && <PayDialog payment={payment} invalidate={resource.refresh} onClose={() => setPayment(null)}
      onSuccess={() => setStaffConfirmation('PayPal đã thanh toán thành công. Hóa đơn đã được cập nhật.')} />}
    {cancelItem && <Sheet title="Hủy món" onClose={() => setCancelItem(null)}>
      <Body>Bạn muốn bỏ {cancelItem.productName ?? cancelItem.name} khỏi đơn tại bàn?</Body>
      <ActionNotice action={cancellation} />
      <Button disabled={cancellation.pending} onPress={() => cancellation.run(
        () => api('/public/orders/items/' + itemId(cancelItem), { method: 'DELETE' }),
        'Đã hủy món.', () => setCancelItem(null),
      )}>{cancellation.pending ? 'Đang hủy…' : 'Xác nhận hủy món'}</Button>
    </Sheet>}
    {vouchers && <Sheet title="Voucher của bàn" onClose={() => setVouchers(null)}>
      <ActionNotice action={action} />
      {vouchers.length === 0 && <Body>Chưa có voucher phù hợp với đơn này.</Body>}
      {vouchers.map((voucher) => <Choice key={voucher.code} disabled={action.pending || voucher.expired || voucher.remainingUses === 0}
        onPress={() => action.run(() => api(base + '/voucher' + query({ voucherCode: voucher.code }), { method: 'POST' }),
          'Đã áp dụng voucher.', () => setVouchers(null))}>{voucher.code}{voucher.expired ? ' · Đã hết hạn' : ''}</Choice>)}
    </Sheet>}
  </Scene>;
}

export function DineIn({ api, token, fallback, categories, onMenu, onTakeaway, scrollToTop, getScrollY }) {
  const [table, setTable] = useState(null);
  const network = useCallback((signal) => readStoreAccess(api, signal), [api]);
  const access = useResource(network);
  const inStore = !access.error && access.data?.allowed === true;
  useOrderNetworkRefresh([], token, access.refresh);
  const transition = useCustomerTransition();
  const load = useCallback((signal) => token && inStore ? api('/customer/bookings/active-tables', { signal }) : Promise.resolve([]), [api, inStore, token]);
  const bookings = useResource(load);
  const select = (id) => transition.change(() => { setTable(id); scrollToTop(); });
  if (!inStore) return <OrderGate access={access} onMenu={onMenu} />;
  return <Animated.View style={[styles.group, transition.style]}>
    {table ? <TableOrders key={table} tableId={table} api={api} token={token} fallback={fallback}
      categories={categories} scrollToTop={scrollToTop} getScrollY={getScrollY}
      onBack={() => transition.change(() => { setTable(null); scrollToTop(); }, -1)} /> : <>
      <TableScanner onRead={select} />
      {onTakeaway && <Button secondary onPress={onTakeaway}>Gọi món mang về</Button>}
      {!!rows(bookings.data).length && <Title small>Bàn đã nhận</Title>}
      {rows(bookings.data).map((booking, index) => <Reveal key={booking.tableId ?? booking.id} index={index}>
        <RecordRow title={booking.tableName} subtitle={booking.areaName} onPress={() => select(booking.tableId ?? booking.id)} />
      </Reveal>)}
    </>}
  </Animated.View>;
}

function TakeawayOrder({ entry, api, token, action, onPayment, canOperate, draft, clearDraft, onSnapshot, onMessage }) {
  const load = useCallback((signal) => api('/public/orders/' + entry.id, { signal, headers: takeawayHeaders(entry.access) }), [api, entry]);
  const order = useResource(load);
  useOrderNetworkRefresh(['/topic/order/' + entry.id], token, order.refresh, (event) => {
    const message = takeawayMessages[event.type];
    if (message) onMessage(`Đơn #${entry.id} · ${message}`);
  });
  useEffect(() => {
    if (order.data) onSnapshot(entry.id, order.data);
  }, [entry.id, onSnapshot, order.data]);
  const updateOrder = (perform, success = '', after) => action.run(perform, success,
    (result) => { after?.(result); void order.refresh(); });
  const visible = order.data && (isPaid(order.data) || hasOrderItems(order.data));
  const cancellable = visible && !isPaid(order.data) && !['CANCELLED', 'FAILED'].includes(order.data.paymentStatus);
  const editable = cancellable && !order.data.paypalPending && order.data.paymentMethod !== 'CASH';
  const base = '/public/orders/takeaway/' + entry.id;
  const headers = takeawayHeaders(entry.access);
  const [change, setChange] = useState(null);
  return <>
    <LoadState resource={order} />
    {order.data && <CancelledItems bills={[order.data]} />}
    {visible && <OrderSummary order={order.data}>
      {isPaid(order.data) && <Notice kind="success">Vui lòng đợi nhận món cạnh quầy thu ngân.</Notice>}
      {canOperate && cancellable && <>
        <Row>
          {!order.data.paypalPending && <Button secondary disabled={action.pending} onPress={() => updateOrder(
            () => api(base + '/request-cash', { method: 'POST', headers }), 'Vui lòng đến quầy thu ngân để thanh toán.',
          )}>Tiền mặt tại quầy</Button>}
          <Button disabled={action.pending} onPress={() => updateOrder(async () => {
            const info = await api('/public/paypal/create-qr/' + entry.id, { method: 'POST', headers });
            if (!info?.approveUrl) throw new Error('Chưa mở được thanh toán PayPal.');
            return info;
          }, '', (info) => onPayment({
            info, check: () => checkCustomerPayPal(api, info, headers), paid: order.refresh,
            cancel: () => api('/public/paypal/cancel-draft/' + entry.id + '?keepTakeaway=true', { method: 'DELETE', headers }),
          }))}>{order.data.paypalPending ? 'Mở PayPal' : 'Thanh toán PayPal'}</Button>
        </Row>
        {editable && <>
          {draft.length > 0 && <Button secondary disabled={action.pending} onPress={() => updateOrder(() => api(base + '/items', {
            method: 'POST', headers, body: { items: orderLines(draft) },
          }), 'Đã thêm món vào đơn.', clearDraft)}>Thêm giỏ vào đơn #{entry.id}</Button>}
          {order.data.items?.filter((item) => item.status !== 'CANCELLED').map((item) => <Button
            key={itemId(item)} secondary onPress={() => setChange({ id: itemId(item), name: item.productName,
              quantity: String(item.quantity), note: item.note ?? '' })}>Sửa {item.productName}</Button>)}
        </>}
      </>}
      <Button secondary onPress={order.refresh} disabled={order.pending}>Cập nhật đơn</Button>
    </OrderSummary>}
    {change && <Sheet title={change.name} onClose={() => setChange(null)}>
      <Field text="Số lượng" value={change.quantity} keyboardType="number-pad" maxLength={6}
        error={!isPositiveWhole(change.quantity) ? 'Nhập số lượng lớn hơn 0.' : null}
        onChangeText={(quantity) => { if (/^\d*$/.test(quantity)) setChange({ ...change, quantity }); }} />
      <Field text="Ghi chú" value={change.note} onChangeText={(note) => setChange({ ...change, note })} maxLength={255} />
      <Button disabled={action.pending || !isPositiveWhole(change.quantity)} onPress={() => updateOrder(
        () => api(base + '/items/' + change.id, { method: 'PATCH', headers, body: { quantity: Number(change.quantity), note: change.note.trim() } }),
        'Đã cập nhật món.', () => setChange(null),
      )}>Lưu thay đổi</Button>
      <Button secondary disabled={action.pending} onPress={() => updateOrder(() =>
        api(base + '/items/' + change.id, { method: 'DELETE', headers }), 'Đã bỏ món.', () => setChange(null))}>Bỏ món</Button>
      <ActionNotice action={action} />
    </Sheet>}
  </>;
}

export function TakeawayOrdering({ api, profile, token, fallback, categories, scrollToTop, getScrollY, onBack }) {
  const menu = useMenu(api);
  const load = useCallback((signal) => readStoreAccess(api, signal), [api]);
  const access = useResource(load);
  const inStore = !access.error && access.data?.allowed === true;
  useOrderNetworkRefresh([], token, access.refresh);
  const action = useAction();
  const [draft, setDraft] = useState([]);
  const [entries, setEntries] = useState(null);
  const [sentOrders, setSentOrders] = useState({});
  const feed = useOrderAlerts();
  const saveSnapshot = useCallback((id, order) => {
    setSentOrders((previous) => previous[id] === order ? previous : { ...previous, [id]: order });
  }, []);
  const [payment, setPayment] = useState(null);
  const [tab, setTab] = useState('menu');
  const transition = useCustomerTransition();
  const selectTab = (next) => {
    if (next !== tab) transition.change(() => { setTab(next); scrollToTop(); }, next === 'menu' ? -1 : 1);
  };
  const key = 'moon.takeaway.' + (profile?.id ?? 'guest');
  useEffect(() => {
    let active = true;
    if (Platform.OS === 'web') { setEntries([]); return; }
    SecureStore.getItemAsync(key).then((previous) => {
      if (active) setEntries(previous ? JSON.parse(previous) : []);
    }).catch(() => { if (active) setEntries([]); });
    return () => { active = false; };
  }, [key]);
  return <Scene>
    <BackLink label="Quay lại quét mã bàn" onPress={onBack} />
    <Hero title="Gọi món mang về" subtitle="Nhận món cạnh quầy thu ngân sau khi thanh toán." image={photos.takeaway} />
    <Access value={access} />
    <ActionNotice action={action} />
    <Tabs stretch tabs={[{ id: 'menu', label: 'Thực đơn' }, { id: 'orders', label: 'Đơn của tôi' }]} active={tab} onSelect={selectTab} />
    <Animated.View style={[styles.group, transition.style]}>
    <View style={[styles.group, tab !== 'orders' && styles.hidden]}>
    {entries?.length === 0 && <Body>Bạn chưa có đơn mang về.</Body>}
    {entries?.map((entry) => <View key={entry.id} style={styles.group}>
      <TakeawayOrder entry={entry} api={api} token={token} action={action}
        onPayment={setPayment} canOperate={inStore} draft={draft} clearDraft={() => setDraft([])}
        onSnapshot={saveSnapshot} onMessage={feed.add} />
    </View>)}
    </View>
    {entries && <OrderComposer menu={menu} draft={draft} onChange={setDraft} fallback={fallback} customer
        menuVisible={tab === 'menu' && inStore} cartError={action.error} cartPending={action.pending}
        dockAccessory={<OrderBell title="Thông báo mang về" feed={feed} />}
        onViewOrders={() => selectTab('orders')}
        cartStatus={entries.length > 0 ? entries.map(({ id }) => {
          const order = sentOrders[id];
          if (!order) return <Card key={id}><Label>Đơn #{id}</Label><Body>Mở đơn để tải trạng thái.</Body></Card>;
          return <View key={id} style={styles.group}>
            <CancelledItems bills={[order]} />
            {(isPaid(order) || hasOrderItems(order)) && <OrderSummary order={order} />}
          </View>;
        }) : null}
        renderMenu={(props) => <CustomerOrderMenu {...props} categories={categories} scrollToTop={scrollToTop} getScrollY={getScrollY} />}
        cartAction={inStore && draft.length > 0 && <Button disabled={action.pending} onPress={() => action.run(async () => {
        const response = await api('/public/orders/takeaway', { method: 'POST', raw: true, body: { items: orderLines(draft) } });
        const id = orderId(response.data ?? response);
        if (!id) throw new Error('Chưa xác nhận được mã đơn. Vui lòng kiểm tra tại quầy.');
        const next = [{ id, access: response.accessToken ?? response.data?.accessToken }, ...entries];
        if (Platform.OS !== 'web') await SecureStore.setItemAsync(key, JSON.stringify(next)).catch(() => {});
        return next;
      }, 'Đã gửi đơn. Mở đơn để thanh toán.', (next) => { setEntries(next); setDraft([]); selectTab('orders'); })}>
        {action.pending ? 'Đang gửi đơn…' : 'Gửi đơn mang về'}</Button>} />}
    </Animated.View>
    {payment && <PayDialog payment={payment} invalidate={access.refresh} onClose={() => setPayment(null)}
      onSuccess={() => feed.add('PayPal đã thanh toán thành công. Đơn hàng đã được cập nhật.')} />}
  </Scene>;
}

const styles = StyleSheet.create({
  group: { gap: 12 },
  gate: { minHeight: 220, padding: 22, borderRadius: 22, justifyContent: 'center', backgroundColor: colors.tint, gap: 13 },
  toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  tableTitle: { fontSize: 25, lineHeight: 30 },
  tableHeader: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: 14,
    backgroundColor: colors.tint, borderRadius: 20 },
  tableCopy: { flex: 1, minWidth: 100, gap: 3 },
  hidden: { display: 'none' },
  cancelled: { borderRadius: 16, backgroundColor: '#f7e8e0', borderColor: '#edcbbd', borderWidth: 1, padding: 14, gap: 5 },
  cancelledTitle: { color: '#973e32', fontSize: 15, fontWeight: '800' },
  cancelledText: { color: colors.ink, fontSize: 14, lineHeight: 20 },
});
