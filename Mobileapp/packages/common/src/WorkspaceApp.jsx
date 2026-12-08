import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Image, ImageBackground, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { portals } from './access.js';
import { useSession } from './session.js';
import { Bookings, Tables, Takeaway } from './operations.jsx';
import { CashierShiftInvoices, CashVouchers } from './StaffPayments.jsx';
import { StaffAttendance, StaffSalary, StaffSchedule } from './StaffSchedule.jsx';
import BaristaDesk from './BaristaDesk.jsx';
import Profile from './Profile.jsx';
import { useLiveEvents } from './live.js';
import { bookingStatuses, bookingTime, rows, useAction, useResource } from './data.js';
import { shopDate } from './orders.js';
import { ActionNotice, BackButton, Body, Button, Card, Field, Heading, Label, Loading, LoadState, Login, Scene, Screen, Sheet, StatusPill, Tabs, TileGrid, WorkspaceAppearance, colors } from './ui.jsx';

const tabs = [
  { id: 'tables', label: 'Tại bàn' },
  { id: 'bookings', label: 'Đặt bàn' },
  { id: 'takeaway', label: 'Mang về' },
];
const callsPath = '/staff/common/activity/tables';
const auditTopic = '/topic/notifications/';
const notificationBellSound = require('../assets/order-bell.wav');
const weekdayLabels = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const shiftDate = (value, amount) => {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
};
const mondayOf = (value) => shiftDate(value, -((new Date(value + 'T00:00:00Z').getUTCDay() + 6) % 7));
const shortDate = (value) => value.split('-').slice(1).reverse().join('/');

function CashierBookingPreview({ api, profile, token, onOpen }) {
  const today = shopDate();
  const [week, setWeek] = useState(() => mondayOf(today));
  const [day, setDay] = useState(today);
  const load = useCallback((signal) => api('/staff/bookings?staffId=' + profile.id, { signal }), [api, profile.id]);
  const bookings = useResource(load);
  useLiveEvents(['/topic/bookings'], token, () => void bookings.refresh());
  const all = rows(bookings.data);
  const weekDays = Array.from({ length: 7 }, (_, index) => shiftDate(week, index));
  const dayBookings = all.filter((booking) => String(booking.bookingTime ?? '').slice(0, 10) === day)
    .sort((left, right) => String(left.bookingTime).localeCompare(String(right.bookingTime)));
  const countForDay = (date) => all.filter((booking) => String(booking.bookingTime ?? '').slice(0, 10) === date).length;
  const moveWeek = (amount) => {
    const offset = Math.max(0, Math.min(6, Math.round((Date.parse(day + 'T00:00:00Z') - Date.parse(week + 'T00:00:00Z')) / 86400000)));
    const next = shiftDate(week, amount);
    setWeek(next);
    setDay(shiftDate(next, offset));
  };
  return <Card style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <View style={{ flex: 1, gap: 3 }}>
        <Heading>Lịch đặt bàn</Heading>
        <Label>{shortDate(week)} – {shortDate(weekDays[6])} · {all.filter((booking) => weekDays.includes(String(booking.bookingTime ?? '').slice(0, 10))).length} lịch trong tuần</Label>
      </View>
      <Button secondary onPress={onOpen}>Mở lịch</Button>
    </View>
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1,
      borderBottomWidth: 1, borderColor: colors.border, paddingVertical: 3 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Tuần trước" onPress={() => moveWeek(-7)} style={{ padding: 7 }}>
        <Text style={{ color: colors.accent, fontSize: 22 }}>‹</Text>
      </Pressable>
      <Text style={{ color: colors.ink, fontSize: 13, fontWeight: '800' }}>{week === mondayOf(today) ? 'Tuần này' : 'Tuần đặt bàn'}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Tuần sau" onPress={() => moveWeek(7)} style={{ padding: 7 }}>
        <Text style={{ color: colors.accent, fontSize: 22 }}>›</Text>
      </Pressable>
    </View>
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {weekDays.map((date, index) => {
        const selected = day === date;
        const count = countForDay(date);
        return <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={`${weekdayLabels[index]} ${shortDate(date)}, ${count} lịch`}
          onPress={() => setDay(date)} style={{ flex: 1, minWidth: 0, minHeight: 58, paddingVertical: 7, borderRadius: 11,
            alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: selected ? colors.accent : colors.tint }}>
          <Text style={{ color: selected ? colors.surface : colors.muted, fontSize: 11, fontWeight: '700' }}>{weekdayLabels[index]}</Text>
          <Text style={{ color: selected ? colors.surface : colors.ink, fontSize: 13, fontWeight: '800' }}>{date.slice(8)}</Text>
          {count > 0 && <Text style={{ color: selected ? colors.surface : colors.accent, fontSize: 10, fontWeight: '700' }}>{count}</Text>}
        </Pressable>;
      })}
    </View>
    <Label>{day === today ? 'Lịch hôm nay' : 'Lịch ngày ' + shortDate(day)}</Label>
    <LoadState resource={bookings} />
    {!bookings.pending && !bookings.error && !dayBookings.length && <Body>Ngày này chưa có lịch đặt bàn.</Body>}
    {dayBookings.map((booking) => {
      const group = booking.groupTables?.length > 1;
      const tables = group ? booking.groupTables.map((table) => table.tableName).join(', ') : booking.tableName;
      const tone = booking.status === 'PENDING' || booking.status === 'CANCEL_REQUESTED' ? 'warning' : 'good';
      return <Pressable key={booking.bookingId ?? booking.id} accessibilityRole="button" onPress={onOpen}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 9,
          paddingVertical: 10, borderTopWidth: 1, borderColor: colors.border }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text numberOfLines={1} style={{ color: colors.ink, fontWeight: '800' }}>{booking.customerName ?? 'Khách đặt bàn'}</Text>
          <Label>{[bookingTime(booking.bookingTime), tables, booking.areaName].filter(Boolean).join(' · ')}</Label>
        </View>
        <StatusPill tone={tone}>{bookingStatuses[booking.status] ?? booking.status}</StatusPill>
      </Pressable>;
    })}
  </Card>;
}

function StaffActivityToolbar({ role, tools, active, pendingCalls, onSelect }) {
  const labels = {
    tables: role === 'CASHIER' ? 'Tại bàn' : 'Khu vực & bàn',
    bookings: 'Lịch đặt bàn',
    takeaway: 'Mang về',
    invoices: 'Hóa đơn trong ca',
    vouchers: 'Thu chi',
  };
  const glyphs = { tables: '⌂', bookings: '▦', takeaway: '↗', invoices: '▤', vouchers: '₫' };
  const ids = role === 'CASHIER' ? ['tables', 'bookings', 'takeaway', 'invoices', 'vouchers'] : ['tables', 'bookings', 'takeaway'];
  const actions = ids.filter((id) => tools.some((tool) => tool.id === id));
  if (!actions.length) return null;
  return <View style={styles.staffActivityToolbar}>
    {actions.map((id) => {
      const selected = active === id;
      const count = id === 'tables' && pendingCalls.length ? pendingCalls.length : null;
      return <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onSelect(id)}
        style={({ pressed }) => [styles.staffActivityAction, selected && styles.staffActivityActionSelected, pressed && styles.pressed]}>
        <Text style={[styles.staffActivityActionGlyph, selected && styles.staffActivityActionGlyphSelected]}>{glyphs[id]}</Text>
        <Text numberOfLines={1} style={[styles.staffActivityActionText, selected && styles.staffActivityActionTextSelected]}>{labels[id]}</Text>
        {count != null && <Text style={[styles.staffActivityActionCount, selected && styles.staffActivityActionCountSelected]}>{count}</Text>}
      </Pressable>;
    })}
  </View>;
}

function ManagementHome({ profile, connected, canOperate, canViewReport, pendingCalls, tools, Management, onSelect }) {
  const owner = profile.roleName === 'OWNER';
  const dateLabel = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
  const quickActions = [
    ...(canOperate ? [{ id: 'tables', label: 'Bàn & đơn', caption: pendingCalls.length
      ? `${pendingCalls.length} bàn đang cần hỗ trợ` : 'Sơ đồ bàn và hoạt động phục vụ' }] : []),
    ...(canViewReport ? [{ id: 'weekly-report', label: 'Thống kê tuần', caption: owner
      ? 'Doanh thu và tình hình bán hàng' : 'Số lượng món, topping và hóa đơn' }] : []),
    ...(Management ? [{ id: 'manage', label: 'Quản lý cửa hàng', caption: 'Thực đơn, nhân sự và thiết lập' }] : []),
    ...(!canOperate && tools.some(({ id }) => id === 'barista') ? [{ id: 'barista', label: 'Quầy pha chế', caption: 'Hóa đơn đang chờ thực hiện' }] : []),
  ];
  return <Scene>
    <View style={[styles.managementHero, owner ? styles.ownerManagementHero : styles.managerManagementHero]}>
      <View style={styles.managementHeroTop}>
        <Text style={[styles.managementDate, owner && styles.ownerManagementDate]}>{dateLabel}</Text>
        <StatusPill tone={connected ? 'good' : 'warning'}>{connected ? 'Trực tuyến' : 'Đang kết nối'}</StatusPill>
      </View>
      <Text accessibilityRole="header" style={[styles.managementHeroTitle, !owner && styles.managerManagementHeroTitle]}>{owner ? 'Điều hành cửa hàng' : 'Trung tâm quản lý'}</Text>
      <Text style={[styles.managementHeroSubtitle, !owner && styles.managerManagementHeroSubtitle]}>{profile.fullName ? `Xin chào ${profile.fullName}. ` : ''}{owner
        ? 'Nắm nhanh hoạt động và các công việc cần xử lý tại MOON COFFEE.'
        : 'Mở nhanh nghiệp vụ được cấp quyền và theo dõi công việc trong tuần.'}</Text>
    </View>

    <View style={styles.managementSectionHead}>
      <View style={styles.managementSectionCopy}>
        <Heading>Lối tắt công việc</Heading>
        <Label>Các mục thường dùng theo quyền tài khoản</Label>
      </View>
      <Text style={styles.managementToolCount}>{quickActions.length}</Text>
    </View>
    {!!quickActions.length && <TileGrid tiles={quickActions} onSelect={onSelect} />}

    {canOperate && <View style={styles.managementStatusCard}>
      <View style={styles.managementStatusIcon}><Text style={styles.managementStatusGlyph}>{pendingCalls.length ? '!' : '✓'}</Text></View>
      <View style={styles.managementStatusCopy}>
        <Text style={styles.managementStatusTitle}>{pendingCalls.length ? `${pendingCalls.length} yêu cầu cần hỗ trợ` : 'Hoạt động đang ổn định'}</Text>
        <Text style={styles.managementStatusBody}>{pendingCalls.length
          ? 'Mở khu vực bàn để xem khách đang gọi nhân viên.'
          : 'Chưa có bàn nào gọi nhân viên hỗ trợ.'}</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => onSelect('tables')} style={styles.managementStatusAction}>
        <Text style={styles.managementStatusActionText}>Mở</Text>
      </Pressable>
    </View>}
  </Scene>;
}

function Operations({ app, icon, cover, session, staff, Report, Management }) {
  const { api } = session;
  const { profile, token } = session.session;
  const [view, setView] = useState('home');
  const [auditOpen, setAuditOpen] = useState(false);
  const [socketOpen, setSocketOpen] = useState(false);
  const [attendanceExpanded, setAttendanceExpanded] = useState(false);
  const [recentAudit, setRecentAudit] = useState([]);
  const [socketNotices, setSocketNotices] = useState([]);
  const [orderCart, setOrderCart] = useState(null);
  const [ringSequence, setRingSequence] = useState(0);
  const ringedEvents = useRef(new Set());
  const bellMotion = useRef(new Animated.Value(0)).current;
  const bellPlayer = useAudioPlayer(notificationBellSound);
  const { isLoaded: bellSoundLoaded } = useAudioPlayerStatus(bellPlayer);
  const [focusTableId, setFocusTableId] = useState(null);
  const [rejectingRequest, setRejectingRequest] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const waiter = profile.roleName === 'WAITER';
  const cashier = profile.roleName === 'CASHIER';
  const barista = profile.roleName === 'BARISTA';
  const has = (permission) => profile.permissions?.includes(permission);
  const permission = waiter ? 'WAITER_ACTIVITY' : cashier ? 'CASHIER_ACTIVITY' : 'TABLE_ACTIVITY_VIEW';
  const canOperate = !barista && has(permission);
  const canViewSchedule = staff && has('STAFF_SCHEDULE_VIEW');
  const loadAttendance = useCallback((signal) => canViewSchedule
    ? api(`/staff/attendance/my-schedule/${profile.id}`, { signal }) : Promise.resolve([]), [api, canViewSchedule, profile.id]);
  const attendance = useResource(loadAttendance);
  const attendanceAction = useAction(attendance.refresh);
  const todaysShifts = rows(attendance.data?.schedules ?? attendance.data).filter((entry) =>
    entry.workDate === shopDate() || entry.canCheckIn || entry.canCheckOut);
  const clockedIn = canViewSchedule && todaysShifts.some((entry) => entry.canCheckOut || entry.status === 'IN_PROGRESS' ||
    (!!(entry.actualCheckIn ?? entry.checkInTime) && !(entry.actualCheckOut ?? entry.checkOutTime)));
  const systemAudit = ['ADMIN', 'OWNER'].includes(profile.roleName);
  const manager = profile.roleName === 'MANAGER';
  const auditDestination = `${auditTopic}${profile.id}`;
  const ringFor = (key) => {
    if (ringedEvents.current.has(key)) return;
    ringedEvents.current.add(key);
    if (ringedEvents.current.size > 100) ringedEvents.current = new Set([...ringedEvents.current].slice(-50));
    setRingSequence((sequence) => sequence + 1);
  };
  const loadAudit = useCallback((signal) => auditOpen
    ? api('/audit-logs/my?size=15', { signal }) : Promise.resolve(null), [api, auditOpen]);
  const audit = useResource(loadAudit);
  const canReviewSchedule = !staff && has('SCHEDULE_REQUEST_APPROVE');
  const loadRequests = useCallback((signal) => staff && canViewSchedule
    ? api(`/staff/attendance/swap-requests/incoming/${profile.id}`, { signal })
    : canReviewSchedule ? api('/admin/schedules/requests', { signal }) : Promise.resolve([]),
  [api, canReviewSchedule, canViewSchedule, profile.id, staff]);
  const requests = useResource(loadRequests);
  const requestAction = useAction(requests.refresh);
  const loadCalls = useCallback((signal) => canOperate && (!staff || clockedIn)
    ? api(callsPath + '/calls', { signal }) : Promise.resolve([]), [api, canOperate, clockedIn, staff]);
  const calls = useResource(loadCalls);
  const pendingCalls = rows(calls.data);
  const canViewReport = Report && (profile.roleName === 'MANAGER' || has('REVENUE_VIEW') || has('INVOICE_VIEW'));
  const canBarista = barista && ['BARISTA_QUEUE_VIEW', 'BARISTA_MENU_VIEW', 'BARISTA_MENU_TOGGLE', 'BARISTA_STOCK_UPDATE'].some(has);
  const tools = [
    ...(canOperate ? tabs : []),
    ...(canBarista ? [{ id: 'barista', label: 'Quầy pha chế' }] : []),
    ...(canViewSchedule ? [{ id: 'schedule', label: 'Lịch làm việc' }] : []),
    ...(staff && has('STAFF_SALARY_VIEW') ? [{ id: 'salary', label: 'Lương của tôi' }] : []),
    ...(cashier && canOperate ? [{ id: 'invoices', label: 'Hóa đơn trong ca' }] : []),
    ...(!waiter && !barista && (has('CASH_VOUCHER_VIEW') || has('CASH_VOUCHER_CREATE')) ? [{ id: 'vouchers', label: 'Phiếu thu chi' }] : []),
    ...(canViewReport ? [{ id: 'weekly-report', label: 'Thống kê tuần' }] : []),
    ...(Management && (!staff || has('STAFF_NEWS')) ? [{ id: 'manage', label: staff ? 'Tin tức' : 'Quản lý quán' }] : []),
  ];
  const dock = staff
    ? [{ id: 'home', label: 'Trang chủ' }, { id: 'activity', label: 'Hoạt động' },
      ...(Management && has('STAFF_NEWS') ? [{ id: 'manage', label: 'Tin tức' }] : []), { id: 'account', label: 'Tôi' }]
    : [{ id: 'home', label: 'Trang chủ' }, ...(canOperate ? [{ id: 'tables', label: 'Bàn & đơn' }] : canBarista ? [{ id: 'barista', label: 'Pha chế' }] : []),
      ...(canViewReport ? [{ id: 'weekly-report', label: 'Thống kê' }] : []),
      ...(Management ? [{ id: 'manage', label: 'Quản lý' }] : []), { id: 'account', label: 'Hồ sơ' }];
  const active = tools.some(({ id }) => id === view) || dock.some(({ id }) => id === view) ? view : 'home';
  const roleLabels = { WAITER: 'Nhân viên phục vụ', CASHIER: 'Nhân viên thu ngân', BARISTA: 'Nhân viên pha chế', OWNER: 'Chủ quán', MANAGER: 'Quản lý cửa hàng' };
  const events = [...new Set(staff
    ? [waiter ? '/topic/waiters' : cashier ? '/topic/cashiers' : '/topic/bartender', canOperate && '/topic/waiters']
    : ['/topic/management/activity'])];
  const connected = useLiveEvents([...events, auditDestination, systemAudit && auditTopic + 'admin',
    (systemAudit || manager) && (profile.roleName === 'ADMIN' || has('CASH_VOUCHER_VIEW')) && auditTopic + 'cash-vouchers'], token, (event, destination) => {
    if (destination.startsWith(auditTopic)) {
      if (destination !== auditDestination && [event.actorId, event.recipientId].some(
        (id) => id != null && String(id) === String(profile.id))) return;
      if (event.id && event.message) {
        ringFor(`audit:${destination}:${event.id}`);
        setRecentAudit((previous) => [event, ...previous.filter((entry) => entry.id !== event.id)].slice(0, 15));
      }
      void requests.refresh();
      if (auditOpen) void audit.refresh();
      return;
    }
    const eventType = String(event.type ?? event.action ?? 'NOTIFICATION').toUpperCase();
    const notificationTopic = staff
      ? (waiter && destination === '/topic/waiters') || (cashier && destination === '/topic/cashiers') ||
        (barista && destination === '/topic/bartender')
      : destination === '/topic/management/activity';
    if (notificationTopic && event.message && !eventType.startsWith('CASH_VOUCHER_') &&
        !(waiter && eventType === 'ITEM_SERVED') && !(canOperate && eventType === 'CALL_WAITER')) {
      const notice = {
        id: event.id ?? `${eventType}-${event.tableId ?? ''}-${event.orderId ?? ''}-${Date.now()}`,
        type: eventType,
        message: event.message,
        tableId: event.tableId ?? null,
        orderId: event.orderId ?? null,
        createdAt: event.createdAt ?? new Date().toISOString(),
      };
      ringFor(`notice:${destination}:${notice.id}`);
      setSocketNotices((previous) => [notice, ...previous.filter((entry) => entry.id !== notice.id)].slice(0, 30));
    }
    if (['CALL_WAITER', 'CALL_WAITER_RESOLVED', 'TABLE_RELEASED', 'TABLE_TRANSFERRED'].includes(eventType)) {
      if (canOperate) ringFor(`call:${destination}:${event.id ?? `${eventType}-${event.tableId ?? ''}-${event.createdAt ?? ''}`}`);
      if (canOperate && (!staff || clockedIn)) void calls.refresh();
      if (eventType.startsWith('CALL_WAITER') && canOperate) return;
    }
  });
  useEffect(() => {
    if (canOperate && (!staff || clockedIn) && connected) void calls.refresh();
    if (auditOpen && connected) void audit.refresh();
    if (socketOpen && connected) {
      void requests.refresh();
      void calls.refresh();
    }
  }, [audit.refresh, calls.refresh, canOperate, clockedIn, connected, auditOpen, socketOpen, requests.refresh, staff]);
  useEffect(() => {
    if (!canOperate || staff && !clockedIn) return;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void calls.refresh();
    });
    const timer = setInterval(() => void calls.refresh(), 30_000);
    return () => { subscription.remove(); clearInterval(timer); };
  }, [calls.refresh, canOperate, clockedIn, staff]);

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
  }, []);
  useEffect(() => {
    if (!ringSequence || !bellSoundLoaded || AppState.currentState !== 'active') return;
    bellMotion.setValue(0);
    Animated.sequence([-1, 1, -0.65, 0.45, 0].map((toValue) => Animated.timing(bellMotion, {
      toValue, duration: 85, useNativeDriver: Platform.OS !== 'web',
    }))).start();
    let active = true;
    const ring = async () => {
      try {
        await bellPlayer.seekTo(0);
        if (active && AppState.currentState === 'active') bellPlayer.play();
      } catch { /* Keep the visible badge and animation if audio is unavailable. */ }
    };
    void ring();
    return () => { active = false; };
  }, [bellMotion, bellPlayer, bellSoundLoaded, ringSequence]);

  const auditRows = [...new Map([...recentAudit, ...rows(audit.data)].map((entry) => [entry.id, entry])).values()]
    .sort((a, b) => b.id - a.id).slice(0, 15);
  const requestRows = rows(requests.data);
  const requestNotifications = requestRows.map((entry) => ({ kind: 'request', entry,
    key: entry.requesterScheduleId ?? entry.scheduleId ?? entry.registrationId ?? entry.id,
    createdAt: entry.createdAt ?? entry.requestedAt ?? entry.created_at ?? new Date().toISOString() }));
  const operationNotifications = socketNotices.map((entry) => ({ kind: 'socket', entry, key: entry.id, createdAt: entry.createdAt }));
  const callNotifications = canOperate && (!staff || clockedIn) ? pendingCalls.map((entry) => ({ kind: 'call', entry,
    key: entry.callId ?? entry.tableId, createdAt: entry.createdAt })) : [];
  const socketItems = [...callNotifications, ...requestNotifications, ...operationNotifications].sort((left, right) =>
    (Date.parse(right.createdAt ?? '') || 0) - (Date.parse(left.createdAt ?? '') || 0));
  const watchRequests = canReviewSchedule || staff && canViewSchedule;
  const auditCount = recentAudit.length;
  const socketCount = requestRows.length + socketNotices.length + callNotifications.length;
  const respondToRequest = (entry, accept, reason = '') => {
    const id = entry.requesterScheduleId ?? entry.scheduleId ?? entry.registrationId ?? entry.id;
    const run = staff
      ? () => api(`/staff/attendance/swap/${id}/respond`, { method: 'PATCH', body: { accept, targetUserId: profile.id } })
      : () => api(`/admin/schedules/requests/${id}/${accept ? 'approve' : 'reject'}` + query(accept
        ? { requestType: entry.requestType, adminId: profile.id }
        : { reason, adminId: profile.id }), { method: 'PUT' });
    requestAction.run(run, accept ? 'Đã chấp nhận yêu cầu.' : 'Đã từ chối yêu cầu.', () => {
      setRejectingRequest(null);
      setRejectReason('');
      void requests.refresh();
    });
  };
  const operationalProps = { api, profile, token, icon, waiter, onBack: () => setView('home'), onCartDockChange: setOrderCart };
  const activityTools = tools.filter(({ id }) => ['tables', 'bookings', 'takeaway', 'barista', 'invoices', 'vouchers'].includes(id));
  const isOperations = tabs.some(({ id }) => id === active);
  const isStaffActivityRoute = staff && activityTools.some(({ id }) => id === active);
  const activityLocked = staff && (active === 'activity' || isStaffActivityRoute) && !clockedIn;
  const shortcuts = tools.filter(({ id }) => !tabs.some((tab) => tab.id === id) && !dock.some((tab) => tab.id === id));
  const activeTool = tools.find(({ id }) => id === active);
  const personalTools = tools.filter(({ id }) => ['salary', 'schedule'].includes(id));
  const cashierQuickTools = cashier && clockedIn
    ? tools.filter(({ id }) => ['invoices', 'vouchers'].includes(id)) : [];
  const defaultActivity = barista ? (canBarista ? 'barista' : 'activity') : canOperate ? 'tables' : 'activity';
  const showSocketBell = staff
    ? active === 'activity' || isStaffActivityRoute
    : isOperations && canOperate;
  return <Screen key={active} app={app} icon={icon} workspaceRole={staff ? roleLabels[profile.roleName] ?? 'Nhân viên' : roleLabels[profile.roleName] ?? 'Quản lý'}
    bottomNavigation={<View>
      {showSocketBell && <View style={styles.bottomDockTools}>
        {orderCart && <View style={styles.orderCartSlot}>{orderCart}</View>}
        <Pressable accessibilityRole="button" accessibilityLabel={socketCount ? `Thông báo, ${socketCount} mục chưa xem` : 'Thông báo'}
          onPress={() => { setSocketOpen(true); void requests.refresh(); void calls.refresh(); }}
          style={({ pressed }) => [styles.socketBell, styles.socketBellDocked, !orderCart && styles.socketBellAlone, pressed && styles.pressed]}>
          <Animated.View accessible={false} style={[styles.socketBellGlyph, { transform: [{ rotate: bellMotion.interpolate({
            inputRange: [-1, 1], outputRange: ['-17deg', '17deg'],
          }) }] }]}><View style={styles.bellDome} /><View style={styles.bellBase} /><View style={styles.bellDot} /></Animated.View>
          {socketCount > 0 && <Text style={styles.socketBellCount}>{socketCount > 99 ? '99+' : socketCount}</Text>}
        </Pressable>
      </View>}
      <Tabs bottom tabs={dock} active={staff && (active === 'activity' || isStaffActivityRoute) ? 'activity' : isOperations ? 'tables' : active}
        onSelect={(id) => setView(id === 'activity' ? defaultActivity : id)} />
    </View>}
    actions={<Pressable accessibilityRole="button" accessibilityLabel={auditCount ? `Nhật ký audit, ${auditCount} mục mới` : 'Nhật ký audit'}
      onPress={() => { setAuditOpen(true); void audit.refresh(); }}
      style={({ pressed }) => [styles.bell, pressed && styles.pressed]}>
      <Animated.View accessible={false} style={[styles.bellGlyph, { transform: [{ rotate: bellMotion.interpolate({
        inputRange: [-1, 1], outputRange: ['-17deg', '17deg'],
      }) }] }]}>
        <View style={styles.bellDome} /><View style={styles.bellBase} /><View style={styles.bellDot} />
      </Animated.View>
      {auditCount > 0 && <Text style={styles.bellCount}>{auditCount > 99 ? '99+' : auditCount}</Text>}
    </Pressable>}>
    {active === 'home' && staff ? <Scene>
      <ImageBackground source={cover} resizeMode="cover" imageStyle={styles.cafeImage} style={styles.cafeHero}>
        <View style={styles.cafeShade} />
        <View style={styles.cafeCaption}>
          <Text style={styles.cafeEyebrow}>MOON COFFEE · ĐÀ NẴNG</Text>
          <Text style={styles.cafeTitle}>Chào {profile.fullName?.split(' ')[0] ?? 'bạn'}</Text>
          <Text style={styles.cafeSubtitle}>Chúc bạn có một ca làm thuận lợi.</Text>
        </View>
      </ImageBackground>
      {canViewSchedule
        ? <StaffAttendance api={api} profile={profile} state={attendance} action={attendanceAction} compact expandedInitially={attendanceExpanded} />
        : <Card><Heading>Chấm công</Heading><Body>Tài khoản của bạn chưa được cấp quyền xem lịch và chấm công.</Body></Card>}
      {!!personalTools.length && <View style={styles.section}>
        <Heading>Công việc cá nhân</Heading>
        <TileGrid columns={2} tiles={personalTools} onSelect={setView} />
      </View>}
      {cashier && canOperate && <CashierBookingPreview api={api} profile={profile} token={token} onOpen={() => setView('bookings')} />}
      {!!cashierQuickTools.length && <View style={styles.section}>
        <Heading>Nghiệp vụ thu ngân</Heading>
        <TileGrid columns={2} tiles={cashierQuickTools} onSelect={setView} />
      </View>}
    </Scene> : active === 'home' && app === 'MoonManager' ? <ManagementHome profile={profile} connected={connected}
      canOperate={canOperate} canViewReport={canViewReport} pendingCalls={pendingCalls} tools={tools}
      Management={Management} onSelect={setView} /> : active === 'home' && <Scene>
      <View style={styles.welcome}>
        <View style={styles.welcomeTop}>
          <View style={styles.welcomeCopy}>
            <Text style={styles.welcomeEyebrow}>{profile.roleName === 'OWNER' ? 'MOON COFFEE · CHỦ QUÁN' : 'MOON COFFEE · QUẢN LÝ'}</Text>
            <Text accessibilityRole="header" style={styles.name}>Xin chào, {profile.fullName}</Text>
            <Text style={styles.role}>{roleLabels[profile.roleName] ?? 'Không gian quản trị'}</Text>
          </View>
          <View style={styles.welcomeMark}><Image source={icon} style={styles.welcomeLogo} /></View>
        </View>
        <View style={styles.welcomeFooter}>
          <StatusPill tone={connected ? 'good' : 'warning'}>{connected ? 'Đã kết nối' : 'Đang kết nối'}</StatusPill>
          <Text style={styles.welcomeHint}>Theo dõi và điều hành hoạt động cửa hàng</Text>
        </View>
      </View>
      {canOperate && <View style={styles.section}><Heading>Vận hành quán</Heading>
        <TileGrid columns={2} tiles={tabs.map((tool) => tool.id === 'tables' && pendingCalls.length
          ? { ...tool, caption: `${pendingCalls.length} bàn gọi` } : tool)} onSelect={setView} />
      </View>}
      {shortcuts.length > 0 && <View style={styles.section}>
        <View style={{ gap: 2 }}><Heading>Công cụ quản lý</Heading><Label>Các mục được hiển thị theo quyền của tài khoản.</Label></View>
        <TileGrid tiles={shortcuts} onSelect={setView} />
      </View>}
      {!tools.length && <Body>Tài khoản này chưa được cấp quyền xem hoạt động của quán.</Body>}
    </Scene>}
    {active === 'activity' && staff && !activityLocked && <Scene>
      <Card style={styles.activityUnavailable}>
        <Heading>Hoạt động trong ca</Heading>
        <Body>Tài khoản này chưa được cấp quyền truy cập các nghiệp vụ hoạt động.</Body>
      </Card>
    </Scene>}
    {activityLocked && <Scene>
      <Card style={styles.attendanceGate}>
        <View style={styles.gateMark}><Text style={styles.gateMarkText}>✓</Text></View>
        <Heading>{!canViewSchedule ? 'Chưa được cấp quyền chấm công' : attendance.pending ? 'Đang kiểm tra ca làm' : 'Chấm công để tiếp tục'}</Heading>
        <Body>{!canViewSchedule ? 'Liên hệ quản lý để được cấp quyền xem ca và chấm công.' : attendance.error
          ? 'Chưa tải được trạng thái ca làm. Làm mới rồi thử lại.'
          : 'Bạn cần chấm công vào ca hiện tại trước khi mở các hoạt động của nhân viên.'}</Body>
        {attendance.error && <Button secondary onPress={() => void attendance.refresh()}>Thử lại</Button>}
        {canViewSchedule && <Button onPress={() => { setAttendanceExpanded(true); setView('home'); }}>Mở chấm công</Button>}
      </Card>
    </Scene>}
    {staff && canOperate && isStaffActivityRoute && clockedIn && <StaffActivityToolbar
      role={profile.roleName} tools={tools} active={active} pendingCalls={pendingCalls} onSelect={setView} />}
    {!staff && canOperate && isOperations && <Tabs stretch tabs={tabs} active={active} onSelect={setView} />}
    {activeTool && !staff && !isOperations && !['schedule', 'salary'].includes(active)
      && !dock.some(({ id }) => id === active) && <View style={styles.back}>
      <BackButton label="Trang chủ" onPress={() => setView('home')} />
    </View>}
    {canOperate && (!staff || clockedIn) && active === 'tables' && <Tables {...operationalProps} pendingCalls={pendingCalls}
      refreshCalls={calls.refresh} focusTableId={focusTableId} onFocusTableHandled={() => setFocusTableId(null)} />}
    {canOperate && (!staff || clockedIn) && active === 'bookings' && <Bookings {...operationalProps} />}
    {canOperate && (!staff || clockedIn) && active === 'takeaway' && <Takeaway {...operationalProps} />}
    {canBarista && (!staff || clockedIn) && active === 'barista' && <BaristaDesk {...operationalProps} />}
    {active === 'schedule' && <StaffSchedule api={api} profile={profile} />}
    {active === 'salary' && <StaffSalary api={api} profile={profile} />}
    {active === 'invoices' && <CashierShiftInvoices api={api} profile={profile} />}
    {active === 'vouchers' && <CashVouchers api={api} profile={profile} review={!staff} />}
    {canViewReport && active === 'weekly-report' && <Report api={api} profile={profile} />}
    {active === 'manage' && Management && (!staff || has('STAFF_NEWS')) && <Management {...operationalProps} />}
    {active === 'manage' && staff && !has('STAFF_NEWS') && <Scene><Card><Heading>Tin tức</Heading><Body>Tài khoản của bạn chưa được cấp quyền xem tin tức.</Body></Card></Scene>}
    {active === 'account' && <Profile session={session} icon={icon}
      showSalary={staff && has('STAFF_SALARY_VIEW')} onOpenSalary={staff && has('STAFF_SALARY_VIEW') ? () => setView('salary') : undefined} />}
    {auditOpen && <Sheet title="Nhật ký audit" onClose={() => setAuditOpen(false)}>
      {(audit.error || audit.pending && audit.data === null) && <LoadState resource={audit} />}
      {!auditRows.length && !audit.pending && !audit.error && <Body>Chưa có nhật ký hoạt động.</Body>}
      {auditRows.map((entry) => <Card key={'audit-' + entry.id} style={styles.auditRow}>
        <Body>{entry.message}</Body><Label>{bookingTime(entry.createdAt)}</Label>
      </Card>)}
    </Sheet>}
    {socketOpen && <Sheet title="Thông báo" onClose={() => setSocketOpen(false)}>
      {socketNotices.length > 0 && <View style={styles.noticeToolbar}>
        <Label>{socketNotices.length} thông báo hoạt động</Label>
        <Button secondary onPress={() => setSocketNotices([])}>Xóa tất cả</Button>
      </View>}
      {watchRequests && (requests.error || requests.pending && requests.data === null) && <LoadState resource={requests} />}
      {canOperate && (!staff || clockedIn) && (calls.error || calls.pending && calls.data === null) && <LoadState resource={calls} />}
      <ActionNotice action={requestAction} />
      {!socketItems.length && !requests.pending && !calls.pending && !requests.error && !calls.error && <Body>Chưa có thông báo hoạt động mới.</Body>}
      {socketItems.map((item) => {
        if (item.kind === 'call') return <Card key={'call-' + item.key} style={styles.auditRow}>
          <Heading>{item.entry.tableName ?? `Bàn ${item.entry.tableId}`} · {item.entry.areaName ?? 'Đang gọi nhân viên'}</Heading>
          <Body>{item.entry.message ?? 'Bàn đang cần nhân viên hỗ trợ.'}</Body>
          <Button secondary onPress={() => { setSocketOpen(false); setFocusTableId(item.entry.tableId); setView('tables'); }}>Mở bàn</Button>
        </Card>;
        if (item.kind === 'socket') return <Card key={'socket-' + item.key} style={styles.auditRow}>
          <Body>{item.entry.message}</Body><Label>{bookingTime(item.entry.createdAt)}</Label>
          {item.entry.tableId != null && canOperate && (!staff || clockedIn) && <Button secondary onPress={() => {
            setSocketNotices((previous) => previous.filter((entry) => entry.id !== item.entry.id));
            setSocketOpen(false);
            setFocusTableId(item.entry.tableId);
            setView('tables');
          }}>Mở bàn</Button>}
          <Button secondary onPress={() => setSocketNotices((previous) => previous.filter((entry) => entry.id !== item.entry.id))}>Đã xem</Button>
        </Card>;
        const entry = item.entry;
        const id = item.key;
        const rejecting = rejectingRequest === String(id);
        return <Card key={'request-' + id} style={styles.auditRow}>
          <Heading>{entry.requesterName ?? entry.fullName ?? entry.staffName ?? 'Yêu cầu cần phản hồi'}</Heading>
          <Body>{entry.shiftName}{entry.workDate ? ' · ' + entry.workDate : ''}{entry.reason ? '\nLý do: ' + entry.reason : ''}</Body>
          {rejecting && !staff && <Field text="Lý do từ chối" value={rejectReason} onChangeText={setRejectReason} />}
          {rejecting && !staff
            ? <View style={styles.requestActions}>
              <Button secondary onPress={() => { setRejectingRequest(null); setRejectReason(''); }}>Hủy</Button>
              <Button disabled={requestAction.pending || !rejectReason.trim()} onPress={() => respondToRequest(entry, false, rejectReason.trim())}>Từ chối</Button>
            </View>
            : <View style={styles.requestActions}>
              <Button disabled={requestAction.pending} onPress={() => respondToRequest(entry, true)}>Chấp nhận</Button>
              <Button secondary disabled={requestAction.pending} onPress={() => staff
                ? respondToRequest(entry, false)
                : (setRejectingRequest(String(id)), setRejectReason(''))}>Từ chối</Button>
            </View>}
        </Card>;
      })}
    </Sheet>}
  </Screen>;
}

export default function WorkspaceApp({ app, icon, cover, staff = false, Report, Management }) {
  const portal = staff ? portals.staff : portals.manager;
  const session = useSession(app, portal);
  if (session.session) return <WorkspaceAppearance>
    <Operations app={app} icon={icon} cover={cover} session={session} staff={staff} Report={Report} Management={Management} />
  </WorkspaceAppearance>;
  return <WorkspaceAppearance><SafeAreaProvider>
    <SafeAreaView style={styles.authScreen}>
      <StatusBar barStyle="dark-content" />
      <View pointerEvents="none" style={styles.authGlowTop} />
      <View pointerEvents="none" style={styles.authGlowBottom} />
      <ScrollView contentContainerStyle={styles.authLayout} automaticallyAdjustKeyboardInsets
        keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.authIntro}>
          <Text style={styles.authEyebrow}>KHÔNG GIAN LÀM VIỆC</Text>
          <Text style={styles.authWelcome}>{staff ? 'Mỗi ca làm, trọn trải nghiệm.' : 'Một góc nhìn, cả cửa hàng.'}</Text>
        </View>
        <View style={styles.authCard}>
          {session.restoring ? <Loading /> : <Login session={session} title="Đăng nhập" mark={icon} brand={app}
            subtitle={staff ? 'Dành cho phục vụ, pha chế và thu ngân' : 'Dành cho chủ quán và quản lý'} />}
        </View>
        <Text style={styles.authFootnote}>MOON COFFEE  ·  ĐÀ NẴNG</Text>
      </ScrollView>
    </SafeAreaView>
  </SafeAreaProvider></WorkspaceAppearance>;
}

const styles = StyleSheet.create({
  authScreen: { flex: 1, backgroundColor: '#f6eee1', overflow: 'hidden' },
  authGlowTop: { position: 'absolute', width: 340, height: 340, borderRadius: 170, top: -190, right: -80, backgroundColor: '#ead6b6' },
  authGlowBottom: { position: 'absolute', width: 300, height: 300, borderRadius: 150, bottom: -190, left: -110, backgroundColor: '#efe0c9' },
  authLayout: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 28, gap: 14 },
  authIntro: { width: '100%', maxWidth: 440, gap: 6, paddingHorizontal: 3, marginBottom: 2 },
  authEyebrow: { color: '#a47a48', fontSize: 10, fontWeight: '800', letterSpacing: 2 },
  authWelcome: { color: '#3b281e', fontSize: 23, lineHeight: 29, fontFamily: 'Georgia' },
  authFootnote: { marginTop: 2, color: '#977b5d', fontSize: 10, fontWeight: '800', letterSpacing: 1.7 },
  authCard: { width: '100%', maxWidth: 440, alignSelf: 'center', borderRadius: 25, overflow: 'hidden',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: '#ead8bd', boxShadow: '0px 18px 46px #3d281c20' },
  welcome: { backgroundColor: '#3b281e', borderRadius: 22, padding: 18, gap: 14, overflow: 'hidden' },
  welcomeTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  welcomeCopy: { flex: 1, minWidth: 0, gap: 4 },
  welcomeEyebrow: { color: '#d3ad77', fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 1.3 },
  role: { color: '#efd3ab', fontSize: 13, fontWeight: '700' },
  name: { color: '#fff7e9', fontSize: 24, lineHeight: 31, fontWeight: '700' },
  welcomeMark: { width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#c99e60', borderWidth: 1, borderColor: '#e9c98f' },
  welcomeLogo: { width: 48, height: 48, borderRadius: 24 },
  welcomeFooter: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 9, paddingTop: 11, borderTopWidth: 1, borderTopColor: '#ffffff24' },
  welcomeHint: { color: '#ead9c4', fontSize: 12, lineHeight: 17, flexShrink: 1 },
  managementHero: { padding: 17, gap: 8, borderRadius: 22, borderWidth: 1, overflow: 'hidden', boxShadow: '0px 10px 24px #39251914' },
  ownerManagementHero: { backgroundColor: '#3b281e', borderColor: '#5a3d2b' },
  managerManagementHero: { backgroundColor: '#fffaf2', borderColor: '#e5d4bd' },
  managementHeroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  managementDate: { color: '#a4825e', fontSize: 11, lineHeight: 16, fontWeight: '700', flexShrink: 1 },
  ownerManagementDate: { color: '#e3c695' },
  managementHeroTitle: { color: '#fff8ec', fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.45 },
  managerManagementHeroTitle: { color: '#3b281e' },
  managementHeroSubtitle: { maxWidth: 370, color: '#ead9c4', fontSize: 13, lineHeight: 19 },
  managerManagementHeroSubtitle: { color: '#745b47' },
  managementSectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 },
  managementSectionCopy: { flex: 1, gap: 2 },
  managementToolCount: { minWidth: 30, height: 30, overflow: 'hidden', borderRadius: 15, backgroundColor: '#f0e2cc', color: '#6c4328', fontSize: 13, lineHeight: 30, fontWeight: '900', textAlign: 'center' },
  managementStatusCard: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13, borderRadius: 17,
    backgroundColor: '#fffaf2', borderWidth: 1, borderColor: '#e5d4bd' },
  managementStatusIcon: { width: 35, height: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: '#e8f0e8' },
  managementStatusGlyph: { color: '#36584b', fontSize: 17, fontWeight: '900' },
  managementStatusCopy: { flex: 1, minWidth: 0, gap: 2 },
  managementStatusTitle: { color: '#3b281e', fontSize: 13, fontWeight: '800' },
  managementStatusBody: { color: '#745b47', fontSize: 11, lineHeight: 16 },
  managementStatusAction: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f0e2cc' },
  managementStatusActionText: { color: '#6c4328', fontSize: 12, fontWeight: '900' },
  cafeHero: { height: 178, justifyContent: 'flex-end', overflow: 'hidden', borderRadius: 18,
    backgroundColor: '#b48a5c', borderWidth: 1, borderColor: '#e4cfb0' },
  cafeImage: { borderRadius: 17 },
  cafeShade: { ...StyleSheet.absoluteFillObject, backgroundColor: '#1b10094d' },
  cafeCaption: { gap: 3, paddingHorizontal: 15, paddingVertical: 13 },
  cafeEyebrow: { color: '#f2d7a8', fontSize: 9, lineHeight: 13, fontWeight: '800', letterSpacing: 1.2 },
  cafeTitle: { color: '#fffaf2', fontSize: 24, lineHeight: 29, fontFamily: 'Georgia', fontWeight: '700' },
  cafeSubtitle: { color: '#fff8ed', fontSize: 12, lineHeight: 17, fontWeight: '600' },
  activityUnavailable: { gap: 7, padding: 16 },
  staffActivityToolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 7, padding: 6,
    borderRadius: 14, borderWidth: 1, borderColor: '#ead8bd', backgroundColor: '#f2e6d3' },
  staffActivityAction: { minHeight: 42, flexGrow: 1, flexShrink: 1, flexBasis: '29%', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingHorizontal: 9, paddingVertical: 7, borderRadius: 11, borderWidth: 1, borderColor: '#ead8bd', backgroundColor: '#fffaf4' },
  staffActivityActionSelected: { borderColor: '#b68b50', backgroundColor: '#3b281e', boxShadow: '0px 2px 6px #39251924' },
  staffActivityActionGlyph: { color: '#80552e', fontSize: 14, fontWeight: '800' },
  staffActivityActionGlyphSelected: { color: '#f0d6ac' },
  staffActivityActionText: { color: '#5c4635', fontSize: 12, fontWeight: '800' },
  staffActivityActionTextSelected: { color: '#fff8ed' },
  staffActivityActionCount: { minWidth: 17, paddingHorizontal: 4, borderRadius: 9, textAlign: 'center', overflow: 'hidden',
    backgroundColor: '#d0a968', color: '#38251a', fontSize: 10, lineHeight: 17, fontWeight: '900' },
  staffActivityActionCountSelected: { backgroundColor: '#fff8ed' },
  attendanceGate: { alignItems: 'center', paddingHorizontal: 18, paddingVertical: 22, gap: 10 },
  gateMark: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f2e4cf' },
  gateMarkText: { color: '#8d5e31', fontSize: 23, fontWeight: '800' },
  section: { gap: 9 },
  back: { alignSelf: 'flex-start' },
  bell: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 12,
    backgroundColor: colors.tint, borderColor: colors.border, borderWidth: 1 },
  socketBell: { width: 42, height: 42, alignSelf: 'flex-end', marginRight: 13, marginTop: 5, marginBottom: 2,
    alignItems: 'center', justifyContent: 'center', borderRadius: 21, borderWidth: 0, backgroundColor: 'transparent' },
  bottomDockTools: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 13, paddingTop: 5, paddingBottom: 3 },
  orderCartSlot: { width: 53, height: 53, flexGrow: 0, flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  socketBellDocked: { alignSelf: 'center', margin: 0 },
  socketBellAlone: { marginLeft: 'auto' },
  socketBellGlyph: { width: 20, height: 22, alignItems: 'center', justifyContent: 'center' },
  socketBellCount: { position: 'absolute', top: -4, right: -4, minWidth: 17, overflow: 'hidden', borderRadius: 9, paddingHorizontal: 4, textAlign: 'center',
    backgroundColor: colors.accent, color: colors.surface, fontSize: 10, lineHeight: 17, fontWeight: '800' },
  bellGlyph: { width: 20, height: 22, alignItems: 'center', justifyContent: 'center' },
  bellDome: { width: 13, height: 13, borderColor: colors.ink, borderWidth: 1.7, borderBottomWidth: 0,
    borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  bellBase: { width: 17, height: 1.7, backgroundColor: colors.ink, borderRadius: 1 },
  bellDot: { width: 4, height: 2, borderRadius: 1, backgroundColor: colors.ink, marginTop: 2 },
  bellCount: { position: 'absolute', top: -5, right: -5, minWidth: 18, height: 18, textAlign: 'center',
    borderRadius: 9, overflow: 'hidden', paddingHorizontal: 3, backgroundColor: colors.accent,
    color: colors.surface, fontSize: 11, lineHeight: 18, fontWeight: '800' },
  call: { backgroundColor: '#fcf0df', borderColor: '#dfbf96' },
  requestActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  auditRow: { gap: 4, paddingVertical: 11 },
  noticeToolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.border },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
