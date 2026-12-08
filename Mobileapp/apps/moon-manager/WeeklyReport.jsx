import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BackButton, Body, Button, Card, colors, Heading, LoadState, Notice, money, Row, Tabs, bookingTime, useAndroidBack, useResource } from '@moon-coffee/mobile-common';
import InvoiceDetail, { invoiceStatuses, orderTypes, paymentMethods } from './InvoiceDetail';
import { fillWeek, invoicesOnDate, invoiceTime, moveDate, startOfStoreWeek, tallySales, weeklyInvoicesPath, weeklyReportPath } from './weeklyStats.mjs';

const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const displayDate = (date) => date.split('-').reverse().join('/');
const shortDate = (date) => date.slice(8) + '/' + date.slice(5, 7);
const formatQuantity = new Intl.NumberFormat('vi-VN');
const compactMoney = (value) => value >= 1000000
  ? (value / 1000000).toFixed(value >= 10000000 ? 0 : 1).replace('.', ',') + 'tr'
  : value >= 1000 ? Math.round(value / 1000) + 'k' : String(value);
const totalQuantity = (rows) => rows.reduce((sum, row) => sum + row.quantity, 0);
const reportTabs = [{ id: 'invoices', label: 'Hóa đơn' }, { id: 'products', label: 'Món & topping' }];
const invoicePageSize = 20;

function SummaryMetric({ label, value, detail, tone = 'gold' }) {
  return <View style={[styles.metric, tone === 'green' && styles.metricGreen]}>
    <Text style={styles.metricLabel}>{label}</Text>
    <Text style={styles.metricValue}>{value}</Text>
    {!!detail && <Text style={styles.metricDetail}>{detail}</Text>}
  </View>;
}

function WeekSelector({ start, current, onMove, onToday }) {
  const end = moveDate(start, 6);
  return <Card style={styles.weekCard}>
    <View style={styles.weekTopline}>
      <View style={styles.weekCopy}>
        <Text style={styles.eyebrow}>KHOẢNG THỜI GIAN</Text>
        <Text style={styles.weekTitle}>{shortDate(start)} – {shortDate(end)}</Text>
        <Text style={styles.weekDates}>{displayDate(start)} đến {displayDate(end)}</Text>
      </View>
      <View style={styles.weekArrows}>
        <Pressable accessibilityRole="button" accessibilityLabel="Tuần trước" onPress={() => onMove(-7)} style={styles.arrowButton}>
          <Text style={styles.arrowText}>‹</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Tuần sau" disabled={start >= current}
          onPress={() => onMove(7)} style={[styles.arrowButton, start >= current && styles.disabledArrow]}>
          <Text style={styles.arrowText}>›</Text>
        </Pressable>
      </View>
    </View>
    {start !== current && <Button secondary onPress={onToday} style={styles.todayButton}>Về tuần hiện tại</Button>}
  </Card>;
}

function SalesChart({ days, selectedDate, onSelect, quantityOnly = false }) {
  const values = days.map((day) => ({ date: day.date, value: quantityOnly
    ? day.drinksSold.reduce((sum, row) => sum + Number(row.totalQuantity ?? 0), 0) : day.totalRevenue }));
  const max = Math.max(0, ...values.map(({ value }) => value));
  const gridSteps = [0, 1, 2, 3, 4];
  return <View style={styles.chart}>
    <View pointerEvents="none" style={styles.chartGrid}>
      {gridSteps.map((step) => <View key={step} style={[styles.chartGridLine, { top: 22 + step * 27 }]} />)}
    </View>
    <View style={styles.chartColumns}>
      {values.map(({ date, value }, index) => {
        const selected = date === selectedDate;
        const height = max > 0 && value > 0 ? Math.max(5, Math.round(103 * value / max)) : 2;
        return <Pressable key={date} accessibilityRole="button" accessibilityState={{ selected }}
          accessibilityLabel={displayDate(date) + ', ' + (quantityOnly ? formatQuantity.format(value) + ' m?n' : 'doanh thu ' + money(value))}
          onPress={() => onSelect(selected ? null : date)} style={[styles.chartDay, selected && styles.selectedChartDay]}>
          <View style={styles.chartValueSlot}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78}
              style={[styles.chartValue, selected && styles.selectedChartValue]}>
              {value ? (quantityOnly ? formatQuantity.format(value) : compactMoney(value)) : '?'}
            </Text>
          </View>
          <View style={styles.chartBarArea}>
            <View style={[styles.bar, quantityOnly && styles.quantityBar, selected && styles.selectedBar,
              { height, opacity: value ? 1 : 0.28 }]} />
          </View>
          <Text style={[styles.dayLabel, selected && styles.selectedDayLabel]}>{weekdays[index]}</Text>
          <Text style={[styles.dateLabel, selected && styles.selectedDayLabel]}>{shortDate(date)}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

function SalesList({ title, rows, unit, empty, accent }) {
  return <Card style={styles.listCard}>
    <View style={styles.listHeading}>
      <View style={[styles.listMark, accent === 'green' && styles.listMarkGreen]} />
      <Heading>{title}</Heading>
      <Text style={styles.listTotal}>{formatQuantity.format(totalQuantity(rows))}</Text>
    </View>
    {rows.length ? rows.map(({ key, name, quantity }, index) => (
      <View key={key} style={styles.sale}>
        <Text style={styles.rank}>{String(index + 1).padStart(2, '0')}</Text>
        <Text numberOfLines={2} style={styles.product}>{name}</Text>
        <Text style={styles.quantity}>{formatQuantity.format(quantity)} <Text style={styles.unit}>{unit}</Text></Text>
      </View>
    )) : <Body>{empty}</Body>}
  </Card>;
}

function WeekData({ api, start, profile }) {
  const role = profile.roleName;
  const owner = role === 'OWNER';
  const admin = role === 'ADMIN';
  const manager = role === 'MANAGER';
  const revenueRole = owner || admin;
  const canViewInvoices = profile.permissions?.includes('INVOICE_VIEW');
  const canViewSales = manager || (revenueRole && profile.permissions?.includes('REVENUE_VIEW'));
  const [view, setView] = useState(canViewInvoices ? 'invoices' : 'products');
  const [limit, setLimit] = useState(invoicePageSize);
  const [selectedId, setSelectedId] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [message, setMessage] = useState('');
  const [deletedIds, setDeletedIds] = useState([]);

  const load = useCallback(async (signal) => {
    if (!canViewSales) return null;
    if (revenueRole) {
      const days = await api('/admin/dashboard/revenue-chart?startDate=' + start + '&endDate=' + moveDate(start, 6), { signal });
      if (!Array.isArray(days)) throw new Error('Dữ liệu thống kê tuần chưa hợp lệ.');
      return { days };
    }
    const data = await api(weeklyReportPath(start), { signal });
    if (!Array.isArray(data?.invoices) || !Array.isArray(data?.days)) {
      throw new Error('Dữ liệu thống kê tuần chưa hợp lệ.');
    }
    return data;
  }, [api, canViewSales, revenueRole, start]);
  const report = useResource(load);
  const revenueInvoices = useResource(useCallback((signal) => revenueRole && canViewInvoices
    ? api(weeklyInvoicesPath(start), { signal }) : Promise.resolve(null), [api, revenueRole, canViewInvoices, start]));
  const days = fillWeek(start, report.data?.days ?? []);
  const selected = days.find((day) => day.date === selectedDate);
  const scope = selected ? [selected] : days;
  const visibleInvoices = (revenueRole ? revenueInvoices.data : report.data?.invoices) ?? [];
  const invoices = invoicesOnDate(visibleInvoices.filter((invoice) => !deletedIds.includes(invoice.id)), selectedDate);
  const products = tallySales(scope.flatMap((day) => day.drinksSold));
  const toppings = tallySales(scope.flatMap((day) => day.toppingsSold), true);
  const weekRevenue = days.reduce((sum, day) => sum + day.totalRevenue, 0);

  const refresh = () => {
    if (canViewSales) void report.refresh();
    if (revenueRole && canViewInvoices) void revenueInvoices.refresh();
  };
  const selectDate = (date) => {
    setSelectedDate(date);
    setLimit(invoicePageSize);
    if (date) setView(canViewInvoices ? 'invoices' : 'products');
  };
  useAndroidBack(() => {
    if (selectedId === null) return false;
    setSelectedId(null);
    return true;
  });

  if (canViewInvoices && selectedId !== null) return <>
    <BackButton label="Hóa đơn trong tuần" onPress={() => setSelectedId(null)} />
    <InvoiceDetail key={selectedId} api={api} id={selectedId} profile={profile}
      onUpdated={refresh} onDeleted={(success) => {
        setDeletedIds((previous) => [...previous, selectedId]);
        setMessage(success);
        setSelectedId(null);
        refresh();
      }} />
  </>;

  return <>
    <View style={[styles.hero, revenueRole ? styles.ownerHero : styles.managerHero]}>
      <View style={styles.heroTop}>
        <View style={styles.heroIcon}><Text style={styles.heroIconText}>{revenueRole ? '₫' : '▤'}</Text></View>
        <Text style={styles.heroTag}>{revenueRole ? (owner ? 'CHỦ QUÁN' : 'QUẢN TRỊ') : 'QUẢN LÝ'}</Text>
      </View>
      <Text style={[styles.heroTitle, !revenueRole && styles.managerHeroTitle]}>{revenueRole ? 'Báo cáo kinh doanh' : 'Theo dõi bán hàng'}</Text>
      <Text style={[styles.heroSubtitle, !revenueRole && styles.managerHeroSubtitle]}>{revenueRole
        ? 'Doanh thu và hoạt động bán hàng theo tuần.'
        : 'Số lượng món, topping và hóa đơn theo ngày hoặc theo tuần.'}</Text>
      {revenueRole && canViewSales && <View style={styles.heroMetric}>
        <Text style={styles.heroMetricLabel}>DOANH THU TRONG TUẦN</Text>
        <Text style={styles.heroAmount}>{money(weekRevenue)}</Text>
      </View>}
    </View>

    <Row>
      <Button secondary disabled={(canViewSales && report.pending) || (revenueRole && canViewInvoices && revenueInvoices.pending)}
        onPress={refresh}>Cập nhật số liệu</Button>
    </Row>
    <Notice kind="success">{message}</Notice>
    {canViewSales && <LoadState resource={report} />}

    {report.data && <Card style={styles.chartCard}>
      <View style={styles.sectionTop}>
        <View style={styles.sectionCopy}>
          <Text style={styles.eyebrow}>{selected ? 'ĐANG XEM MỘT NGÀY' : 'TỔNG QUAN 7 NGÀY'}</Text>
          <Heading>{revenueRole ? 'Doanh thu theo ngày' : 'Số món bán theo ngày'}</Heading>
        </View>
        {!!selected && <Pressable onPress={() => selectDate(null)} style={styles.rangeChip}><Text style={styles.rangeChipText}>Cả tuần</Text></Pressable>}
      </View>
      <SalesChart days={days} selectedDate={selectedDate} onSelect={selectDate} quantityOnly={!revenueRole} />
      <Text style={styles.chartHint}>Chạm vào một ngày để xem {canViewInvoices ? 'hóa đơn' : 'thống kê'} của ngày đó.</Text>
      {selected && <View style={styles.selectedSummary}>
        <Text style={styles.selectedSummaryDate}>{weekdays[days.findIndex((day) => day.date === selected.date)]}, {displayDate(selected.date)}</Text>
        <Text style={styles.selectedSummaryValue}>{revenueRole ? money(selected.totalRevenue) : formatQuantity.format(totalQuantity(tallySales(selected.drinksSold))) + ' món'}</Text>
      </View>}
    </Card>}

    {canViewInvoices && canViewSales && <Tabs tabs={reportTabs} active={view} onSelect={setView} stretch />}
    {canViewInvoices && (view === 'invoices' || !canViewSales) && <>
      {revenueRole && (revenueInvoices.error || revenueInvoices.pending) && <LoadState resource={revenueInvoices} />}
      {(revenueRole ? revenueInvoices.data : report.data?.invoices) && <>
        <View style={styles.sectionTop}>
          <View style={styles.sectionCopy}>
            <Text style={styles.eyebrow}>{selectedDate ? 'HÓA ĐƠN TRONG NGÀY' : 'HÓA ĐƠN ĐÃ THANH TOÁN'}</Text>
            <Heading>{selectedDate ? displayDate(selectedDate) : 'Trong tuần'}</Heading>
          </View>
          <View style={styles.countPill}><Text style={styles.countPillText}>{formatQuantity.format(invoices.length)} hóa đơn</Text></View>
        </View>
        {invoices.slice(0, limit).map((invoice) => <Card key={invoice.id} label={'Hóa đơn #' + invoice.id} onPress={() => {
          setMessage(''); setSelectedId(invoice.id);
        }} style={styles.invoiceCard}>
          <View style={styles.invoiceTop}><Heading>Hóa đơn #{invoice.id}</Heading><Text style={styles.invoiceStatus}>{invoiceStatuses[invoice.paymentStatus] ?? 'Đã thanh toán'}</Text></View>
          <Body>{[bookingTime(invoiceTime(invoice)), invoice.tableName || orderTypes[invoice.orderType], paymentMethods[invoice.paymentMethod]].filter(Boolean).join(' · ')}</Body>
          {revenueRole && Number.isFinite(Number(invoice.totalAmount)) && <Text style={styles.invoiceAmount}>{money(invoice.totalAmount)}</Text>}
        </Card>)}
        {!invoices.length && <Card style={styles.emptyCard}><Text style={styles.emptyIcon}>▤</Text><Body>Chưa có hóa đơn đã thanh toán trong khoảng thời gian này.</Body></Card>}
        {invoices.length > limit && <Button secondary onPress={() => setLimit((value) => value + invoicePageSize)}>Xem thêm hóa đơn</Button>}
      </>}
    </>}

    {report.data && (view === 'products' || !canViewInvoices) && <>
      {selectedDate && <View style={styles.sectionTop}>
        <View style={styles.sectionCopy}><Text style={styles.eyebrow}>SỐ LƯỢNG ĐÃ BÁN</Text><Heading>Ngày {displayDate(selectedDate)}</Heading></View>
      </View>}
      <View style={styles.metricsRow}>
        <SummaryMetric label="Món & combo" value={formatQuantity.format(totalQuantity(products))} detail="món đã bán" />
        <SummaryMetric label="Topping" value={formatQuantity.format(totalQuantity(toppings))} detail="phần đã bán" tone="green" />
      </View>
      <SalesList title="Món và combo" rows={products} unit="món" accent="gold"
        empty="Chưa ghi nhận món bán trong khoảng thời gian này." />
      <SalesList title="Topping" rows={toppings} unit="phần" accent="green"
        empty="Chưa ghi nhận topping bán trong khoảng thời gian này." />
    </>}
  </>;
}

export default function WeeklyReport({ api, profile }) {
  const [start, setStart] = useState(startOfStoreWeek);
  const current = startOfStoreWeek();
  const owner = profile.roleName === 'OWNER';
  const admin = profile.roleName === 'ADMIN';

  return <>
    <View style={styles.intro}>
      <Text style={styles.eyebrow}>{owner ? 'MOON COFFEE · CHỦ QUÁN' : admin ? 'MOON COFFEE · QUẢN TRỊ' : 'MOON COFFEE · QUẢN LÝ'}</Text>
      <Text style={styles.pageTitle}>Thống kê tuần</Text>
      <Text style={styles.pageSubtitle}>{owner || admin
        ? 'Tổng hợp tình hình kinh doanh trong từng tuần.'
        : 'Theo dõi số lượng bán và tra cứu hóa đơn theo tuần.'}</Text>
    </View>
    <WeekSelector start={start} current={current} onMove={(delta) => setStart((previous) => moveDate(previous, delta))}
      onToday={() => setStart(current)} />
    <WeekData key={start} api={api} start={start} profile={profile} />
  </>;
}

const styles = StyleSheet.create({
  intro: { gap: 4, marginBottom: 0 },
  eyebrow: { color: '#96724e', fontSize: 10, lineHeight: 14, letterSpacing: 1.25, fontWeight: '800' },
  pageTitle: { color: colors.ink, fontSize: 29, lineHeight: 35, fontWeight: '800', letterSpacing: -0.5 },
  pageSubtitle: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  weekCard: { padding: 15, gap: 11 },
  weekTopline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  weekCopy: { flex: 1, gap: 2 },
  weekTitle: { color: colors.ink, fontSize: 22, lineHeight: 28, fontWeight: '800', fontVariant: ['tabular-nums'] },
  weekDates: { color: colors.muted, fontSize: 12, lineHeight: 17 },
  weekArrows: { flexDirection: 'row', gap: 7 },
  arrowButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: '#f3e7d4', borderWidth: 1, borderColor: colors.border },
  disabledArrow: { opacity: 0.4 },
  arrowText: { color: colors.accent, fontSize: 28, lineHeight: 32, fontWeight: '500' },
  todayButton: { alignSelf: 'flex-start', minHeight: 38, paddingVertical: 7 },
  hero: { padding: 18, borderRadius: 21, gap: 7, overflow: 'hidden' },
  ownerHero: { backgroundColor: '#3b261b', borderColor: '#5e402d', borderWidth: 1 },
  managerHero: { backgroundColor: '#f2e4cf', borderColor: '#e4d1b5', borderWidth: 1 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  heroIcon: { width: 34, height: 34, borderRadius: 12, backgroundColor: '#ffffff1c', alignItems: 'center', justifyContent: 'center' },
  heroIconText: { color: '#e6c18b', fontSize: 20, fontWeight: '900' },
  heroTag: { color: '#e6c18b', fontSize: 10, lineHeight: 14, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { color: '#fff9ed', fontSize: 23, lineHeight: 28, fontWeight: '800' },
  heroSubtitle: { color: '#ead8bf', fontSize: 13, lineHeight: 19 },
  managerHeroTitle: { color: colors.ink },
  managerHeroSubtitle: { color: colors.muted },
  managerHeroTitle: { color: colors.ink },
  heroMetric: { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#ffffff26', gap: 3 },
  heroMetricLabel: { color: '#e6c18b', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  heroAmount: { color: '#fff9ed', fontSize: 28, lineHeight: 35, fontWeight: '900', fontVariant: ['tabular-nums'] },
  chartCard: { gap: 13, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 13 },
  sectionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionCopy: { flex: 1, gap: 2 },
  chart: { height: 172, position: 'relative', overflow: 'hidden', borderRadius: 17, borderWidth: 1, borderColor: '#eee3d3', backgroundColor: '#fcfaf6' },
  chartGrid: { ...StyleSheet.absoluteFillObject, zIndex: 0 },
  chartGridLine: { position: 'absolute', left: 8, right: 8, height: 1, backgroundColor: '#eee7dc' },
  chartColumns: { ...StyleSheet.absoluteFillObject, zIndex: 1, flexDirection: 'row', paddingHorizontal: 5, paddingVertical: 3 },
  chartDay: { flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 1, paddingTop: 2, paddingBottom: 5, borderRadius: 11, borderWidth: 1, borderColor: 'transparent' },
  selectedChartDay: { backgroundColor: '#f5e8d2', borderColor: '#dfc39a' },
  chartValueSlot: { height: 21, width: '100%', alignItems: 'center', justifyContent: 'center' },
  chartValue: { width: '100%', color: '#705940', fontSize: 10, lineHeight: 13, textAlign: 'center', fontWeight: '800', fontVariant: ['tabular-nums'] },
  selectedChartValue: { color: colors.accent },
  chartBarArea: { height: 103, width: '100%', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 1 },
  bar: { width: '48%', maxWidth: 22, minWidth: 12, backgroundColor: '#bd8950', borderTopLeftRadius: 8, borderTopRightRadius: 8, minHeight: 2 },
  quantityBar: { backgroundColor: '#4b8f7b' },
  selectedBar: { backgroundColor: '#70472a' },
  dayLabel: { paddingTop: 4, color: '#66533f', fontSize: 11, lineHeight: 14, fontWeight: '900' },
  dateLabel: { color: '#8b7966', fontSize: 10, lineHeight: 14, fontVariant: ['tabular-nums'] },
  selectedDayLabel: { color: colors.accent, fontWeight: '900' },
  chartHint: { color: colors.muted, fontSize: 11, lineHeight: 16, textAlign: 'center' },
  rangeChip: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 11, backgroundColor: '#f1e1c8' },
  rangeChipText: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  selectedSummary: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 11, borderRadius: 12, backgroundColor: '#f8f2e8' },
  selectedSummaryDate: { color: colors.muted, fontSize: 12, fontWeight: '700' },
  selectedSummaryValue: { color: colors.ink, fontSize: 13, fontWeight: '900' },
  metricsRow: { flexDirection: 'row', gap: 9 },
  metric: { flex: 1, minWidth: 0, padding: 13, gap: 3, borderRadius: 16, borderWidth: 1, borderColor: '#e6d3b8', backgroundColor: '#fbf3e6' },
  metricGreen: { borderColor: '#cadbd0', backgroundColor: '#edf4ed' },
  metricLabel: { color: colors.muted, fontSize: 11, lineHeight: 15, fontWeight: '700' },
  metricValue: { color: colors.ink, fontSize: 23, lineHeight: 28, fontWeight: '900', fontVariant: ['tabular-nums'] },
  metricDetail: { color: colors.muted, fontSize: 10, lineHeight: 14 },
  listCard: { gap: 10 },
  listHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingBottom: 2 },
  listMark: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#b9854d' },
  listMarkGreen: { backgroundColor: '#548d7c' },
  listTotal: { marginLeft: 'auto', color: colors.accent, fontWeight: '900', fontSize: 13 },
  sale: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 7, borderTopWidth: 1, borderTopColor: colors.border },
  rank: { width: 25, color: '#a28a70', fontSize: 10, fontWeight: '800', fontVariant: ['tabular-nums'] },
  product: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 19, fontWeight: '600' },
  quantity: { color: colors.accent, fontSize: 13, fontWeight: '900', fontVariant: ['tabular-nums'] },
  unit: { color: colors.muted, fontSize: 10, fontWeight: '600' },
  invoiceCard: { gap: 7, padding: 13 },
  invoiceTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  invoiceStatus: { overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 9, backgroundColor: '#e5f0e6', color: '#36584b', fontSize: 10, fontWeight: '800' },
  invoiceAmount: { alignSelf: 'flex-end', color: colors.accent, fontSize: 13, fontWeight: '900' },
  countPill: { paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, backgroundColor: '#f1e4d1' },
  countPillText: { color: colors.accent, fontSize: 10, fontWeight: '800' },
  emptyCard: { alignItems: 'center', paddingVertical: 22 },
  emptyIcon: { color: '#b99b77', fontSize: 25, marginBottom: 6 },
});

