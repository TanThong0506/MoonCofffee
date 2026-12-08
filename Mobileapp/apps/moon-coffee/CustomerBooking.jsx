import { useCallback, useEffect, useRef, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { Animated, AppState, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  ActionNotice, Body, bookingSlot, bookingStatuses, bookingTime, Button, Card, checkCustomerPayPal, Choice, CoffeeImage, colors, Field,
  Heading, isPaid, isPositiveWhole, Label, LoadState, Notice, OrderComposer, orderLines, OrderSummary,
  PayPalPanel, query, Row, rows, Scene, Sheet, shopDate, Tabs, useAction, useLiveEvents, useMenu, useResource,
} from '@moon-coffee/mobile-common';
import BookingSlotPicker from './BookingSlotPicker';
import CustomerOrderMenu from './CustomerOrderMenu';
import DiningTable from './DiningTable';
import { BackLink, Hero, PhotoTile, photos, RecordRow, Reveal, Title, useCustomerTransition } from './CustomerPresentation';

const historyTabs = [{ id: 'UPCOMING', label: 'Sắp tới' }, { id: 'PAST', label: 'Lịch sử' }, { id: 'ALL', label: 'Tất cả' }];
const idOf = (booking) => booking.bookingId ?? booking.id;
const activeDrafts = new Map();
const paymentReviewMessage = 'PayPal đã thu tiền nhưng quán chưa thể xác nhận lịch. Vui lòng liên hệ quán để đối soát.';

function bookingPayment(api, booking) {
  if (!booking.orderDetailId) throw new Error('Chưa có thông tin hóa đơn đặt trước để mở PayPal.');
  return api('/public/paypal/create-qr/' + booking.orderDetailId, { method: 'POST' }).then((info) => {
    if (!info?.approveUrl) throw new Error('Chưa mở được PayPal. Bạn có thể mở lại từ lịch đặt.');
    return { booking, info };
  });
}

function BookingHistory({ api, token, onEdit, onPayment }) {
  const [filter, setFilter] = useState('UPCOMING');
  const [pages, setPages] = useState(1);
  const [reason, setReason] = useState(null);
  const [payment, setPayment] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [paymentNotice, setPaymentNotice] = useState('');
  const load = useCallback(async (signal) => {
    const results = await Promise.all(Array.from({ length: pages }, (_, page) =>
      api('/customer/bookings/my-bookings' + query({ page, time: filter }), { signal })));
    const list = [...new Map(results.flatMap(rows).map((booking) => [idOf(booking), booking])).values()];
    const last = results.at(-1);
    return { list, more: last?.hasMore ?? (last?.totalPages != null ? pages < last.totalPages : rows(last).length >= 20) };
  }, [api, pages, filter]);
  const resource = useResource(load);
  const connected = useLiveEvents(['/topic/booking-availability'], token, () => void resource.refresh());
  useEffect(() => { if (connected) void resource.refresh(); }, [connected, resource.refresh]);
  const action = useAction(resource.refresh);
  return <Scene>
    <Tabs tabs={historyTabs} active={filter} onSelect={(next) => { setPages(1); setFilter(next); setExpanded(null); }} />
    <LoadState resource={resource} />
    <ActionNotice action={action} />
    {!!paymentNotice && <Notice>{paymentNotice}</Notice>}
    {resource.data?.list.length === 0 && <Body>Chưa có lịch đặt bàn trong mục này.</Body>}
    {resource.data?.list.map((booking) => {
      const id = idOf(booking);
      const open = expanded === id;
      return <View key={id} style={layout.group}>
      <RecordRow title={booking.groupTables?.length > 1 ? booking.groupTables.map(({ tableName }) => tableName).join(', ') : booking.tableName}
        subtitle={[booking.areaName, bookingTime(booking.bookingTime)].filter(Boolean).join(' · ')}
        status={bookingStatuses[booking.status] ?? booking.status} expanded={open} onPress={() => setExpanded(open ? null : id)} />
      {open && <Reveal style={layout.group}>
      <Label>{booking.paymentMethod === 'PAYPAL' ? 'PayPal' : 'Tiền mặt'} · {isPaid(booking) ? 'Đã thanh toán' : 'Chưa thanh toán'}</Label>
      <OrderSummary order={{ ...booking, orderId: idOf(booking), items: booking.items ?? booking.preOrderedItems }} />
      {['PENDING', 'APPROVED', 'PAYMENT_PENDING'].includes(booking.status) && <Row>
        {!isPaid(booking) && booking.paymentMethod !== 'PAYPAL' && <Button secondary onPress={() => onEdit(booking)}>Cập nhật lịch</Button>}
        {!isPaid(booking) && booking.paymentMethod === 'PAYPAL' && booking.orderDetailId && <Button
          disabled={action.pending} onPress={() => action.run(() => onPayment(api, booking), '', setPayment)}>Mở PayPal</Button>}
        <Button secondary onPress={() => setReason({ id: idOf(booking), text: '' })}>Yêu cầu hủy</Button>
      </Row>}
      {!!booking.cancelReason && <Body>{booking.cancelReason}</Body>}
      </Reveal>}
    </View>;
    })}
    {resource.data?.more && <Button secondary disabled={resource.pending} onPress={() => setPages(pages + 1)}>Xem thêm</Button>}
    {reason && <Sheet title="Yêu cầu hủy đặt bàn" onClose={() => setReason(null)}>
      <Field text="Lý do hủy" value={reason.text} onChangeText={(text) => setReason({ ...reason, text })} maxLength={255} />
      <Button disabled={action.pending || !reason.text.trim()} onPress={() => action.run(
        () => api(`/customer/bookings/${reason.id}/request-cancel`, { method: 'POST', body: { cancelReason: reason.text.trim() } }),
        'Đã gửi yêu cầu hủy.', () => setReason(null),
      )}>Gửi yêu cầu hủy</Button>
      <ActionNotice action={action} />
    </Sheet>}
    {payment && <BookingPayment api={api} payment={payment} onClose={() => setPayment(null)}
      onPaid={(result) => {
        setPaymentNotice(result.bookingReviewRequired ? paymentReviewMessage : 'PayPal đã thanh toán thành công. Lịch đặt và hóa đơn đã được cập nhật.');
        void resource.refresh();
        setPayment(null);
      }} />}
  </Scene>;
}

function BookingPayment({ api, payment, onClose, onPaid, onCancelled }) {
  return <PayPalPanel checkoutOnDevice payment={payment.info} onClose={onClose} onPaid={onPaid}
    label="Thanh toán món đặt trước qua PayPal"
    onCheck={() => checkCustomerPayPal(api, payment.info)}
    onCancel={async () => {
      await api(`/customer/bookings/${idOf(payment.booking)}/request-cancel`, {
        method: 'POST', body: { cancelReason: 'Khách chủ động hủy giao dịch PayPal' },
      });
      onCancelled?.();
    }} />;
}

function BookingForm({ api, token, fallback, categories, editing, onDone, pending, remember, scrollToTop }) {
  const [date, setDate] = useState(editing?.bookingTime?.slice(0, 10) || shopDate());
  const [time, setTime] = useState(editing?.bookingTime?.slice(11, 16) || '');
  const [guests, setGuests] = useState(String(editing?.numberOfPeople ?? 2));
  const [note, setNote] = useState(editing?.note ?? '');
  const originalSlot = editing?.bookingTime ? editing.bookingTime.slice(0, 16) : null;
  const [slot, setSlot] = useState(originalSlot ? originalSlot + ':00' : null);
  const [area, setArea] = useState(null);
  const [tables, setTables] = useState(editing?.tableId ? [Number(editing.tableId)] : []);
  const existingItems = (editing?.items ?? editing?.preOrderedItems ?? []).map((item, index) => {
    const quantity = Number(item.quantity) || 0;
    return {
      productId: item.productId ?? null,
      comboId: item.comboId ?? null,
      quantity,
      sizeName: item.sizeName ?? 'Tiêu chuẩn',
      name: item.productName ?? item.name ?? `Món ${index + 1}`,
      note: item.note ?? '',
      toppings: (item.toppings ?? []).map((topping) => ({
        toppingId: topping.toppingId ?? topping.id,
        name: topping.toppingName ?? topping.name,
        quantity: Number(topping.quantity) || 1,
        price: Number(topping.price) || 0,
      })),
      total: Number(item.itemTotal ?? item.total ?? 0),
    };
  }).filter((item) => item.quantity > 0);
  const [preorder, setPreorder] = useState(existingItems.length > 0);
  const [draft, setDraft] = useState(existingItems);
  const [method, setMethod] = useState('CASH');
  const [voucherCode, setVoucherCode] = useState(null);
  const [payment, setPayment] = useState(null);
  const [slotErrors, setSlotErrors] = useState({});
  const transition = useCustomerTransition();
  const load = useCallback((signal) => slot ? Promise.all([
    api('/public/areas', { signal }),
    api('/customer/bookings/tables' + query({ bookingTime: slot }), { signal }),
  ]).then(([areas, availability]) => ({ slot, areas: rows(areas), availability: rows(availability) })) : Promise.resolve(null), [api, slot]);
  const available = useResource(load);
  const connected = useLiveEvents(['/topic/booking-availability'], token, () => void available.refresh());
  useEffect(() => { if (connected) void available.refresh(); }, [connected, available.refresh]);
  const currentAvailability = available.data?.slot === slot ? available.data : null;
  const menu = useMenu(api);
  const needsVoucher = preorder && draft.length > 0;
  const loadVouchers = useCallback((signal) => needsVoucher ? api('/customer/vouchers/my-vouchers', { signal }) : Promise.resolve([]), [api, needsVoucher]);
  const vouchers = useResource(loadVouchers);
  const action = useAction();
  const statusMap = new Map((currentAvailability?.availability ?? []).map((table) => {
    const isOwnOriginalTable = editing && originalSlot === slot?.slice(0, 16) && Number(table.id) === Number(editing.tableId);
    return [Number(table.id), isOwnOriginalTable ? { ...table, canBook: true } : table];
  }));
  if (editing && currentAvailability && originalSlot === slot?.slice(0, 16)) {
    const ownTableId = Number(editing.tableId);
    const ownTable = currentAvailability.areas.flatMap((entry) => entry.tables ?? [])
      .find((table) => Number(table.id) === ownTableId);
    if (ownTable) statusMap.set(ownTableId, { ...ownTable, ...statusMap.get(ownTableId), canBook: true });
  }
  useEffect(() => {
    if (!editing || !currentAvailability || originalSlot !== slot?.slice(0, 16) || area) return;
    const ownTableId = Number(editing.tableId);
    const ownArea = currentAvailability.areas.find((entry) =>
      (entry.tables ?? []).some((table) => Number(table.id) === ownTableId));
    if (ownArea) setArea(ownArea);
  }, [area, currentAvailability, editing, originalSlot, slot]);
  const selectedTables = tables.map((id) => statusMap.get(id)).filter((table) => table?.canBook);
  const seats = selectedTables.reduce((sum, table) => sum + (table.capacity ?? 2), 0);
  const capacityError = !editing && selectedTables.length > 0 && Number(guests) > seats
    ? 'Các bàn đã chọn có ' + seats + ' chỗ cho ' + guests + ' khách. Hãy chọn thêm bàn hoặc đổi số khách.' : '';
  const chooseSlot = () => {
    const candidate = bookingSlot(date.trim(), time.trim());
    const nextErrors = {};
    if (!candidate || new Date(candidate + '+07:00').getTime() <= Date.now()) nextErrors.time = 'Chọn ngày và giờ đến trong tương lai.';
    if (!isPositiveWhole(guests)) nextErrors.guests = 'Nhập số khách lớn hơn 0.';
    setSlotErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    Keyboard.dismiss();
    transition.change(() => {
      setArea(null);
      setTables([]);
      setSlot(candidate);
      scrollToTop();
    });
  };
  const submit = () => action.run(async () => {
    if (!slot || new Date(slot + '+07:00').getTime() <= Date.now()) throw new Error('Khung giờ đã qua. Vui lòng chọn giờ đến mới.');
    if (!tables.length || tables.length !== selectedTables.length) throw new Error('Hãy chọn lại bàn còn khả dụng.');
    if (capacityError) throw new Error(capacityError);
    const base = { bookingTime: slot, numberOfPeople: Number(guests), note: note.trim() };
    if (editing) {
      const body = { ...base, tableId: tables[0], items: preorder ? orderLines(draft) : [] };
      await api(`/customer/bookings/${idOf(editing)}/update`, { method: 'PUT', body });
      onDone('Đã gửi yêu cầu cập nhật lịch.');
      return;
    }
    const paymentMethod = preorder && draft.length ? method : 'CASH';
    const created = await api('/customer/bookings', { method: 'POST', body: {
      ...base, tableId: tables[0], tableIds: tables, isPrepaid: false, paymentMethod,
      items: preorder ? orderLines(draft) : [], voucherCode: preorder ? voucherCode : null,
    } });
    if (!created?.bookingId) throw new Error('Chưa xác nhận được mã đặt bàn. Vui lòng xem lịch sử trước khi gửi lại.');
    if (paymentMethod === 'PAYPAL') {
      await remember(created);
      setPayment(await bookingPayment(api, created));
    } else onDone('Đã gửi lịch đặt. Bạn có thể check-in trước 15 phút. MOON COFFEE giữ bàn tối đa 30 phút sau giờ hẹn.');
  });
  if (pending) return <Scene>
    <Heading>Thanh toán lịch #{idOf(pending)}</Heading>
    <ActionNotice action={action} />
    <Button disabled={action.pending} onPress={() => action.run(() => bookingPayment(api, pending), '', setPayment)}>Mở PayPal</Button>
    <Button secondary onPress={() => onDone('Bạn có thể kiểm tra trạng thái trong lịch sử đặt bàn.')}>Xem lịch đặt</Button>
    {payment && <BookingPayment api={api} payment={payment} onClose={() => setPayment(null)}
      onCancelled={() => { void remember(null); onDone('Đã gửi yêu cầu hủy lịch.'); }}
      onPaid={(result) => {
        void remember(null);
        onDone(result.bookingReviewRequired ? paymentReviewMessage
          : 'Đã thanh toán qua PayPal. Bạn có thể check-in trước 15 phút. MOON COFFEE giữ bàn tối đa 30 phút sau giờ hẹn.');
      }} />}
  </Scene>;
  return <Animated.View style={[layout.group, transition.style]}>
    {!slot && <>
    <Title small>{editing ? 'Cập nhật lịch đặt' : 'Chọn khung giờ'}</Title>
    <Card>
      <BookingSlotPicker date={date} time={time} error={slotErrors.time} onChange={(newDate, newTime) => {
        setDate(newDate); setTime(newTime); setSlotErrors((current) => ({ ...current, time: '' }));
      }} />
      <Field text="Số khách" value={guests} error={slotErrors.guests} onChangeText={(text) => {
        if (/^\d*$/.test(text)) { setGuests(text); setSlotErrors((current) => ({ ...current, guests: '' })); }
      }} keyboardType="number-pad" maxLength={4} />
      <Button onPress={chooseSlot}>Xem khu vực trống</Button>
    </Card></>}
    {slot && !area && <>
      <BackLink label="Đổi khung giờ" onPress={() => transition.change(() => { setSlot(null); scrollToTop(); }, -1)} />
      <Title small>Chọn khu vực</Title>
      <Label>{bookingTime(slot)} · {guests} khách</Label>
      <LoadState resource={{ ...available, data: currentAvailability, pending: available.pending || !currentAvailability }} />
      {currentAvailability?.areas.map((entry, index) => <Reveal key={entry.id} index={index}>
        <PhotoTile image={entry.imageUrl} fallback={photos.booking} title={entry.name ?? entry.areaName} description={entry.description}
          onPress={() => transition.change(() => { setArea(entry); setTables([]); scrollToTop(); })} />
      </Reveal>)}
      {currentAvailability?.areas.length === 0 && <Body>Hiện chưa có khu vực đặt bàn.</Body>}
    </>}
    {slot && area && <>
      <BackLink label="Quay lại chọn khu vực" onPress={() => transition.change(() => { setArea(null); setTables([]); scrollToTop(); }, -1)} />
      <Reveal focus style={layout.group}>
        <CoffeeImage uri={area.imageUrl} fallback={photos.booking} style={layout.areaImage} />
        <Title small>{area.name ?? area.areaName}</Title>
        <Label>{bookingTime(slot)} · {guests} khách</Label>
      </Reveal>
      <View style={layout.tableGrid}>
      {area.tables?.map((table) => {
        const id = Number(table.id);
        const state = statusMap.get(id);
        const picked = tables.includes(id);
        const disabled = !state?.canBook || action.pending;
        return <Pressable key={id} accessibilityRole="button" accessibilityState={{ disabled, selected: picked }} disabled={disabled}
          style={({ pressed }) => [layout.tableCard, picked && layout.picked, (disabled || pressed) && layout.dim]}
          onPress={() => setTables((current) => editing ? [id] : (current.includes(id) ? current.filter((value) => value !== id) : [...current, id]))}>
          <DiningTable selected={picked} />
          {picked && <Text accessible={false} style={layout.pickedMark}>✓</Text>}
          <Text style={layout.tableName}>{table.tableName ?? table.name ?? 'Bàn ' + id}</Text>
          {!!table.capacity && <Label>{table.capacity} ghế</Label>}
          {!state?.canBook && <Text style={layout.unavailable}>{state?.reason || 'Không khả dụng'}</Text>}
        </Pressable>;
      })}
      </View>
      {!area.tables?.length && <Body>Khu vực này chưa có bàn.</Body>}
      {selectedTables.length > 0 && <Card>
        <Heading>{selectedTables.map((table) => table.tableName ?? table.name ?? 'Bàn ' + table.id).join(', ')}</Heading>
        <Label>{bookingTime(slot)} · {guests} khách</Label>
        <Field text="Ghi chú cho quán" value={note} onChangeText={setNote} maxLength={255} />
        <Choice selected={preorder} onPress={() => setPreorder(!preorder)}>{editing ? 'Cập nhật danh sách món đặt trước' : 'Đặt món trước'}</Choice>
      </Card>}
      {selectedTables.length > 0 && preorder && <Reveal style={layout.group}>
        <OrderComposer menu={menu} draft={draft} onChange={setDraft} fallback={fallback} customer cartPending={action.pending}
          renderMenu={(props) => <CustomerOrderMenu {...props} categories={categories} />} />
        {needsVoucher && <>
          <Label>Voucher cho món đặt trước</Label>
          <LoadState resource={vouchers} empty="Chưa có voucher khả dụng." />
          {rows(vouchers.data).map((voucher) => <Choice key={voucher.code} disabled={voucher.expired || voucher.remainingUses === 0}
            selected={voucherCode === voucher.code} onPress={() => setVoucherCode(voucherCode === voucher.code ? null : voucher.code)}>
            {voucher.code}{voucher.expired ? ' · Đã hết hạn' : ''}
          </Choice>)}
          {!editing && <><Label>Phương thức thanh toán</Label>
            <Tabs tabs={[{ id: 'CASH', label: 'Tiền mặt tại quán' }, { id: 'PAYPAL', label: 'PayPal' }]} active={method} onSelect={setMethod} />
            {method === 'PAYPAL' && <Body>Sau khi thanh toán PayPal, bạn có thể xem lịch hoặc gửi yêu cầu hủy.</Body>}
          </>}
        </>}
      </Reveal>}
      <Notice>{capacityError}</Notice>
      <ActionNotice action={action} />
      {preorder && !editing && selectedTables.length > 0 && !draft.length && <Body>Chọn ít nhất một món hoặc tắt đặt món trước.</Body>}
      {tables.length > 0 && <Button disabled={action.pending || !!capacityError || selectedTables.length !== tables.length || (preorder && !editing && !draft.length)}
        onPress={submit}>{action.pending ? 'Đang gửi…' : editing ? 'Gửi cập nhật' : 'Xác nhận đặt bàn'}</Button>}
    </>}
  </Animated.View>;
}

export default function CustomerBooking({ api, profile, token, requestLogin, fallback, categories, scrollToTop }) {
  const [tab, setTab] = useState('new');
  const transition = useCustomerTransition();
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');
  const [reminder, setReminder] = useState('');
  const remindedBookings = useRef(new Set());
  const key = profile ? 'moon.booking.' + profile.id : null;
  const [draftState, setDraftState] = useState(null);
  useEffect(() => {
    if (!profile) { setReminder(''); return undefined; }
    let active = true;
    const checkReminder = async () => {
      try {
        const booking = await api('/customer/bookings/upcoming-reminder');
        if (!active) return;
        if (!booking?.bookingId) { setReminder(''); return; }
        if (remindedBookings.current.has(String(booking.bookingId))) return;
        remindedBookings.current.add(String(booking.bookingId));
        const at = booking.bookingTime ? new Date(booking.bookingTime) : null;
        const time = at && !Number.isNaN(at.getTime())
          ? at.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : '';
        const table = booking.tableName || (booking.tableId ? `Bàn #${booking.tableId}` : 'lịch đặt của bạn');
        setReminder(`Sắp đến giờ hẹn${time ? ` lúc ${time}` : ''} · ${table}. Bạn có thể check-in trước giờ hẹn 15 phút.`);
      } catch { /* Thử lại ở lần kiểm tra kế tiếp. */ }
    };
    void checkReminder();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void checkReminder();
    }, 60_000);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkReminder();
    });
    return () => { active = false; clearInterval(timer); subscription.remove(); };
  }, [api, profile]);
  useEffect(() => {
    if (!key) return;
    let active = true;
    if (Platform.OS === 'web') {
      setDraftState({ key, value: activeDrafts.get(key) });
      return;
    }
    SecureStore.getItemAsync(key).then((value) => {
      if (active) setDraftState({ key, value: value && JSON.parse(value) });
    }).catch(() => { if (active) setDraftState({ key, value: null }); });
    return () => { active = false; };
  }, [key]);
  const remember = async (value) => {
    setDraftState({ key, value });
    if (Platform.OS === 'web') {
      if (value) activeDrafts.set(key, value);
      else activeDrafts.delete(key);
      return;
    }
    if (value) await SecureStore.setItemAsync(key, JSON.stringify({
      bookingId: idOf(value), orderDetailId: value.orderDetailId, paymentMethod: value.paymentMethod,
    })).catch(() => {});
    else await SecureStore.deleteItemAsync(key).catch(() => {});
  };
  return <Reveal style={layout.group}>
    <Hero title="Đặt bàn" image={photos.booking} compact />
    {!!reminder && <Notice kind="success">{reminder}</Notice>}
    {!profile ? <Card>
      <Body>Đăng nhập để chọn khung giờ và theo dõi lịch đặt của bạn.</Body>
      <Button onPress={requestLogin}>Đăng nhập</Button>
    </Card> : <>
    <Tabs tabs={[{ id: 'new', label: 'Đặt bàn mới' }, { id: 'history', label: 'Lịch đặt của tôi' }]}
      active={tab} onSelect={(value) => {
        if (value !== tab) transition.change(() => { setTab(value); setEditing(null); scrollToTop(); }, value === 'history' ? 1 : -1);
      }} />
    <Notice kind="success">{message}</Notice>
    <Animated.View style={transition.style}>
    {tab === 'history' ? <BookingHistory api={api} token={token} onPayment={bookingPayment}
      onEdit={(booking) => transition.change(() => { setEditing(booking); setTab('new'); scrollToTop(); }, -1)} />
      : draftState?.key === key ? <BookingForm key={idOf(editing ?? {}) ?? 'new'} api={api} token={token} fallback={fallback} categories={categories} editing={editing}
        pending={draftState.value} remember={remember} scrollToTop={scrollToTop}
        onDone={(feedback) => { setMessage(feedback); setTab('history'); setEditing(null); scrollToTop(); }} /> : <Body>Đang mở lịch đặt…</Body>}
    </Animated.View>
    </>}
  </Reveal>;
}

const layout = StyleSheet.create({
  group: { gap: 12 },
  areaImage: { width: '100%', height: 165, borderRadius: 18 },
  tableGrid: { gap: 9, flexDirection: 'row', flexWrap: 'wrap' },
  tableCard: { position: 'relative', flexBasis: '48%', minHeight: 127, padding: 10, alignItems: 'center', justifyContent: 'center',
    gap: 4, borderRadius: 16, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 },
  picked: { backgroundColor: '#f1e0c7', borderColor: '#93623d' },
  pickedMark: { position: 'absolute', right: 8, top: 7, color: '#795030', fontWeight: '800', fontSize: 16 },
  dim: { opacity: 0.72 },
  tableName: { color: colors.ink, fontSize: 15, fontWeight: '800', textAlign: 'center' },
  unavailable: { color: colors.danger, fontSize: 12, textAlign: 'center' },
});
