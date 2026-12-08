import { useCallback, useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { bookingStatuses, bookingTime, itemStatuses, money, query, rows, tableStatuses, useAction, useResource } from './data.js';
import { useLiveEvents } from './live.js';
import { CoffeeImage, OrderComposer, useMenu } from './ordering.jsx';
import { activeSource, bookingSlot, isPaid, isPositiveWhole, orderId, orderLines, shopDate } from './orders.js';
import BookingSlotPicker from './BookingSlotPicker.jsx';
import { StaffPaymentActions } from './StaffPayments.jsx';
import { ActionNotice, BackButton, Body, Button, Card, Choice, colors, Field, Heading, Label, LoadState, Notice, Row, Scene, Sheet, StatusPill, useAndroidBack } from './ui.jsx';

const common = '/staff/common/activity';
const unservedStatuses = new Set(['AWAITING_CONFIRMATION', 'PENDING', 'PREPARING', 'COMPLETED']);
const mobileItemStatusLabels = {
  AWAITING_CONFIRMATION: 'Chờ phục vụ xác nhận', PENDING: 'Chờ pha chế', PREPARING: 'Đang pha chế',
  COMPLETED: 'Pha xong · Chờ bưng', SERVED: 'Đã bưng', CANCELLED: 'Đã hủy',
};
function countUnservedItems(table) {
  const bills = Array.isArray(table?.bills) ? table.bills : [];
  const items = bills.length
    ? bills.flatMap((bill) => Array.isArray(bill.items) ? bill.items : [])
    : Array.isArray(table?.items) ? table.items : [];
  if (items.length) return items.filter((item) => unservedStatuses.has(String(item.status ?? '').toUpperCase())).length;
  const declared = Number(table?.unservedItemsCount);
  return Number.isFinite(declared) ? declared : 0;
}
const styles = StyleSheet.create({
  billHeader: { gap: 7, borderRadius: 10 },
  billCard: { gap: 9, padding: 12 },
  spread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 7 },
  billAmount: { color: colors.accent, fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  billProgress: { color: '#80552e', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  billLine: { paddingHorizontal: 10, paddingVertical: 9, gap: 5, backgroundColor: colors.background, borderRadius: 11 },
  billLineAmount: { color: colors.accent, fontSize: 13, lineHeight: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  itemActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  itemActionButton: { minHeight: 36, paddingHorizontal: 11, paddingVertical: 7 },
  lineName: { flexShrink: 1, color: colors.ink, fontSize: 15, lineHeight: 20, fontWeight: '700' },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  billDetails: { gap: 10, paddingTop: 12, borderTopColor: colors.border, borderTopWidth: 1 },
  comboParts: { gap: 5, paddingTop: 3, paddingLeft: 6 },
  sessionBillsHeader: { gap: 4, paddingTop: 5, paddingBottom: 2 },
  tableGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 10 },
  areaGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 10 },
  areaCard: { flexBasis: '46%', flexGrow: 1, minHeight: 170, overflow: 'hidden', padding: 0, gap: 0 },
  areaImageWrap: { width: '100%', aspectRatio: 2, overflow: 'hidden', backgroundColor: '#edddc5' },
  areaImage: { width: '100%', height: '100%' },
  areaImageShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(42, 27, 17, 0.12)' },
  areaInfo: { flex: 1, minHeight: 65, gap: 4, paddingHorizontal: 11, paddingVertical: 10 },
  areaTitle: { color: colors.ink, fontWeight: '800', fontSize: 15, lineHeight: 20 },
  areaMeta: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  areaAttention: { color: '#9a4d2f', fontSize: 12, lineHeight: 17, fontWeight: '700' },
  tableCell: { flexBasis: '46%', flexGrow: 1, justifyContent: 'center', alignItems: 'center', minHeight: 124, gap: 6, padding: 10 },
  callCell: { backgroundColor: '#fff2e0', borderColor: '#d6a879' },
  tableName: { color: colors.ink, fontWeight: '700', textAlign: 'center', fontSize: 16, lineHeight: 21 },
  glyph: { width: 53, height: 44, alignItems: 'center', justifyContent: 'center' },
  tableTop: { width: 25, height: 25, borderRadius: 13, borderWidth: 2, borderColor: '#a97a53', backgroundColor: '#c19770' },
  chair: { position: 'absolute', backgroundColor: '#e9cfab', borderRadius: 3 },
  north: { top: 0, width: 12, height: 6 },
  south: { bottom: 0, width: 12, height: 6 },
  west: { left: 1, width: 7, height: 13 },
  east: { right: 1, width: 7, height: 13 },
  tableHeader: { backgroundColor: '#edddc5', borderRadius: 16, padding: 12, gap: 6 },
  bookingFormContent: { width: '100%', maxWidth: 480, alignSelf: 'center', gap: 12 },
  bookingAreaGrid: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 9 },
  bookingAreaTile: { flexBasis: '47%', flexGrow: 1, minWidth: 0, minHeight: 142, overflow: 'hidden', borderWidth: 1,
    borderColor: colors.border, borderRadius: 14, backgroundColor: colors.surface },
  bookingAreaTileSelected: { borderColor: colors.accent, backgroundColor: '#f3e5ce' },
  bookingAreaPhoto: { width: '100%', aspectRatio: 2, overflow: 'hidden', backgroundColor: '#edddc5' },
  bookingAreaCopy: { flex: 1, minHeight: 55, justifyContent: 'center', gap: 3, paddingHorizontal: 9, paddingVertical: 8 },
  bookingAreaName: { color: colors.ink, fontSize: 13, lineHeight: 17, fontWeight: '800' },
  bookingAreaMeta: { color: colors.muted, fontSize: 11, lineHeight: 15 },
  bookingSteps: { flexDirection: 'row', gap: 6, padding: 5, borderRadius: 15, backgroundColor: '#f3e7d5' },
  bookingStep: { flex: 1, minWidth: 0, minHeight: 47, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    paddingHorizontal: 5, borderRadius: 11, borderWidth: 1, borderColor: 'transparent' },
  bookingStepActive: { backgroundColor: '#fffaf2', borderColor: '#dfc8a9' },
  bookingStepDone: { backgroundColor: '#ead8bb' },
  bookingStepNumber: { width: 21, height: 21, alignItems: 'center', justifyContent: 'center', borderRadius: 11, backgroundColor: '#e5d3b8' },
  bookingStepNumberActive: { backgroundColor: '#6c4328' },
  bookingStepNumberText: { color: '#67472c', fontSize: 11, lineHeight: 15, fontWeight: '900' },
  bookingStepNumberTextActive: { color: '#fffaf2' },
  bookingStepText: { flexShrink: 1, color: '#795f46', fontSize: 10, lineHeight: 13, fontWeight: '700' },
  bookingStepTextActive: { color: '#392719', fontWeight: '900' },
  bookingSectionTitle: { color: colors.ink, fontSize: 18, lineHeight: 23, fontWeight: '800' },
  bookingSectionHint: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  bookingCustomerCard: { gap: 10, padding: 12, backgroundColor: '#fff9ef', borderColor: '#e6d2b6' },
  bookingCustomerModes: { flexDirection: 'row', gap: 7 },
  bookingCustomerMode: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', minHeight: 42, paddingHorizontal: 8, borderRadius: 12, borderWidth: 1, borderColor: '#e4d4bf', backgroundColor: '#fffdf9' },
  bookingCustomerModeActive: { borderColor: '#b78850', backgroundColor: '#f1e2ca' },
  bookingCustomerModeText: { color: '#745b47', fontSize: 12, fontWeight: '700', textAlign: 'center' },
  bookingCustomerModeTextActive: { color: '#56371f', fontWeight: '900' },
  bookingSelectedCustomer: { gap: 5, padding: 12, borderRadius: 13, backgroundColor: '#edf4ed', borderColor: '#c9dfcd', borderWidth: 1 },
  bookingSelectedName: { color: '#294c3b', fontSize: 15, fontWeight: '800' },
  bookingSelectedMeta: { color: '#4e6c59', fontSize: 12 },
});

const tableTones = { EMPTY: 'good', OCCUPIED: 'warning', PAYMENT_REQUESTED: 'danger', RESERVED: 'info' };

function TableGlyph() {
  return <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.glyph}>
    <View style={[styles.chair, styles.north]} /><View style={[styles.chair, styles.south]} />
    <View style={[styles.chair, styles.west]} /><View style={[styles.chair, styles.east]} />
    <View style={styles.tableTop} />
  </View>;
}

function AreaCard({ name, tables, imageUrl, attention, fallback, onPress }) {
  return <Card onPress={onPress} label={`${name}, ${tables.length} bàn${attention ? `, ${attention}` : ''}`}
    style={styles.areaCard}>
    <View style={styles.areaImageWrap}>
      <CoffeeImage uri={imageUrl} fallback={fallback} style={styles.areaImage} />
      <View pointerEvents="none" style={styles.areaImageShade} />
    </View>
    <View style={styles.areaInfo}>
      <Text numberOfLines={2} style={styles.areaTitle}>{name}</Text>
      <Text style={styles.areaMeta}>{tables.length} bàn</Text>
      {!!attention && <Text numberOfLines={2} style={styles.areaAttention}>{attention}</Text>}
    </View>
  </Card>;
}

function isWaiterOrCashier(profile) {
  return ['WAITER', 'CASHIER'].includes(profile?.roleName);
}

function canManageTables(profile) {
  return ['ADMIN', 'OWNER', 'MANAGER'].includes(profile?.roleName);
}

function hasPermission(profile, code) {
  return (profile?.permissions ?? []).some((permission) =>
    (typeof permission === 'string' ? permission : permission?.permissionCode) === code);
}

function canCreateCustomer(profile) {
  return ['ADMIN', 'OWNER', 'MANAGER', 'WAITER', 'CASHIER'].includes(profile?.roleName) && hasPermission(profile, 'USER_CREATE');
}

function CustomerPicker({ api, profile, value, onChange, allowClear = true, purpose }) {
  const booking = purpose === 'booking';
  const [keyword, setKeyword] = useState('');
  const [matches, setMatches] = useState([]);
  const [creating, setCreating] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [searched, setSearched] = useState(false);
  const [draft, setDraft] = useState({ fullName: '', email: '', phone: '' });
  const [method, setMethod] = useState('search');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const mayCreate = canCreateCustomer(profile);

  if (!booking && !isWaiterOrCashier(profile) && !canManageTables(profile)) return null;

  const search = async () => {
    const text = keyword.trim();
    const normalized = text.replace(/[ .-]/g, '');
    if (booking && !/^(\+?84|0)[0-9]{8,10}$/.test(normalized)) return setError('Nhập số điện thoại hợp lệ để tìm tài khoản khách.');
    if (!booking && text.length < 2) return setError('Nhập ít nhất 2 ký tự email hoặc số điện thoại để tìm khách.');
    setPending(true); setError(''); setSearched(true);
    try {
      const result = await api('/public/orders/customers/search' + query({ keyword: booking ? normalized : text }));
      setMatches(rows(result));
    } catch (reason) {
      setError(reason?.message || 'Không tìm được tài khoản khách hàng.');
    } finally { setPending(false); }
  };

  const create = async () => {
    const fullName = draft.fullName.trim();
    const email = draft.email.trim().toLowerCase();
    const phone = draft.phone.trim();
    if (!fullName) return setError('Vui lòng nhập tên khách hàng.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Email chưa đúng định dạng.');
    if (booking && !phone) return setError('Nhập số điện thoại để tạo tài khoản khách.');
    if (phone && !/^(\+?84|0)[0-9]{8,10}$/.test(phone.replace(/[ .-]/g, ''))) return setError('Số điện thoại chưa đúng định dạng.');
    setPending(true); setError('');
    try {
      const response = await api('/staff/users', { method: 'POST', body: { fullName, email, phone: phone || null } });
      const created = response?.data?.data ?? response?.data ?? response;
      if (!created?.id) throw new Error('Máy chủ chưa trả về tài khoản khách vừa tạo.');
      await onChange(created);
      setDraft({ fullName: '', email: '', phone: '' }); setCreating(false); setChoosing(false); setMatches([]); setKeyword('');
    } catch (reason) {
      setError(reason?.message || 'Không tạo được tài khoản khách hàng.');
    } finally { setPending(false); }
  };

  if (booking) return <Card style={styles.bookingCustomerCard}>
    <View>
      <Heading>Thông tin khách đặt bàn</Heading>
      <Text style={styles.bookingSectionHint}>Tìm tài khoản bằng số điện thoại hoặc tạo tài khoản khách mới.</Text>
    </View>
    {value && !choosing ? <View style={styles.bookingSelectedCustomer}>
      <Text style={styles.bookingSelectedName}>{value.fullName ?? value.name ?? 'Khách hàng'}</Text>
      {!!value.phone && <Text style={styles.bookingSelectedMeta}>{value.phone}</Text>}
      {!!value.email && <Text style={styles.bookingSelectedMeta}>{value.email}</Text>}
      <Button secondary disabled={pending} onPress={() => { setChoosing(true); setMethod('search'); setMatches([]); setKeyword(''); setSearched(false); setError(''); }}>Đổi khách hàng</Button>
    </View> : <>
      {value && choosing && <Button secondary disabled={pending} onPress={() => setChoosing(false)}>Giữ khách hiện tại</Button>}
      <View style={styles.bookingCustomerModes}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: method === 'search' }}
          style={[styles.bookingCustomerMode, method === 'search' && styles.bookingCustomerModeActive]}
          onPress={() => { setMethod('search'); setError(''); }}>
          <Text style={[styles.bookingCustomerModeText, method === 'search' && styles.bookingCustomerModeTextActive]}>① Tìm theo số điện thoại</Text>
        </Pressable>
        {mayCreate && <Pressable accessibilityRole="button" accessibilityState={{ selected: method === 'create' }}
          style={[styles.bookingCustomerMode, method === 'create' && styles.bookingCustomerModeActive]}
          onPress={() => { setMethod('create'); setCreating(true); setError(''); }}>
          <Text style={[styles.bookingCustomerModeText, method === 'create' && styles.bookingCustomerModeTextActive]}>＋ Tạo khách mới</Text>
        </Pressable>}
      </View>
      {method === 'search' && <>
        <Field text="Số điện thoại khách hàng" value={keyword} keyboardType="phone-pad" maxLength={15}
          onChangeText={(text) => { setKeyword(text); setMatches([]); setSearched(false); setError(''); }} />
        <Button disabled={pending || !keyword.trim()} onPress={search}>{pending ? 'Đang tìm…' : 'Tìm tài khoản khách'}</Button>
        {matches.map((entry) => <Button key={entry.id} secondary disabled={pending} onPress={async () => {
          setPending(true); setError('');
          try { await onChange(entry); setMatches([]); setKeyword(''); setChoosing(false); }
          catch (reason) { setError(reason?.message || 'Không gắn được khách hàng.'); }
          finally { setPending(false); }
        }}>{entry.fullName ?? entry.name ?? 'Khách hàng'}{entry.phone ? ' · ' + entry.phone : ''}</Button>)}
        {searched && matches.length === 0 && !pending && !error && <Body>
          {mayCreate ? 'Chưa tìm thấy tài khoản. Bạn có thể chuyển sang “Tạo khách mới”.' : 'Chưa tìm thấy tài khoản có số điện thoại này. Tài khoản của bạn chưa được cấp quyền tạo khách mới.'}
        </Body>}
      </>}
      {method === 'create' && <>
        <Field text="Họ và tên" value={draft.fullName} maxLength={100}
          onChangeText={(fullName) => setDraft((current) => ({ ...current, fullName }))} />
        <Field text="Số điện thoại" value={draft.phone} keyboardType="phone-pad" maxLength={15}
          onChangeText={(phone) => setDraft((current) => ({ ...current, phone }))} />
        <Field text="Email tài khoản" value={draft.email} keyboardType="email-address" autoCapitalize="none" maxLength={100}
          onChangeText={(email) => setDraft((current) => ({ ...current, email }))} />
        <Text style={styles.bookingSectionHint}>Email được dùng để tạo tài khoản khách.</Text>
        <Button disabled={pending || !draft.fullName.trim() || !draft.email.trim()} onPress={create}>
          {pending ? 'Đang tạo tài khoản…' : 'Tạo tài khoản và chọn khách'}</Button>
      </>}
    </>}
    {!!error && <Notice>{error}</Notice>}
  </Card>;

  return <View style={styles.billDetails}>
    <View style={styles.spread}><Label>Khách hàng</Label>
      {!!value && allowClear && <Button secondary disabled={pending} onPress={() => { onChange(null); setChoosing(false); setMatches([]); setError(''); }}>Bỏ chọn</Button>}
    </View>
    {value && !choosing ? <Card>
      <Heading>{value.fullName ?? value.name ?? 'Khách hàng'}</Heading>
      {!!value.email && <Body>{value.email}</Body>}{!!value.phone && <Body>{value.phone}</Body>}
      <Button secondary disabled={pending} onPress={() => { setChoosing(true); setMatches([]); setKeyword(''); setSearched(false); setError(''); }}>Đổi khách</Button>
    </Card> : <>
      {value && choosing && <Button secondary disabled={pending} onPress={() => setChoosing(false)}>Giữ khách hiện tại</Button>}
      <Field text="Tìm tài khoản bằng email hoặc số điện thoại" value={keyword} autoCapitalize="none"
        keyboardType="email-address" onChangeText={(text) => { setKeyword(text); setMatches([]); setSearched(false); setError(''); }} />
      <Row><Button secondary disabled={pending || keyword.trim().length < 2} onPress={search}>{pending ? 'Đang tìm…' : 'Tìm khách'}</Button>
        {mayCreate && <Button secondary disabled={pending} onPress={() => { setCreating((shown) => !shown); setError(''); }}>
          {creating ? 'Đóng tạo khách' : 'Tạo khách mới'}</Button>}</Row>
      {matches.map((entry) => <Button key={entry.id} secondary disabled={pending} onPress={async () => {
        setPending(true); setError('');
        try { await onChange(entry); setMatches([]); setKeyword(''); setChoosing(false); }
        catch (reason) { setError(reason?.message || 'Không gắn được khách hàng.'); }
        finally { setPending(false); }
      }}>{entry.fullName ?? entry.name ?? entry.email}{entry.phone ? ' · ' + entry.phone : ''}</Button>)}
      {searched && matches.length === 0 && !pending && !error && <Body>Chưa tìm thấy tài khoản phù hợp.</Body>}
      {creating && <>
        <Field text="Tên khách hàng" value={draft.fullName} maxLength={100}
          onChangeText={(fullName) => setDraft((current) => ({ ...current, fullName }))} />
        <Field text="Email" value={draft.email} keyboardType="email-address" autoCapitalize="none" maxLength={100}
          onChangeText={(email) => setDraft((current) => ({ ...current, email }))} />
        <Field text="Số điện thoại (không bắt buộc)" value={draft.phone} keyboardType="phone-pad" maxLength={20}
          onChangeText={(phone) => setDraft((current) => ({ ...current, phone }))} />
        <Button disabled={pending || !draft.fullName.trim() || !draft.email.trim()} onPress={create}>
          {pending ? 'Đang tạo…' : 'Tạo tài khoản khách'}</Button>
      </>}
    </>}
    {!!error && <Notice>{error}</Notice>}
  </View>;
}

function VoucherPicker({ api, customerId, value, onChange }) {
  const [options, setOptions] = useState(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const open = async () => {
    setPending(true); setError('');
    try { setOptions(rows(await api(common + '/vouchers' + query({ customerId })))); }
    catch (reason) { setError(reason?.message || 'Không tải được voucher.'); }
    finally { setPending(false); }
  };
  return <>
    <View style={styles.spread}>
      <Label>{value ? `Voucher ${value}` : 'Chưa áp dụng voucher'}</Label>
      <Row><Button secondary disabled={pending} onPress={open}>{pending ? 'Đang tải…' : 'Chọn voucher'}</Button>
        {!!value && <Button secondary onPress={() => onChange('')}>Bỏ voucher</Button>}</Row>
    </View>
    {!!error && <Notice>{error}</Notice>}
    {options && <Sheet title="Chọn voucher" onClose={() => setOptions(null)}>
      {options.length === 0 && <Body>Không có voucher phù hợp với khách và đơn này.</Body>}
      {options.map((entry) => {
        const unavailable = entry.expired || entry.remainingUses === 0;
        return <Button key={entry.code} secondary disabled={unavailable} onPress={() => {
          onChange(entry.code); setOptions(null);
        }}>{entry.code}{entry.description ? ' · ' + entry.description : ''}{entry.expired ? ' · Hết hạn' : entry.remainingUses === 0 ? ' · Hết lượt' : ''}</Button>;
      })}
    </Sheet>}
  </>;
}

function Bill({ bill, action, api, profile, waiter, tableId, refresh, takeaway = false, extra }) {
  const [open, setOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [editingQuantity, setEditingQuantity] = useState('1');
  const [editingNote, setEditingNote] = useState('');
  const [cancelingItem, setCancelingItem] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const items = bill.items ?? [];
  const unservedItems = items.filter((item) => unservedStatuses.has(String(item.status ?? '').toUpperCase()));
  const progress = [
    ['AWAITING_CONFIRMATION', 'Chờ nhận'], ['PENDING', 'Chờ pha'],
    ['PREPARING', 'Đang pha'], ['COMPLETED', 'Chờ bưng'],
  ].map(([status, label]) => {
    const count = unservedItems.filter((item) => String(item.status ?? '').toUpperCase() === status).length;
    return count ? `${label} ${count}` : null;
  }).filter(Boolean).join(' · ');
  const pending = items.filter((item) => String(item.status).toUpperCase() === 'AWAITING_CONFIRMATION' && (item.itemId ?? item.id));
  const paid = isPaid(bill);
  const staffId = profile?.id;
  const source = activeSource(bill.source);
  const billId = orderId(bill);
  const canServe = waiter || ['ADMIN', 'MANAGER', 'OWNER'].includes(profile.roleName);
  const canManageProduction = ['ADMIN', 'MANAGER', 'OWNER'].includes(profile.roleName);
  // Takeaway fulfillment requires a fully PAID bill; PAID_ADVANCE is not enough.
  const canDeliver = canServe && takeaway && bill.paymentStatus === 'PAID'
    && items.some((item) => item.status === 'COMPLETED')
    && items.every(({ status }) => ['COMPLETED', 'SERVED', 'CANCELLED'].includes(status));
  const workflowStage = ['AWAITING_CONFIRMATION', 'PENDING', 'PREPARING', 'COMPLETED'].find((status) =>
    items.some((item) => String(item.status).toUpperCase() === status && !item.readOnly && (item.itemId ?? item.id) != null)
      && (status !== 'AWAITING_CONFIRMATION' || !takeaway)
      && (!['PENDING', 'PREPARING'].includes(status) || canManageProduction && (!takeaway || bill.paymentStatus === 'PAID'))
      && (status !== 'COMPLETED' || (takeaway ? canDeliver : canServe)));
  const workflowItems = workflowStage ? items.filter((item) => String(item.status).toUpperCase() === workflowStage
    && !item.readOnly && (item.itemId ?? item.id) != null) : [];
  const updateOne = (item, status) => {
    const id = item.itemId ?? item.id;
    const itemSource = activeSource(item.source ?? bill.source);
    if (!id || !itemSource || !billId) return;
    if (status === 'AWAITING_CONFIRMATION') return api(common + '/orders/' + billId + '/confirm-items', {
      method: 'PUT', body: { source: itemSource, itemIds: [id] },
    });
    if (status === 'PENDING' || status === 'PREPARING') return api('/staff/bartender/items/' + id + '/' +
      (status === 'PENDING' ? 'start' : 'complete') + query({ baristaId: staffId, source: itemSource }), { method: 'PUT' });
    if (status === 'COMPLETED' && !takeaway) return api('/staff/waiter/items/' + id + '/serve' +
      query({ waiterId: staffId, source: itemSource }), { method: 'PUT' });
  };
  const updateStage = () => action.run(async () => {
    if (!source || !billId || !workflowStage || !workflowItems.length) return;
    if (workflowStage === 'AWAITING_CONFIRMATION') return api(common + '/orders/' + billId + '/confirm-items', {
      method: 'PUT', body: { source, itemIds: workflowItems.map((item) => item.itemId ?? item.id) },
    });
    if (workflowStage === 'PENDING') return api('/staff/bartender/orders/' + billId + '/confirm' +
      query({ baristaId: staffId, source }), { method: 'PUT' });
    if (workflowStage === 'PREPARING') return api('/staff/bartender/orders/' + billId + '/complete' +
      query({ baristaId: staffId, source }), { method: 'PUT' });
    if (takeaway) return api(common + '/orders/' + billId + '/complete-takeaway' + query({ source }), { method: 'PUT' });
    try {
      for (const item of workflowItems) {
        const itemSource = activeSource(item.source ?? source);
        await api('/staff/waiter/items/' + (item.itemId ?? item.id) + '/serve' +
          query({ waiterId: staffId, source: itemSource }), { method: 'PUT' });
      }
    } catch (error) {
      await refresh?.();
      throw error;
    }
  }, workflowStage === 'AWAITING_CONFIRMATION' ? 'Đã gửi món đến quầy pha chế.'
    : workflowStage === 'PENDING' ? 'Đã nhận làm các món trong đơn.'
      : workflowStage === 'PREPARING' ? 'Đã hoàn thành các món đang pha.'
        : takeaway ? 'Đã giao đơn mang về.' : 'Đã xác nhận giao các món trong đơn.');
  return <Card style={styles.billCard}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)}
      style={({ pressed }) => [styles.billHeader, pressed && styles.pressed]}>
      <View style={styles.spread}><Heading>{paid ? 'Hóa đơn' : 'Đơn'} #{billId}</Heading>
        <Text style={styles.billAmount}>{money(bill.finalAmount ?? bill.totalAmount)}</Text>
      </View>
      <View style={styles.spread}>
        <StatusPill tone={paid ? 'good' : 'warning'}>{paid ? 'Đã thanh toán' : 'Chờ thanh toán'}
          {bill.paymentMethod ? ' · ' + ({ PAYPAL: 'PayPal', CASH: 'Tiền mặt' }[bill.paymentMethod] || bill.paymentMethod) : ''}</StatusPill>
        <Label>{items.length} món · {open ? 'Thu gọn' : 'Xem món'}</Label>
      </View>
      {!!progress && <Text style={styles.billProgress}>{progress}</Text>}
      {takeaway && !!bill.customerName && <Body>{bill.customerName}</Body>}
    </Pressable>
    {open && <View style={styles.billDetails}>
    {items.map((item, index) => {
      const itemSource = item.source || bill.source;
      const status = String(item.status ?? '').toUpperCase();
      const canEditItem = !item.readOnly && !paid && !bill.cashRequested && !bill.paypalPending && ['AWAITING_CONFIRMATION', 'PENDING'].includes(status)
        && (item.itemId ?? item.id) != null && itemSource;
      const itemCanAdvance = !item.readOnly && (item.itemId ?? item.id) != null && activeSource(itemSource) && (status === 'AWAITING_CONFIRMATION' && canServe && !takeaway
        || ['PENDING', 'PREPARING'].includes(status) && canManageProduction && (!takeaway || bill.paymentStatus === 'PAID')
        || status === 'COMPLETED' && canServe && !takeaway);
      const itemActionLabel = { AWAITING_CONFIRMATION: 'Xác nhận món', PENDING: 'Bắt đầu pha', PREPARING: 'Làm xong', COMPLETED: 'Đã bưng' }[status];
      return <View
        key={itemSource + '-' + (item.itemId ?? index)}
        style={styles.billLine}
      >
      <Pressable
        accessibilityRole={canEditItem ? 'button' : undefined}
        accessibilityLabel={canEditItem ? `Sửa món ${item.productName ?? ''}, số lượng ${item.quantity ?? 1}, ghi chú` : undefined}
        disabled={!canEditItem || action.pending}
        onPress={() => {
          setEditingItem({ ...item, source: itemSource });
          setEditingQuantity(String(item.quantity ?? 1));
          setEditingNote(item.note ?? '');
        }}
        style={({ pressed }) => [canEditItem && { borderRadius: 9, borderWidth: 1, borderColor: colors.border }, pressed && canEditItem && styles.pressed]}
      >
        <View style={styles.spread}>
          <Text style={styles.lineName}>{item.quantity} × {item.productName}</Text>
          <Text style={styles.billLineAmount}>{money(item.subTotal ?? Number(item.price ?? 0) * Number(item.quantity ?? 1))}</Text>
        </View>
        <View style={styles.spread}>
          <StatusPill tone={status === 'COMPLETED' ? 'info' : status === 'SERVED' ? 'good' : 'neutral'}>
            {mobileItemStatusLabels[status] ?? itemStatuses[item.status] ?? item.status}
          </StatusPill>
          {!!item.sizeName && <Label>{item.sizeName}</Label>}
        </View>
        {!!item.note && <Body>{item.note}</Body>}
      </Pressable>
      {item.toppings?.length > 0 && <Body>{item.toppings.map((topping) =>
        `+ ${topping.toppingName} × ${topping.quantity ?? 1}`).join(' · ')}</Body>}
      {item.comboItems?.length > 0 && <View style={styles.comboParts}>
        {item.comboItems.map((part, partIndex) => {
          const label = `${part.quantity ?? 1} × ${part.productName ?? 'Món trong combo'}${part.sizeName ? ' · ' + part.sizeName : ''}`;
          const partId = part.comboItemId;
          const canTogglePart = canManageProduction && status === 'PREPARING' && partId != null;
          return canTogglePart ? <Choice key={partId} selected={Boolean(part.isCompleted)}
            disabled={action.pending} onPress={() => action.run(() => api('/staff/bartender/items/' + (item.itemId ?? item.id) +
              '/combo-items/' + partId + '/toggle' + query({ baristaId: staffId, source: itemSource }), { method: 'PUT' }),
            'Đã cập nhật trạng thái món trong combo.')}>{label}</Choice>
            : <Label key={partId ?? partIndex}>{part.isCompleted ? '✓ ' : '· '}{label}</Label>;
        })}
      </View>}
      {(itemCanAdvance || canEditItem) && <View style={styles.itemActions}>
        {itemCanAdvance && itemActionLabel && <Button secondary style={styles.itemActionButton} disabled={action.pending} onPress={() => action.run(
          () => updateOne(item, status), status === 'AWAITING_CONFIRMATION' ? 'Đã gửi món đến quầy pha chế.'
            : status === 'PENDING' ? 'Đã nhận pha món.' : status === 'PREPARING' ? 'Món đã pha xong.' : 'Đã giao món.',
        )}>{action.pending ? 'Đang cập nhật…' : itemActionLabel}</Button>}
        {canEditItem && <Button secondary style={styles.itemActionButton} disabled={action.pending} onPress={() => {
          setEditingItem({ ...item, source: itemSource });
          setEditingQuantity(String(item.quantity ?? 1));
          setEditingNote(item.note ?? '');
        }}>Sửa món</Button>}
        {canEditItem && <Button secondary style={styles.itemActionButton} disabled={action.pending} onPress={() => {
          setCancelingItem({ ...item, source: itemSource }); setCancelReason('');
        }}>Hủy món</Button>}
      </View>}
      </View>;
    })}
    {!paid && takeaway && source && (bill.confirmationRequired === true || pending.length > 0) && <Button disabled={action.pending}
      onPress={() => action.run(() => api(common + '/orders/' + billId + '/confirm-takeaway' + query({ source }), { method: 'PUT' }),
        'Đã xác nhận đơn mang về.')}>Xác nhận đơn mang về</Button>}
    {workflowStage && workflowItems.length > 0 && source && billId && <Button disabled={action.pending} onPress={updateStage}>
      {action.pending ? 'Đang cập nhật…' : workflowStage === 'AWAITING_CONFIRMATION' ? `Xác nhận ${workflowItems.length} món`
        : workflowStage === 'PENDING' ? 'Bắt đầu pha cả bill'
          : workflowStage === 'PREPARING' ? 'Làm xong cả bill'
            : takeaway ? 'Đã giao cả đơn' : `Đã bưng ${workflowItems.length} món`}
    </Button>}
    {editingItem && <Sheet title={'Sửa món · ' + (editingItem.productName ?? editingItem.name ?? '')}
      onClose={() => { if (!action.pending) setEditingItem(null); }}>
      <Field text="Số lượng" keyboardType="number-pad" maxLength={2} value={editingQuantity}
        error={!/^([1-9]|[1-9]\d)$/.test(editingQuantity) ? 'Số lượng phải từ 1 đến 99.' : null}
        onChangeText={(value) => { if (/^\d{0,2}$/.test(value)) setEditingQuantity(value); }} />
      <Field text="Ghi chú pha chế" value={editingNote} onChangeText={setEditingNote} maxLength={255}
        placeholder="Ví dụ: ít đá, ít ngọt" />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !/^([1-9]|[1-9]\d)$/.test(editingQuantity)} onPress={() => action.run(() => api(
        common + '/items/' + (editingItem.itemId ?? editingItem.id) + query({ source: editingItem.source }),
        { method: 'PATCH', body: { quantity: Number(editingQuantity), note: editingNote.trim() || null } },
      ), 'Đã cập nhật món.', () => setEditingItem(null))}>Lưu thay đổi</Button>
    </Sheet>}
    {cancelingItem && <Sheet title="Hủy món đã gọi" onClose={() => { if (!action.pending) setCancelingItem(null); }}>
      <Body>{cancelingItem.productName ?? cancelingItem.name ?? 'Món trong đơn'} · {cancelingItem.quantity ?? 1} phần</Body>
      <Field text="Lý do hủy (sẽ thông báo cho khách)" value={cancelReason} onChangeText={setCancelReason} maxLength={200} multiline />
      <ActionNotice action={action} />
      <Button disabled={action.pending || !cancelReason.trim()} onPress={() => action.run(() => api(
        common + '/items/' + (cancelingItem.itemId ?? cancelingItem.id) + query({ source: cancelingItem.source, reason: cancelReason.trim() }),
        { method: 'DELETE' },
      ), 'Đã hủy món và gửi lý do.', () => setCancelingItem(null))}>Xác nhận hủy món</Button>
    </Sheet>}
    <StaffPaymentActions bill={bill} api={api} profile={profile} tableId={tableId} waiter={waiter} refresh={refresh} />
    {extra}
    </View>}
  </Card>;
}

function TableDetail({ api, profile, tableId, waiter, onBack, tableMap, onTransfer, token, icon, pendingCall, refreshCalls, onCartDockChange }) {
  const staffId = profile.id;
  const cashier = profile.roleName === 'CASHIER';
  const tableManager = canManageTables(profile);
  const [menuOpen, setMenuOpen] = useState(false);
  const [draft, setDraft] = useState([]);
  const [customerAccount, setCustomerAccount] = useState(null);
  const [voucherCode, setVoucherCode] = useState('');
  const [transferring, setTransferring] = useState(false);
  const menu = useMenu(api);
  const load = useCallback((signal) => api(cashier ? `/staff/cashier/tables/${tableId}/order?cashierId=${staffId}`
    : `/staff/waiter/tables/${tableId}?waiterId=${staffId}`, { signal }), [api, staffId, tableId, cashier]);
  const table = useResource(load);
  useLiveEvents([`/topic/table/${tableId}`, '/topic/waiters', '/topic/cashiers'], token, () => void table.refresh());
  const action = useAction(table.refresh);
  const detail = table.data;
  const status = detail?.tableStatus ?? detail?.status;
  const sessionBills = detail?.bills ?? detail?.sessionBills ?? [];
  const unservedCount = countUnservedItems(detail);
  useEffect(() => {
    if (!detail) return;
    setCustomerAccount(detail.customerId ? {
      id: detail.customerId, fullName: detail.customerName, email: detail.customerEmail, phone: detail.customerPhone,
    } : null);
  }, [detail?.customerId, detail?.customerName, detail?.customerEmail, detail?.customerPhone]);
  const selectCustomer = async (entry) => {
    if (!entry) {
      setCustomerAccount(null); setVoucherCode(''); return;
    }
    if (status !== 'EMPTY' && Number(detail?.customerId) !== Number(entry.id)) {
      const saved = await action.run(() => api(common + '/tables/' + tableId + '/assign-customer' + query({ customerId: entry.id }), { method: 'PUT' }),
        'Đã gắn khách vào các hóa đơn chưa thanh toán.');
      if (!saved) throw new Error(action.error || 'Không gắn được khách hàng vào bàn.');
    }
    setCustomerAccount(entry); setVoucherCode('');
  };
  return <Scene>
    <Row><BackButton label="Danh sách bàn" onPress={onBack} />
      {detail && <Button secondary onPress={table.refresh} disabled={table.pending || action.pending}>Cập nhật</Button>}
    </Row>
    <LoadState resource={table} />
    {detail && <>
      <View style={styles.tableHeader}>
        <Label>{detail.areaName}</Label>
        <View style={styles.spread}><Heading>{detail.tableName}</Heading>
          <StatusPill tone={tableTones[status]}>{tableStatuses[status] ?? status}</StatusPill></View>
        {detail.customerName && <Body>Khách đang ngồi · {detail.customerName}</Body>}
      </View>
      <ActionNotice action={action} />
      {((isWaiterOrCashier(profile) && !['RESERVED', 'OUT_OF_SERVICE', 'PAYMENT_REQUESTED'].includes(status))
        || (tableManager && status === 'OCCUPIED' && sessionBills.some((bill) => !isPaid(bill)))) && <CustomerPicker api={api} profile={profile}
        value={customerAccount} allowClear={isWaiterOrCashier(profile) && status === 'EMPTY'} onChange={selectCustomer} />}
      {status === 'OCCUPIED' && !cashier && <Button secondary onPress={() => setTransferring(true)}>Chuyển bàn</Button>}
      {transferring && <Sheet title="Chuyển sang bàn trống" onClose={() => setTransferring(false)}>
        <ActionNotice action={action} />
        {Object.entries(tableMap ?? {}).map(([areaName, tables]) => {
          const free = tables.filter((entry) => entry.status === 'EMPTY' && entry.id !== tableId);
          return free.length > 0 && <View key={areaName} style={styles.billDetails}>
            <Label>{areaName}</Label>
            {free.map((entry) => <Button secondary key={entry.id} disabled={action.pending} onPress={() => action.run(() =>
              api(`/staff/waiter/tables/${tableId}/transfer/${entry.id}?waiterId=${staffId}`, { method: 'PUT' }),
              'Đã chuyển bàn.', () => onTransfer(areaName, entry.id))}>{entry.tableName ?? entry.name}</Button>)}
          </View>;
        })}
        {!Object.values(tableMap ?? {}).some((tables) => tables.some((entry) => entry.status === 'EMPTY' && entry.id !== tableId))
          && <Body>Hiện chưa có bàn trống để chuyển.</Body>}
      </Sheet>}
      {pendingCall && <Card>
        <Body>{pendingCall.message}</Body>
        <Button secondary disabled={action.pending} onPress={() => action.run(async () => {
          await api(common + '/tables/' + tableId + '/acknowledge-call', { method: 'POST' });
          await refreshCalls();
        }, 'Đã báo nhân viên đang đến bàn.')}>Nhận yêu cầu gọi phục vụ</Button>
      </Card>}
      {!['RESERVED', 'OUT_OF_SERVICE', 'PAYMENT_REQUESTED'].includes(status) && <Button onPress={() => setMenuOpen(!menuOpen)}>
        {menuOpen ? 'Đóng thực đơn' : 'Gọi món'}
      </Button>}
      {menuOpen && <Scene>
        <OrderComposer menu={menu} draft={draft} onChange={setDraft} fallback={icon} onCartDockChange={onCartDockChange}
          cartAction={draft.length > 0 && <View style={styles.billDetails}>
          {draft.length > 0 && <VoucherPicker api={api} customerId={customerAccount?.id} value={voucherCode} onChange={setVoucherCode} />}
          <Button disabled={action.pending} onPress={() => action.run(() => api(common + '/tables/' + tableId + '/orders', { method: 'POST', body: {
            customerId: customerAccount?.id ?? null, voucherCode: voucherCode || null, items: orderLines(draft),
          } }), 'Đã gửi món đến pha chế.', () => { setDraft([]); setVoucherCode(''); setMenuOpen(false); })}>Gửi món</Button>
        </View>} />
      </Scene>}
      {!!sessionBills.length && <View style={styles.sessionBillsHeader}>
        <View style={styles.spread}>
          <Heading>Hóa đơn trong phiên</Heading>
          <StatusPill>{detail.totalBillsCount ?? sessionBills.length} bill</StatusPill>
        </View>
        <Label>{detail.sessionStartTime ? `Mở lúc ${bookingTime(detail.sessionStartTime)} · ` : ''}
          {unservedCount > 0 ? `${unservedCount} món đang chờ bưng` : 'Xem toàn bộ lượt gọi món của bàn'}</Label>
      </View>}
      {sessionBills.length ? sessionBills.map((bill) => (
        <Bill key={bill.source + '-' + bill.orderId} bill={bill} api={api} profile={profile} tableId={tableId} waiter={waiter}
          action={action} refresh={table.refresh} />
      )) : <Body>Phiên bàn chưa có đơn.</Body>}
      {detail.canRelease && status !== 'EMPTY' && !cashier && <Button secondary disabled={action.pending}
        onPress={() => action.run(() => api(`/staff/waiter/tables/${tableId}/release?waiterId=${staffId}`, { method: 'PUT' }),
          'Đã dọn bàn.')}>Dọn bàn</Button>}
    </>}
  </Scene>;
}

export function Tables({ api, profile, waiter, token, icon, pendingCalls = [], refreshCalls, focusTableId, onFocusTableHandled, onCartDockChange }) {
  const [area, setArea] = useState(null);
  const [tableId, setTableId] = useState(null);
  const staffId = profile.id;
  const cashier = profile.roleName === 'CASHIER';
  const load = useCallback(async (signal) => {
    const [publicAreas, result] = await Promise.all([
      api('/public/areas', { signal }),
      api(cashier ? '/staff/cashier/table-map?cashierId=' + staffId : '/staff/waiter/tables/map?waiterId=' + staffId, { signal }),
    ]);
    const operationalAreas = Array.isArray(result)
      ? result
      : Object.entries(result ?? {}).map(([name, tables]) => ({ name, tables }));
    // The staff map is the canonical source, matching the Web staff screens.
    // Public areas only enrich its rows with images. PublicArea uses Area.name,
    // while staff maps group by Area.areaName; joining whole groups by name can
    // duplicate the same tables when those legacy columns differ.
    const publicAreaByTableId = new Map();
    for (const entry of rows(publicAreas)) {
      const imageUrl = entry.imageUrl ?? entry.image ?? entry.coverImageUrl ?? null;
      for (const table of rows(entry.tables)) {
        if (table.id != null) publicAreaByTableId.set(String(table.id), imageUrl);
      }
    }
    return Object.fromEntries(operationalAreas.map((entry) => {
      const name = String(entry.name ?? entry.areaName ?? 'Khu vực');
      const tables = rows(entry.tables).map((table) => ({
        ...table,
        areaName: name,
        areaImageUrl: table.id == null ? null : publicAreaByTableId.get(String(table.id)) ?? null,
      }));
      return [name, tables];
    }));
  }, [api, staffId, cashier]);
  const tables = useResource(load);
  const callsByTable = new Map(pendingCalls.map((call) => [String(call.tableId), call]));
  useEffect(() => {
    if (focusTableId == null || tables.pending || !tables.data) return;
    const match = Object.entries(tables.data).find(([, entries]) => entries.some((entry) => String(entry.id) === String(focusTableId)));
    if (match) {
      setArea(match[0]);
      setTableId(focusTableId);
    }
    onFocusTableHandled?.();
  }, [focusTableId, onFocusTableHandled, tables.data, tables.pending]);
  useAndroidBack(() => {
    if (tableId) { setTableId(null); return true; }
    if (area) { setArea(null); return true; }
    return false;
  });
  if (tableId) return <TableDetail key={tableId} api={api} profile={profile} tableId={tableId} token={token} icon={icon}
    pendingCall={callsByTable.get(String(tableId))} refreshCalls={refreshCalls}
    onCartDockChange={onCartDockChange}
    waiter={waiter} tableMap={tables.data} onBack={() => { setTableId(null); void tables.refresh(); }}
    onTransfer={(newArea, newTableId) => { setArea(newArea); setTableId(newTableId); void tables.refresh(); }} />;
  const areas = Object.entries(tables.data ?? {});
  return <Scene key={area ?? 'areas'}>
    <View style={styles.spread}>
      <Heading>{area ?? 'Khu vực trong quán'}</Heading>
      <Row>
        {area && <BackButton label="Khu vực" onPress={() => setArea(null)} />}
        <Button secondary onPress={tables.refresh} disabled={tables.pending}>Cập nhật</Button>
      </Row>
    </View>
    <LoadState resource={tables} />
    {area ? (tables.data?.[area]?.length ? <View style={styles.tableGrid}>{tables.data[area].map((table) => {
      const name = table.tableName ?? table.name;
      const call = callsByTable.has(String(table.id));
      const unservedCount = countUnservedItems(table);
      const status = tableStatuses[table.status] ?? table.status;
      return <Card key={table.id} onPress={() => setTableId(table.id)} label={`${name}, ${status}${call ? ', đang gọi phục vụ' : ''}`}
        style={[styles.tableCell, call && styles.callCell]}>
        <TableGlyph />
        <Text style={styles.tableName}>{name}</Text>
        <StatusPill tone={tableTones[table.status]}>{status}</StatusPill>
        {call && <Label>Đang gọi phục vụ</Label>}
        {unservedCount > 0 && <Label>{unservedCount} món chưa bưng xong</Label>}
      </Card>;
    })}</View> : !tables.pending && <Body>Khu vực này chưa có bàn.</Body>) : (
      areas.length ? <View style={styles.areaGrid}>{areas.map(([name, entries]) => {
        const attentionCount = entries.filter((table) => callsByTable.has(String(table.id)) || countUnservedItems(table) > 0).length;
        return <AreaCard key={name} name={name} tables={entries}
          imageUrl={entries.find((table) => table.areaImageUrl)?.areaImageUrl}
          attention={attentionCount ? `${attentionCount} bàn cần chú ý` : ''} fallback={icon} onPress={() => setArea(name)} />;
      })}</View> : !tables.pending && !tables.error && <Body>Chưa có khu vực.</Body>
    )}
  </Scene>;
}

export function Takeaway({ api, waiter, profile, token, icon, onCartDockChange }) {
  const load = useCallback((signal) => api(common + '/orders/takeaway', { signal }), [api]);
  const orders = useResource(load);
  const action = useAction(orders.refresh);
  const menu = useMenu(api);
  const [draft, setDraft] = useState([]);
  const [creating, setCreating] = useState(false);
  const [customerAccount, setCustomerAccount] = useState(null);
  const [voucherCode, setVoucherCode] = useState('');
  useLiveEvents(['/topic/waiters', '/topic/cashiers', '/topic/bartender'], token, () => void orders.refresh());
  return <Scene>
    <Row><Heading>Đơn mang về</Heading><Button secondary disabled={orders.pending || action.pending} onPress={orders.refresh}>Cập nhật</Button></Row>
    <ActionNotice action={action} />
    <Button onPress={() => { setCreating(!creating); if (creating) { setCustomerAccount(null); setVoucherCode(''); setDraft([]); } }}>
      {creating ? 'Đóng thực đơn' : 'Tạo đơn mang về'}</Button>
    {creating && <>
      {isWaiterOrCashier(profile) && <CustomerPicker api={api} profile={profile} value={customerAccount} onChange={(entry) => {
        setCustomerAccount(entry); setVoucherCode('');
      }} />}
      <OrderComposer menu={menu} draft={draft} onChange={setDraft} fallback={icon} onCartDockChange={onCartDockChange}
        cartAction={draft.length > 0 && <View style={styles.billDetails}>
          <VoucherPicker api={api} customerId={customerAccount?.id} value={voucherCode} onChange={setVoucherCode} />
          <Button disabled={action.pending} onPress={() => action.run(() =>
            api(common + '/orders/takeaway', { method: 'POST', body: {
              customerId: customerAccount?.id ?? null, voucherCode: voucherCode || null, items: orderLines(draft),
            } }), 'Đã tạo đơn mang về.', () => { setDraft([]); setVoucherCode(''); setCustomerAccount(null); setCreating(false); })}>
            Tạo đơn mang về</Button>
        </View>} />
    </>}
    <LoadState resource={orders} empty="Chưa có đơn mang về." />
    {rows(orders.data).map((bill) => <Bill key={bill.source + '-' + bill.orderId} bill={bill} api={api} profile={profile}
      action={action} waiter={waiter} refresh={orders.refresh} takeaway
      extra={!isPaid(bill) && !bill.paypalPending && activeSource(bill.source) && draft.length > 0 && <Button secondary
        disabled={action.pending} onPress={() => action.run(() => api(common + '/orders/takeaway/' + orderId(bill) + '/items' + query({ source: bill.source }),
          { method: 'POST', body: { items: orderLines(draft) } }), 'Đã thêm món vào đơn.', () => setDraft([]))}>Thêm giỏ vào đơn này</Button>} />)}
  </Scene>;
}

function CreateStaffBooking({ api, profile, icon, onClose, refresh }) {
  const [form, setForm] = useState({ date: shopDate(), time: '', name: '', phone: '', email: '', note: '', number: '2', tableId: null });
  const [customerAccount, setCustomerAccount] = useState(null);
  const [voucherCode, setVoucherCode] = useState('');
  const [step, setStep] = useState(1);
  const [areaName, setAreaName] = useState(null);
  const [slotError, setSlotError] = useState('');
  const [guestError, setGuestError] = useState('');
  const [formError, setFormError] = useState('');
  const [draft, setDraft] = useState([]);
  const [order, setOrder] = useState(false);
  const tableMap = useResource(useCallback(async (signal) => {
    const areas = await api('/public/areas', { signal });
    return rows(areas).flatMap((area) => (area.tables ?? []).map((table) => ({
      ...table,
      areaId: area.id,
      areaName: area.name ?? area.areaName,
      areaImageUrl: area.imageUrl ?? area.image ?? area.coverImageUrl ?? null,
    })));
  }, [api]));
  const slot = bookingSlot(form.date, form.time);
  const bookingSchedule = useResource(useCallback((signal) => api('/staff/bookings' + query({ staffId: profile.id }), { signal }),
    [api, profile.id]));
  const availabilityRows = slot ? rows(tableMap.data).filter((table) => {
    if (table.status === 'OUT_OF_SERVICE') return false;
    const targetTime = new Date(slot + '+07:00').getTime();
    return !rows(bookingSchedule.data).some((booking) => {
      if (!['PENDING', 'APPROVED', 'CANCEL_REQUESTED', 'COMPLETED'].includes(booking.status)) return false;
      const bookingTimeValue = Date.parse(String(booking.bookingTime ?? '') + '+07:00');
      if (!Number.isFinite(bookingTimeValue) || Math.abs(bookingTimeValue - targetTime) >= 4 * 60 * 60 * 1000) return false;
      const occupiedIds = [booking.tableId, ...(booking.groupTables ?? []).map((entry) => entry.tableId)]
        .filter((id) => id != null).map(Number);
      return occupiedIds.includes(Number(table.id));
    });
  }).map((table) => ({ ...table, canBook: true })) : [];
  const availabilityById = new Map(availabilityRows.map((table) => [Number(table.id), table]));
  const areas = [...new Set(rows(tableMap.data).map((table) => table.areaName).filter(Boolean))];
  const areaTables = rows(tableMap.data).filter((table) => table.areaName === areaName);
  const availableTables = areaTables.filter((table) => availabilityById.has(Number(table.id)));
  const menu = useMenu(api);
  const action = useAction(refresh);
  const change = (name, value) => { setForm((previous) => ({ ...previous, [name]: value })); setFormError(''); };
  const continueFromSlot = () => {
    if (!slot || new Date(slot + '+07:00').getTime() <= Date.now()) {
      setSlotError('Vui lòng chọn ngày và giờ hẹn trong tương lai.'); return;
    }
    if (!isPositiveWhole(form.number)) { setGuestError('Số khách phải lớn hơn 0.'); return; }
    setSlotError(''); setGuestError(''); setStep(2);
  };
  const submit = () => {
    const phone = form.phone.trim();
    const email = form.email.trim();
    const customerName = String(customerAccount?.fullName ?? customerAccount?.name ?? form.name).trim();
    const customerPhone = String(customerAccount?.phone ?? phone).trim();
    const customerEmail = String(customerAccount?.email ?? email).trim();
    const guests = Number(form.number);
    const table = areaTables.find((entry) => Number(entry.id) === Number(form.tableId));
    const tableState = availabilityById.get(Number(form.tableId));
    const error = !customerName ? 'Vui lòng nhập tên khách.'
      : !customerAccount ? 'Hãy tìm khách bằng số điện thoại hoặc tạo tài khoản khách mới.'
      : customerPhone && !/^(\+?84|0)[0-9]{8,10}$/.test(customerPhone.replace(/[ .-]/g, '')) ? 'Số điện thoại chưa đúng định dạng.'
      : customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ? 'Email chưa đúng định dạng.'
      : !isPositiveWhole(form.number) ? 'Số khách phải là số nguyên lớn hơn 0.'
      : !table || !tableState ? 'Bàn vừa chọn không còn khả dụng. Vui lòng chọn lại.'
      : guests > Number(table.capacity ?? 0) ? `Bàn này tối đa ${table.capacity} khách. Vui lòng chọn bàn khác.`
      : order && !draft.length ? 'Hãy chọn ít nhất một món đặt trước hoặc tắt mục đặt món trước.'
      : '';
    setFormError(error);
    if (error) return;
    action.run(async () => {
      const created = await api('/staff/bookings' + query({ staffId: profile.id }), { method: 'POST', body: {
        customerId: customerAccount?.id ?? form.customerId ?? null,
        customerName, customerPhone: customerPhone || null, customerEmail: customerEmail || null,
        numberOfPeople: guests, bookingTime: slot, tableId: form.tableId, note: form.note.trim(),
        voucherCode: voucherCode || null, items: order ? orderLines(draft) : [],
      } });
      return created;
    }, 'Đã tạo lịch đặt. Món đặt trước thanh toán tiền mặt tại quán.', onClose);
  };
  return <Sheet title="Tạo lịch đặt bàn" onClose={onClose} centered={Platform.OS !== 'web'}>
    <View style={styles.bookingFormContent}>
    <View style={styles.bookingSteps}>{['Thời gian', 'Chọn bàn', 'Khách & món'].map((label, index) => {
      const value = index + 1;
      return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: step === value, disabled: value > step }}
        disabled={value > step} onPress={() => setStep(value)}
        style={[styles.bookingStep, step === value && styles.bookingStepActive, step > value && styles.bookingStepDone]}>
        <View style={[styles.bookingStepNumber, step === value && styles.bookingStepNumberActive]}>
          <Text style={[styles.bookingStepNumberText, step === value && styles.bookingStepNumberTextActive]}>{step > value ? '✓' : value}</Text>
        </View>
        <Text numberOfLines={1} style={[styles.bookingStepText, step === value && styles.bookingStepTextActive]}>{label}</Text>
      </Pressable>;
    })}</View>
    {step === 1 && <>
      <Text style={styles.bookingSectionTitle}>Chọn thời gian đến</Text>
      <Body>Chọn ngày, giờ đến và số khách. Mốc giờ đã qua sẽ không thể chọn.</Body>
      <BookingSlotPicker date={form.date} time={form.time} error={slotError} onChange={(date, time) => {
        change('date', date); change('time', time); setSlotError(''); setAreaName(null);
        setForm((previous) => ({ ...previous, tableId: null }));
      }} />
      <Field text="Số khách" value={form.number} error={guestError} onChangeText={(value) => {
        if (/^\d{0,4}$/.test(value)) {
          change('number', value); setGuestError(''); setAreaName(null);
          setForm((previous) => ({ ...previous, tableId: null }));
        }
      }}
        keyboardType="number-pad" maxLength={4} />
      <Button onPress={continueFromSlot}>Tiếp tục · Chọn khu vực</Button>
    </>}
    {step === 2 && <>
      <Row><BackButton label="Thời gian" onPress={() => setStep(1)} /><Label>{bookingTime(slot)} · {form.number} khách</Label></Row>
      <Text style={styles.bookingSectionTitle}>Chọn khu vực và bàn</Text>
      <LoadState resource={tableMap} />
      <LoadState resource={bookingSchedule} />
      {!tableMap.pending && !bookingSchedule.pending && slot && <View style={styles.bookingAreaGrid}>{areas.map((name) => {
        const candidates = rows(tableMap.data).filter((table) => table.areaName === name &&
          availabilityById.has(Number(table.id)) && Number(table.capacity ?? 0) >= Number(form.number));
        const area = rows(tableMap.data).find((table) => table.areaName === name);
        const selected = areaName === name;
        return <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected, disabled: candidates.length === 0 }}
          disabled={candidates.length === 0} onPress={() => { setAreaName(name); change('tableId', null); }}
          style={[styles.bookingAreaTile, selected && styles.bookingAreaTileSelected, candidates.length === 0 && { opacity: 0.5 }]}>
          <View style={styles.bookingAreaPhoto}><CoffeeImage uri={area?.areaImageUrl} fallback={icon} style={styles.areaImage} /></View>
          <View style={styles.bookingAreaCopy}><Text numberOfLines={2} style={styles.bookingAreaName}>{name}</Text>
            <Text style={styles.bookingAreaMeta}>{candidates.length} bàn phù hợp</Text></View>
        </Pressable>;
      })}</View>}
      {areaName && availableTables.filter((table) => Number(table.capacity ?? 0) >= Number(form.number)).map((table) => <Choice
        key={table.id} selected={Number(form.tableId) === Number(table.id)} onPress={() => change('tableId', table.id)}>
        {table.tableName ?? table.name} · {table.capacity} ghế
      </Choice>)}
      {form.tableId && <Button onPress={() => { setFormError(''); setStep(3); }}>Tiếp tục · Thông tin khách</Button>}
      {!tableMap.pending && !bookingSchedule.pending && slot && availabilityRows.length === 0 &&
        <Notice>Khung giờ này không còn bàn trống. Hãy quay lại chọn thời gian khác.</Notice>}
    </>}
    {step === 3 && <>
      <Row><BackButton label="Chọn bàn" onPress={() => setStep(2)} /><Label>{areaName} · Bàn đã chọn</Label></Row>
      <CustomerPicker api={api} profile={profile} value={customerAccount} onChange={(entry) => {
        setCustomerAccount(entry); setVoucherCode('');
        setForm((current) => ({ ...current, customerId: entry?.id ?? null,
          name: entry?.fullName ?? entry?.name ?? current.name,
          phone: entry?.phone ?? current.phone, email: entry?.email ?? current.email }));
      }} purpose="booking" />
      <Field text="Ghi chú" value={form.note} onChangeText={(value) => change('note', value)} maxLength={255} />
      <Choice selected={order} onPress={() => { setOrder(!order); setFormError(''); }}>Đặt món trước</Choice>
      {order && <OrderComposer menu={menu} draft={draft} onChange={setDraft} fallback={icon} />}
      {order && draft.length > 0 && <>
        <VoucherPicker api={api} customerId={customerAccount?.id} value={voucherCode} onChange={setVoucherCode} />
        <Label>Phương thức thanh toán cho món đặt trước</Label>
        <Choice selected>Tiền mặt tại quán</Choice>
        <Choice disabled>PayPal · chưa hỗ trợ với lịch do nhân viên tạo</Choice>
        <Notice>API đặt bàn thu ngân hiện chỉ lưu phương thức tiền mặt. PayPal cho món đặt trước cần được hỗ trợ ở backend trước khi bật lựa chọn này.</Notice>
      </>}
      {!!formError && <Notice>{formError}</Notice>}
      <ActionNotice action={action} />
      <Button disabled={action.pending} onPress={submit}>{action.pending ? 'Đang tạo lịch…' : 'Xác nhận lịch đặt'}</Button>
    </>}
    </View>
  </Sheet>;
}

export function Bookings({ api, profile, waiter, token, icon, onBack }) {
  const [rejecting, setRejecting] = useState(null);
  const [reason, setReason] = useState('');
  const [creating, setCreating] = useState(false);
  const staffId = profile.id;
  const canReview = !waiter && (['ADMIN', 'CASHIER'].includes(profile.roleName) || profile.permissions?.includes('BOOKING_APPROVE'));
  // Managers and owners enter through the waiter booking route, which permits
  // TABLE_ACTIVITY_VIEW. Cashiers use the staff booking route and need its
  // explicit BOOKING_CHECKIN authority. Waiters remain shift-gated by the app
  // shell and checked again by the server.
  const canCheckIn = waiter || canManageTables(profile)
    || (profile.roleName === 'CASHIER' && hasPermission(profile, 'BOOKING_CHECKIN'));
  const load = useCallback((signal) => api(waiter
    ? '/staff/waiter/bookings/upcoming?waiterId=' + staffId
    : '/staff/bookings?staffId=' + staffId, { signal }), [api, staffId, waiter]);
  const bookings = useResource(load);
  useLiveEvents(['/topic/bookings'], token, () => void bookings.refresh());
  const action = useAction(bookings.refresh);

  const review = async (id, approved) => {
    const saved = await action.run(() => api('/staff/bookings/' + id + (approved ? '/approve' : '/reject') +
      query({ staffId, reason: approved ? undefined : reason.trim() }), {
      method: 'PUT',
    }), approved ? 'Đã duyệt lịch đặt bàn.' : 'Đã từ chối lịch đặt bàn.');
    if (saved) { setRejecting(null); setReason(''); }
  };

  return <>
    <Row>
      {onBack && <BackButton label="Trang chủ" onPress={onBack} />}
      <Heading>Lịch đặt bàn</Heading><Button secondary disabled={bookings.pending || action.pending} onPress={bookings.refresh}>Cập nhật</Button>
      {!waiter && profile.permissions?.includes('BOOKING_CREATE') && <Button onPress={() => setCreating(true)}>Tạo lịch đặt</Button>}
    </Row>
    <ActionNotice action={action} />
    <LoadState resource={bookings} empty="Chưa có lịch đặt bàn." />
    {rows(bookings.data).map((booking) => {
      const id = booking.bookingId ?? booking.id;
      const slot = Date.parse((booking.bookingTime ?? '') + '+07:00');
      const now = Date.now();
      const group = booking.groupTables?.length > 1;
      const checkInOpen = booking.status === 'APPROVED' && now >= slot - 900000 && now <= slot + 1800000;
      return <Card key={id}>
        <Heading>{booking.customerName ?? 'Khách đặt bàn'}</Heading>
        <Label>{bookingTime(booking.bookingTime)} · {bookingStatuses[booking.status] ?? booking.status}</Label>
        <Body>{(group ? booking.groupTables.map((table) => table.tableName).join(', ') : booking.tableName) ?? 'Chưa có tên bàn'}
          {booking.areaName ? ' · ' + booking.areaName : ''}</Body>
        {booking.numberOfPeople > 0 && <Body>{booking.numberOfPeople} khách</Body>}
        {!!booking.note && <Body>{booking.note}</Body>}
        {canReview && booking.status === 'PENDING' && <Row>
          <Button disabled={action.pending} onPress={() => review(id, true)}>Duyệt</Button>
          <Button secondary disabled={action.pending} onPress={() => { setReason(''); setRejecting(id); }}>Từ chối</Button>
        </Row>}
        {canReview && booking.status === 'PENDING' && rejecting === id && <>
          <Field text="Lý do từ chối" value={reason} onChangeText={setReason} editable={!action.pending} maxLength={255} />
          <Button disabled={action.pending || !reason.trim()} onPress={() => review(id, false)}>Gửi lý do</Button>
        </>}
        {canReview && booking.status === 'CANCEL_REQUESTED' && <Button disabled={action.pending}
          onPress={() => action.run(() => api('/staff/bookings/' + id + '/approve-cancel' + query({ staffId }), { method: 'PUT' }),
            'Đã duyệt yêu cầu hủy.')}>Duyệt hủy</Button>}
        {canCheckIn && booking.status === 'APPROVED' && (!checkInOpen ? <Body>Chỉ có thể nhận bàn từ 15 phút trước giờ hẹn.</Body> : <Button
          disabled={action.pending} onPress={() => action.run(() => {
            if (group) return api('/staff/waiter/bookings/' + id + '/check-in-group', { method: 'POST' });
            if (waiter) return api('/staff/waiter/bookings/' + id + '/check-in' + query({ waiterId: staffId }), { method: 'POST' });
            if (canManageTables(profile)) return api('/staff/waiter/bookings/' + id + '/check-in', { method: 'POST' });
            return api('/staff/bookings/' + id + '/check-in' + query({ staffId }), { method: 'PUT' });
          }, 'Đã nhận bàn cho khách.')}>{group ? 'Nhận nhóm bàn' : 'Check-in cho khách'}</Button>)}
      </Card>;
    })}
    {creating && <CreateStaffBooking api={api} icon={icon} profile={profile} refresh={bookings.refresh} onClose={() => setCreating(false)} />}
  </>;
}
