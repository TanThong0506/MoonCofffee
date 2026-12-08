import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  activeSource, itemId, orderId, isPositiveWhole,
} from './orders.js';
import { bookingTime, itemStatuses, query, rows, useAction, useResource } from './data.js';
import { CoffeeImage } from './ordering.jsx';
import { useLiveEvents } from './live.js';
import { ActionNotice, Body, Button, Card, Choice, Field, Heading, Label, LoadState, Notice, Row, Scene, Sheet, StatusPill, Tabs } from './ui.jsx';

const base = '/staff/bartender';
const controls = [{ id: 'products', label: 'Sản phẩm' }, { id: 'toppings', label: 'Topping' }, { id: 'combos', label: 'Combo' }];
const canWork = (item) => ['PENDING', 'PREPARING'].includes(item.status);

function Queue({ api, profile, token }) {
  const [open, setOpen] = useState(null);
  const [cancel, setCancel] = useState(null);
  const load = useCallback((signal) => api(base + '/bills/pending' + query({ baristaId: profile.id }), { signal }), [api, profile.id]);
  const queue = useResource(load);
  const action = useAction(queue.refresh);
  const connected = useLiveEvents(['/topic/bartender', '/topic/waiters', '/topic/cashiers'], token, () => void queue.refresh());
  const canPrepare = profile.permissions?.includes('BARISTA_PREPARE');
  const put = (path, source, params) => api(base + path + query({ source, baristaId: profile.id, ...params }), { method: 'PUT' });
  const bills = rows(queue.data).filter((bill) => activeSource(bill.source) &&
    (bill.orderType !== 'TAKEAWAY' || bill.paymentStatus === 'PAID') &&
    bill.items?.some((item) => canWork(item)));
  return <Scene>
    <View style={queueStyle.hero}>
      <View style={queueStyle.heroTop}>
        <View style={queueStyle.heroGlyph}><Text style={queueStyle.heroGlyphText}>☕</Text></View>
        <View style={queueStyle.heroCopy}>
          <Text style={queueStyle.heroEyebrow}>MOON STAFF · QUẦY PHA CHẾ</Text>
          <Text accessibilityRole="header" style={queueStyle.heroTitle}>Đơn cần pha chế</Text>
          <Text style={queueStyle.heroSubtitle}>Các món đã được xác nhận sẽ xuất hiện tại đây.</Text>
        </View>
        <Button secondary onPress={queue.refresh} disabled={queue.pending}>Làm mới</Button>
      </View>
      <View style={queueStyle.metrics}>
        <View style={queueStyle.metric}><Text style={queueStyle.metricValue}>{bills.filter((bill) => bill.items.some((item) => item.status === 'PENDING')).length}</Text>
          <Text style={queueStyle.metricLabel}>Chờ nhận</Text></View>
        <View style={queueStyle.metricDivider} />
        <View style={queueStyle.metric}><Text style={queueStyle.metricValue}>{bills.filter((bill) => bill.items.some((item) => item.status === 'PREPARING')).length}</Text>
          <Text style={queueStyle.metricLabel}>Đang pha</Text></View>
        <View style={queueStyle.connection}><StatusPill tone={connected ? 'good' : 'neutral'}>{connected ? 'Trực tuyến' : 'Đang kết nối'}</StatusPill></View>
      </View>
    </View>
    <ActionNotice action={action} />
    <LoadState resource={queue} empty="Chưa có món cần pha chế." />
    {queue.data && !bills.length && rows(queue.data).length > 0 && <Body>Chưa có món cần pha chế.</Body>}
    {bills.map((bill) => {
      const id = orderId(bill);
      const key = bill.source + '-' + id;
      const workingItems = bill.items.filter(canWork);
      const awaiting = workingItems.filter((item) => item.status === 'PENDING').length;
      const preparing = workingItems.filter((item) => item.status === 'PREPARING').length;
      return <Card key={key}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: open === key }}
          onPress={() => setOpen(open === key ? null : key)} style={({ pressed }) => [queueStyle.summary, pressed && queueStyle.pressed]}>
          <Label>Đơn #{id}{bill.bookingTime ? ' · Giờ hẹn ' + bookingTime(bill.bookingTime) : ''}</Label>
          <Heading>{bill.orderType === 'TAKEAWAY' ? 'Mang về' : bill.tableName || 'Tại bàn'}</Heading>
          {!!bill.areaName && bill.orderType !== 'TAKEAWAY' && <Body>{bill.areaName}</Body>}
          <View style={queueStyle.tags}>
            {awaiting > 0 && <StatusPill tone="warning">{awaiting} chờ nhận</StatusPill>}
            {preparing > 0 && <StatusPill tone="info">{preparing} đang pha</StatusPill>}
            {awaiting === 0 && preparing === 0 && <StatusPill tone="good">Chờ giao</StatusPill>}
            <Label>{open === key ? 'Thu gọn' : 'Xem món'}</Label>
          </View>
        </Pressable>
        {open === key && <Scene>
          {workingItems.map((item) => {
            const source = activeSource(item.source ?? bill.source);
            const itemKey = itemId(item);
            return <Card key={source + '-' + itemKey}>
              <Heading>{item.quantity} × {item.productName}</Heading>
              <Label>{item.sizeName ?? 'Tiêu chuẩn'} · {itemStatuses[item.status] ?? item.status}</Label>
              {item.note && <Body>{item.note}</Body>}
              {item.toppings?.length > 0 && <Body>{item.toppings.map((row) => row.quantity + ' × ' + row.toppingName).join(' · ')}</Body>}
              {item.comboItems?.map((part) => <Choice key={part.comboItemId ?? part.id}
                selected={Boolean(part.isCompleted)} disabled={!canPrepare || !source || item.status !== 'PREPARING' || action.pending}
                onPress={() => action.run(() => put(`/items/${itemKey}/combo-items/${part.comboItemId ?? part.id}/toggle`, source))}>
                {part.quantity} × {part.productName}
              </Choice>)}
              {canPrepare && source && canWork(item) && <Row>
                <Button disabled={action.pending} onPress={() => action.run(() =>
                  put(`/items/${itemKey}/${item.status === 'PENDING' ? 'start' : 'complete'}`, source),
                item.status === 'PENDING' ? 'Đã nhận món.' : 'Đã báo món chờ phục vụ.')}>
                  {item.status === 'PENDING' ? 'Bắt đầu pha' : 'Pha xong'}
                </Button>
                <Button secondary disabled={action.pending} onPress={() => setCancel({ itemKey, source, reason: '' })}>Hủy món</Button>
              </Row>}
            </Card>;
          })}
          {canPrepare && (awaiting > 0 || preparing > 0) && <Button disabled={action.pending} onPress={() => action.run(() =>
            put(`/orders/${id}/${awaiting > 0 ? 'confirm' : 'complete'}`, bill.source),
          awaiting > 0 ? 'Đã nhận làm đơn.' : 'Đã báo toàn bộ món chờ phục vụ.')}>
            {awaiting > 0 ? 'Nhận làm cả đơn' : 'Hoàn thành cả đơn'}
          </Button>}
        </Scene>}
      </Card>;
    })}
    {cancel && <Sheet title="Hủy món" onClose={() => setCancel(null)}>
      <Field text="Lý do hủy" value={cancel.reason} onChangeText={(reason) => setCancel({ ...cancel, reason })} maxLength={200} />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !cancel.reason.trim()} onPress={() => action.run(() =>
        put(`/items/${cancel.itemKey}/cancel`, cancel.source, { cancelReason: cancel.reason.trim() }),
      'Đã hủy món.', () => setCancel(null))}>Xác nhận hủy món</Button>
    </Sheet>}
  </Scene>;
}

export function BaristaStock({ api, profile, icon, canEditStock = profile.permissions?.includes('BARISTA_STOCK_UPDATE') }) {
  const [tab, setTab] = useState('products');
  const [search, setSearch] = useState('');
  const [stock, setStock] = useState(null);
  const isBarista = profile.roleName === 'BARISTA';
  const canViewMenu = profile.permissions?.includes('BARISTA_MENU_VIEW');
  const canViewProducts = profile.permissions?.some((permission) => ['PRODUCT_VIEW', 'PRODUCT_MANAGE', 'BARISTA_STOCK_UPDATE'].includes(permission));
  const canReadCatalog = !isBarista || canViewMenu || canViewProducts;
  const loadProductCatalog = isBarista && tab === 'products' && canViewProducts;
  const visibleControls = isBarista && !canViewMenu ? controls.slice(0, 1) : controls;
  const load = useCallback((signal) => !canReadCatalog ? Promise.resolve([]) : api(isBarista && !loadProductCatalog
    ? base + '/menu/' + tab + query({ baristaId: profile.id })
    : '/admin/products', { signal }), [api, tab, profile.id, isBarista, loadProductCatalog, canReadCatalog]);
  const products = useResource(load);
  const action = useAction(products.refresh);
  const canToggle = isBarista && profile.permissions?.includes('BARISTA_MENU_TOGGLE');
  return <Scene>
    <View style={queueStyle.stockHero}>
      <Text style={queueStyle.heroEyebrow}>QUẢN LÝ NGUYÊN LIỆU</Text>
      <Heading>Sản phẩm & tồn kho</Heading>
      <Body>Theo dõi tình trạng bán và cập nhật số lượng được cấp quyền.</Body>
    </View>
    {isBarista && <Tabs tabs={visibleControls} active={tab} onSelect={setTab} />}
    {isBarista && !canReadCatalog && <Notice>Chưa được cấp quyền xem danh sách sản phẩm. Hãy nhờ quản trị viên cấp quyền xem thực đơn hoặc xem tồn kho.</Notice>}
    {canReadCatalog && <Field text="Tìm theo tên" value={search} onChangeText={setSearch} />}
    {canReadCatalog && <LoadState resource={products} />}
    <ActionNotice action={action} />
    <View style={queueStyle.stockGrid}>{rows(products.data).filter((item) => String(item.name ?? item.productName).toLowerCase().includes(search.trim().toLowerCase())).map((item) => {
      const name = item.name ?? item.productName;
      const editStock = () => setStock({ id: item.id, name, value: String(item.stockQuantity ?? item.availableQuantity ?? 0),
        expected: item.stockQuantity ?? item.availableQuantity });
      const editable = tab === 'products' && canEditStock;
      return <Card key={item.id} onPress={editable ? editStock : undefined}
        label={editable ? `${name}, tồn kho ${item.stockQuantity ?? item.availableQuantity ?? 0}, chạm để sửa` : undefined}
        style={[queueStyle.stockCard, editable && queueStyle.stockCardInteractive]}>
      <CoffeeImage uri={item.imageUrl} fallback={icon} style={queueStyle.stockImage} />
      <Text numberOfLines={2} style={queueStyle.stockName}>{name}</Text>
      <Label>{item.isVisible === false ? 'Đang ẩn trên thực đơn' : item.isAvailable === false ? 'Tạm ngừng bán' : 'Đang bán'}</Label>
      {(item.stockQuantity ?? item.availableQuantity) != null && <Body>Tồn kho {item.stockQuantity ?? item.availableQuantity}</Body>}
      <View style={queueStyle.stockActions}>
        {canToggle && <Button secondary disabled={action.pending} onPress={() => action.run(() =>
          api(`${base}/menu/${tab}/${item.id}/toggle` + query({ baristaId: profile.id, isAvailable: item.isAvailable === false }), { method: 'PUT' }),
        'Đã cập nhật trạng thái bán.')}>{item.isAvailable === false ? 'Bật bán' : 'Ngừng bán'}</Button>}
        {editable && <Label>Chạm món để sửa tồn kho</Label>}
      </View>
      </Card>;
    })}</View>
    {stock && <Sheet title={stock.name} onClose={() => setStock(null)}>
      <Field text="Số lượng trong kho" value={stock.value} keyboardType="number-pad" maxLength={9}
        onChangeText={(value) => { if (/^\d*$/.test(value)) setStock({ ...stock, value }); }} />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !(stock.value === '0' || isPositiveWhole(stock.value))}
        onPress={() => action.run(() => api(`/admin/products/${stock.id}/stock`, {
          method: 'PATCH', body: { stockQuantity: Number(stock.value), expectedStockQuantity: stock.expected },
        }), 'Đã cập nhật tồn kho.', () => setStock(null))}>Lưu số lượng</Button>
    </Sheet>}
  </Scene>;
}

export default function BaristaDesk({ api, profile, token, icon }) {
  const canView = profile.permissions?.includes('BARISTA_QUEUE_VIEW');
  const canUseMenu = profile.roleName === 'BARISTA';
  const [tab, setTab] = useState(canView ? 'queue' : 'menu');
  const tabs = [...(canView ? [{ id: 'queue', label: 'Đơn cần pha' }] : []), ...(canUseMenu ? [{ id: 'menu', label: 'Thực đơn & kho' }] : [])];
  return <Scene>
    <Tabs tabs={tabs} active={tab} onSelect={setTab} />
    {tab === 'queue' && canView && <Queue api={api} profile={profile} token={token} />}
    {tab === 'menu' && canUseMenu && <BaristaStock api={api} profile={profile} icon={icon} />}
  </Scene>;
}

const queueStyle = StyleSheet.create({
  hero: { padding: 16, gap: 13, borderRadius: 22, backgroundColor: '#3b281e', borderWidth: 1, borderColor: '#5c4030' },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 11, flexWrap: 'wrap' },
  heroGlyph: { width: 44, height: 44, borderRadius: 15, backgroundColor: '#c99e60', alignItems: 'center', justifyContent: 'center' },
  heroGlyphText: { fontSize: 23 },
  heroCopy: { flex: 1, minWidth: 165, gap: 3 },
  heroEyebrow: { color: '#d5b27f', fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 1.35 },
  heroTitle: { color: '#fff7e9', fontSize: 19, lineHeight: 24, fontWeight: '800' },
  heroSubtitle: { color: '#e8d9c8', fontSize: 12, lineHeight: 17 },
  metrics: { flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: 1, borderTopColor: '#ffffff26', paddingTop: 12 },
  metric: { minWidth: 58, gap: 1 },
  metricValue: { color: '#f0ce91', fontSize: 21, lineHeight: 25, fontWeight: '800', fontVariant: ['tabular-nums'] },
  metricLabel: { color: '#e8d9c8', fontSize: 11, lineHeight: 15, fontWeight: '600' },
  metricDivider: { width: 1, height: 31, backgroundColor: '#ffffff30' },
  connection: { marginLeft: 'auto' },
  stockHero: { padding: 16, gap: 5, borderRadius: 21, backgroundColor: '#f1e1c9', borderWidth: 1, borderColor: '#e3ceb1' },
  stockGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 9 },
  stockCard: { flexBasis: '47%', flexGrow: 1, minWidth: 0, alignItems: 'center', gap: 7, paddingHorizontal: 10, paddingVertical: 12 },
  stockImage: { width: 58, height: 58, borderRadius: 29 },
  stockName: { minHeight: 36, color: '#312219', fontSize: 13, lineHeight: 18, fontWeight: '800', textAlign: 'center' },
  stockActions: { width: '100%', gap: 6 },
  stockCardInteractive: { borderColor: '#c99e60', borderWidth: 1 },
  summary: { gap: 5, paddingBottom: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
