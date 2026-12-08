import { useEffect, useState } from 'react';
import { ReceiptText } from 'lucide-react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { adminDashboardApi } from '../../../api/admin/adminDashboardApi';
import { adminProductApi } from '../../../api/admin/adminProductApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import ActionNotice from '../../../components/ActionNotice';
import { DashboardRevenueCharts } from '../../../components/DashboardRevenueCharts';
import LoadingState from '../../../components/LoadingState';
import RevenueInvoiceList from '../../../components/RevenueInvoiceList';
import ManagerCashVouchers from './ManagerCashVouchers';

const storeDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short' });
const quantity = new Intl.NumberFormat('vi-VN');
const panel = 'min-w-0 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5';
const button = 'grid min-h-10 cursor-pointer place-items-center rounded-lg border border-slate-800 bg-slate-950 px-3 text-sm font-semibold hover:bg-slate-800 disabled:cursor-default disabled:opacity-40';
const displayDate = (date) => date.split('-').reverse().join('/');
const civilDate = (value) => new Date(`${value}T00:00:00Z`);
const iso = (date) => date.toISOString().slice(0, 10);

function moveDate(value, offset) {
  const date = civilDate(value);
  date.setUTCDate(date.getUTCDate() + offset);
  return iso(date);
}

function mondayOf(value) {
  return moveDate(value, -((civilDate(value).getUTCDay() + 6) % 7));
}

function isDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value ?? '') && !Number.isNaN(civilDate(value).getTime()) && iso(civilDate(value)) === value;
}

function chartDays(days, invoicesByDate, start, end) {
  const span = (civilDate(end) - civilDate(start)) / 86_400_000 + 1;
  const byDate = new Map(days.map((day) => [day.date, day]));
  const dates = new Set([...byDate.keys(), ...invoicesByDate.keys()]);
  if (span <= 31) {
    for (let index = 0; index < span; index += 1) dates.add(moveDate(start, index));
  }
  return [...dates].sort().map((date) => ({
    date, ...byDate.get(date), invoiceCount: invoicesByDate.get(date)?.length ?? 0,
  }));
}

function countRows(items, nameOf, keyOf, initialRows = []) {
  const totals = new Map(initialRows.map((row) => [row.key, row]));
  for (const row of items) {
    const name = nameOf(row);
    const key = keyOf(row);
    const units = Number(row.totalQuantity) || 0;
    if (!name || units <= 0) continue;
    const current = totals.get(key);
    if (current) current.totalQuantity += units;
    else totals.set(key, { key, name, comboId: row.comboId, totalQuantity: units });
  }
  return [...totals.values()].sort((a, b) => b.totalQuantity - a.totalQuantity || a.name.localeCompare(b.name, 'vi'));
}

function SalesList({ title, unit, rows, ranked = false }) {
  return <section className={panel}>
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="font-bold">{title}</h2>
      <span className="text-sm font-semibold text-amber-400">{quantity.format(rows.reduce((sum, row) => sum + Number(row.totalQuantity), 0))} {unit}</span>
    </div>
    {rows.length ? <ul className="mt-2 divide-y divide-slate-800">
      {rows.map((row, index) => <li key={row.key} className="flex items-baseline gap-3 py-2.5 text-sm">
        {ranked && <span className="min-w-8 shrink-0 text-slate-400 tabular-nums">#{index + 1}</span>}
        <span className="min-w-0 flex-1 break-words">{row.name}{row.comboId != null && <span className="ml-2 text-xs text-slate-400">Combo</span>}</span>
        <strong className="shrink-0 tabular-nums">{quantity.format(row.totalQuantity)}</strong>
      </li>)}
    </ul> : <p className="mt-2 text-sm text-slate-400">Chưa có số lượng ghi nhận trong khoảng ngày đã chọn.</p>}
  </section>;
}

function SalesReport({ start, end, view, setView, canViewInvoice, canUpdateInvoice, canDeleteInvoice, canViewVouchers, canCreateVouchers, canApproveVouchers, canEditVouchers, canDeleteVouchers }) {
  const [result, setResult] = useState({ data: null, error: '' });
  const [catalog, setCatalog] = useState({ products: null, error: '' });
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [selectedDate, setSelectedDate] = useState(null);
  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await adminDashboardApi.getManagerSales(start, end, controller.signal);
        const data = response?.data ?? response;
        if (!Array.isArray(data?.invoices) || !Array.isArray(data?.days)) {
          throw new Error('Dữ liệu thống kê chưa hợp lệ.');
        }
        if (!controller.signal.aborted) setResult({ data, error: '' });
      } catch (error) {
        if (!controller.signal.aborted) setResult({ data: null, error: getApiErrorMessage(error, 'Chưa tải được thống kê.') });
      }
    };
    void load();
    return () => controller.abort();
  }, [start, end, attempt, canViewInvoice]);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const response = await adminProductApi.getRankingCatalog(controller.signal);
        const products = response?.data ?? response;
        if (!Array.isArray(products)) throw new Error('Danh sách món chưa hợp lệ.');
        if (!controller.signal.aborted) setCatalog({ products, error: '' });
      } catch (error) {
        if (!controller.signal.aborted) setCatalog({ products: null, error: getApiErrorMessage(error, 'Chưa tải được danh sách món.') });
      }
    };
    void load();
    return () => controller.abort();
  }, [catalogAttempt]);

  const { invoices = [], days = [] } = result.data ?? {};
  const tabs = canViewInvoice ? [['invoices', 'Hóa đơn'], ['products', 'Sản phẩm & topping']] : [['products', 'Sản phẩm & topping']];
  const canOpenVouchers = canViewVouchers || canCreateVouchers;
  if (canOpenVouchers) tabs.push(['vouchers', 'Phiếu thu chi']);
  const activeView = tabs.some(([id]) => id === view) ? view : tabs[0][0];
  const invoicesByDate = new Map();
  for (const invoice of invoices) {
    const date = invoice.paidAt?.slice(0, 10);
    if (!date) continue;
    const group = invoicesByDate.get(date);
    if (group) group.push(invoice);
    else invoicesByDate.set(date, [invoice]);
  }
  const plotted = chartDays(days, invoicesByDate, start, end);
  const showDay = (date) => {
    setSelectedDate(date);
    if (date) setView(canViewInvoice ? 'invoices' : 'products');
  };
  const selectedDays = selectedDate ? days.filter((day) => day.date === selectedDate) : days;
  const products = countRows(selectedDays.flatMap((day) => day.drinksSold ?? []), (row) => row.productName,
    (row) => row.comboId != null ? `combo-${row.comboId}` : `product-${row.productId ?? row.productName}`,
    catalog.products?.map(({ id, name }) => ({ key: `product-${id}`, name, totalQuantity: 0 })));
  const toppings = countRows(selectedDays.flatMap((day) => day.toppingsSold ?? []), (row) => row.toppingName,
    (row) => `topping-${row.toppingId ?? row.toppingName}`);

  return <>
    {result.data && <DashboardRevenueCharts day={plotted.find((day) => day.date === selectedDate)} days={plotted}
      selectedDate={selectedDate} onSelect={showDay} formatDate={displayDate} quantityOnly showComboBreakdown
      selectionHint={canViewInvoice ? "Chọn một cột để mở hóa đơn của ngày đó." : "Chọn một cột để xem số món và topping của ngày đó."} />}
    <div className="flex flex-wrap gap-2" role="group" aria-label="Nội dung thống kê">
      {tabs.map(([id, label]) => <button key={id} type="button"
        className={activeView === id ? 'min-h-10 rounded-lg bg-amber-400 px-3 text-sm font-bold text-slate-950' : button}
        aria-pressed={activeView === id} onClick={() => setView(id)}>{label}</button>)}
    </div>
    {activeView === 'vouchers' && <ManagerCashVouchers key={selectedDate ?? 'range'} start={selectedDate ?? start} end={selectedDate ?? end}
      canView={canViewVouchers} canCreate={canCreateVouchers} canApprove={canApproveVouchers}
      canEdit={canEditVouchers} canDelete={canDeleteVouchers}
      showRange={selectedDate ? () => showDay(null) : undefined} />}
    {activeView !== 'vouchers' && result.error && <ActionNotice type="error" message={result.error} transient={false}>
      <button type="button" className="underline" onClick={() => { setResult({ data: null, error: '' }); setAttempt((value) => value + 1); }}>Thử lại</button>
    </ActionNotice>}
    {activeView !== 'vouchers' && !result.error && !result.data && <LoadingState message="Đang tải thống kê…" variant="rows" tone="dark" />}
    {result.data && activeView === 'invoices' && canViewInvoice && <RevenueInvoiceList key={selectedDate ?? 'range'}
      invoices={selectedDate ? invoicesByDate.get(selectedDate) ?? [] : invoices}
      title={selectedDate ? `Hóa đơn ngày ${displayDate(selectedDate)}` : undefined}
      focusOnMount={Boolean(selectedDate)} canUpdate={canUpdateInvoice} canDelete={canDeleteInvoice}
      onChanged={() => setAttempt((attempt) => attempt + 1)}
      actions={selectedDate && start !== end && <button type="button" className={button} onClick={() => showDay(null)}>Xem cả khoảng</button>} />}
    {result.data && activeView === 'products' && <section className="space-y-3" aria-label="Chi tiết sản phẩm và topping">
      {selectedDate && <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold">Sản phẩm và topping ngày {displayDate(selectedDate)}</h2>
        {start !== end && <button type="button" className={button} onClick={() => showDay(null)}>Xem cả khoảng</button>}
      </div>}
      <div className="grid gap-3 sm:grid-cols-2">
        {catalog.error ? <ActionNotice type="error" message={catalog.error} transient={false}>
          <button type="button" className="underline" onClick={() => { setCatalog({ products: null, error: '' }); setCatalogAttempt((value) => value + 1); }}>Thử lại</button>
        </ActionNotice> : catalog.products ? <SalesList title="Xếp hạng món theo số lượng bán" unit="món" rows={products} ranked />
          : <LoadingState message="Đang tải danh sách món…" variant="rows" tone="dark" />}
        <SalesList title="Topping đã bán" unit="phần" rows={toppings} />
      </div>
    </section>}
  </>;
}

function DateFilter({ start, end, initialMode, today, apply }) {
  const [mode, setMode] = useState(initialMode);
  const [from, setFrom] = useState(start);
  const [to, setTo] = useState(end);
  const [error, setError] = useState('');
  const fieldClass = 'grid gap-1 text-xs font-semibold text-slate-400';
  const inputClass = 'min-h-10 min-w-0 rounded-lg border border-slate-800 bg-slate-950 px-2.5 text-sm font-semibold text-slate-100';
  const submit = (event) => {
    event.preventDefault();
    const last = mode === 'day' ? from : to;
    if (!isDate(from) || !isDate(last) || from > today || last > today || last < from) {
      setError('Chọn ngày hợp lệ. Đến ngày phải từ ngày bắt đầu trở đi.');
      return;
    }
    setError('');
    apply(mode === 'day' ? { date: from } : { startDate: from, endDate: last });
  };
  return <form onSubmit={submit} noValidate className="space-y-2">
    <div className="flex flex-wrap items-end gap-2">
      <label className={fieldClass}>Kiểu xem<select value={mode} onChange={(event) => setMode(event.target.value)} className={inputClass}>
        <option value="day">Theo ngày</option><option value="range">Khoảng ngày</option>
      </select></label>
      <label className={fieldClass}>{mode === 'day' ? 'Ngày' : 'Từ ngày'}<input type="date" max={today} value={from}
        onChange={(event) => setFrom(event.target.value)} className={inputClass} /></label>
      {mode === 'range' && <label className={fieldClass}>Đến ngày<input type="date" min={from || undefined} max={today} value={to}
        onChange={(event) => setTo(event.target.value)} className={inputClass} /></label>}
      <button type="submit" className={button}>Xem báo cáo</button>
    </div>
    {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
  </form>;
}

export default function ManagerSalesDashboard() {
  const { hasPermission } = useOutletContext() ?? {};
  const [params, setParams] = useSearchParams();
  const view = params.get('tab') ?? 'invoices';
  const setView = (tab) => setParams((current) => {
    const next = new URLSearchParams(current);
    next.set('tab', tab);
    return next;
  }, { replace: true });
  const today = storeDate.format(new Date());
  const requestedDay = params.get('date');
  const legacyWeek = params.get('weekStart');
  const requestedStart = params.get('startDate') ?? legacyWeek;
  const requestedEnd = params.get('endDate');
  const day = isDate(requestedDay) && requestedDay <= today ? requestedDay : null;
  const start = day ?? (isDate(requestedStart) && requestedStart <= today ? requestedStart : mondayOf(today));
  const endOfLegacyWeek = isDate(legacyWeek) && legacyWeek <= today ? moveDate(legacyWeek, 6) : today;
  const fallbackEnd = endOfLegacyWeek >= start && endOfLegacyWeek < today ? endOfLegacyWeek : today;
  const end = day ?? (isDate(requestedEnd) && requestedEnd >= start && requestedEnd <= today ? requestedEnd : fallbackEnd);
  const mode = day ? 'day' : 'range';

  return <div className="mx-auto flex min-w-0 max-w-7xl flex-col gap-3 pb-6 font-sans text-slate-100 sm:gap-4">
    <header className={`${panel} flex flex-wrap items-center justify-between gap-3`}>
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold sm:text-xl"><ReceiptText size={20} aria-hidden="true" className="text-amber-400" /> Thống kê bán hàng</h1>
        <p className="mt-1 text-sm text-slate-400">{displayDate(start)}{start !== end && ` – ${displayDate(end)}`}</p>
      </div>
      <DateFilter key={`${start}-${end}-${mode}`} start={start} end={end} initialMode={mode} today={today} apply={(dates) => setParams({ ...dates, tab: view })} />
    </header>
    <SalesReport key={`${start}-${end}`} start={start} end={end} view={view} setView={setView}
      canViewInvoice={hasPermission?.('INVOICE_VIEW')} canUpdateInvoice={hasPermission?.('INVOICE_UPDATE')}
      canDeleteInvoice={hasPermission?.('INVOICE_DELETE')} canViewVouchers={hasPermission?.('CASH_VOUCHER_VIEW')} canCreateVouchers={hasPermission?.('CASH_VOUCHER_CREATE')}
      canApproveVouchers={hasPermission?.('CASH_VOUCHER_APPROVE')} canEditVouchers={hasPermission?.('CASH_VOUCHER_UPDATE')}
      canDeleteVouchers={hasPermission?.('CASH_VOUCHER_DELETE')} />
  </div>;
}
