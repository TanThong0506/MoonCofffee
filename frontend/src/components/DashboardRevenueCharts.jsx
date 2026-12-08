import { Layers, PieChart as PieIcon, TrendingUp } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Pie, PieChart, Rectangle, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import LoadingState from './LoadingState';
import { vnd } from '../utils/money';

const compositionPalette = [
  '#138f91', '#da7745', '#5388d2', '#d3628c', '#688f3c',
  '#9473cb', '#bc8623', '#148f62', '#d76660', '#346cbb',
];
const selectedBarColor = '#0d6a63';
const barColor = '#359e91';
const paper = 'var(--workspace-paper, #fffcf7)';
const ink = 'var(--workspace-ink, #2b1d16)';
const panel = 'min-w-0 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5';
const formatMoney = (amount) => vnd.format(Number(amount) || 0);
const quantityFormat = new Intl.NumberFormat('vi-VN');
const nameOrder = new Intl.Collator('vi');
const saleKey = (entry) => entry.comboId != null ? `combo:${entry.comboId}`
  : entry.productId != null ? `product:${entry.productId}` : `sale-name:${entry.productName}`;
const toppingKey = (entry) => entry.toppingId != null ? `topping:${entry.toppingId}` : `topping-name:${entry.toppingName}`;
const formatAxisMoney = (amount) => {
  if (Math.abs(amount) >= 1_000_000) return `${quantityFormat.format(amount / 1_000_000)} tr`;
  if (Math.abs(amount) >= 1_000) return `${quantityFormat.format(amount / 1_000)} nghìn`;
  return quantityFormat.format(amount);
};

function compositionColors(days) {
  const keys = [...new Set(days.flatMap((day) => [
    ...(day.drinksSold ?? []).map(saleKey),
    ...(day.toppingsSold ?? []).map(toppingKey),
  ]))];
  keys.sort(nameOrder.compare);
  return new Map(keys.map((key, index) => {
    const hue = ((index - compositionPalette.length) * 137.508 + 28) % 360;
    const color = index < compositionPalette.length
      ? compositionPalette[index]
      : `hsl(${hue}deg 54% ${index % 2 === 0 ? 39 : 45}%)`;
    return [key, color];
  }));
}

function SalesBar({ payload, x, y, width, height, selectedDate, onSelect, formatDate, quantityOnly }) {
  if (!payload) return null;
  const selected = payload.date === selectedDate;
  const color = selected ? selectedBarColor : barColor;
  const baseline = y + height;
  const value = quantityOnly ? payload.unitsSold : payload.totalRevenue;
  const invoiceLabel = payload.invoiceCount == null ? '' : `, ${quantityFormat.format(payload.invoiceCount)} hóa đơn`;
  return (
    <g role="button" tabIndex={0}
      aria-label={`${formatDate(payload.date)}, ${quantityOnly ? '' : `${formatMoney(payload.totalRevenue)}, `}${quantityFormat.format(payload.unitsSold)} món${invoiceLabel}`}
      aria-pressed={selected} aria-controls={selected ? 'daily-revenue-details' : undefined}
      className="cursor-pointer hover:opacity-80" onClick={() => onSelect(payload.date)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        onSelect(payload.date);
      }}>
      <rect x={x} y={Math.min(y, baseline - 16)} width={width} height={Math.max(Math.abs(height), 16)} fill="transparent" />
      {value !== 0 && <Rectangle x={x} y={y} width={width} height={height} radius={[5, 5, 0, 0]} fill={color} />}
      {value === 0 && (quantityOnly ? payload.invoiceCount > 0 : payload.unitsSold > 0)
        && <circle cx={x + width / 2} cy={baseline - 3} r={3} fill={color} />}
    </g>
  );
}

function RevenueTooltip({ active, payload, formatDate, quantityOnly }) {
  const day = payload?.[0]?.payload;
  if (!active || !day) return null;
  return (
    <div className="rounded-xl border px-3 py-2 text-xs shadow-sm" style={{ backgroundColor: paper, color: ink, borderColor: 'var(--workspace-edge, #e2d1bb)' }}>
      <p className="font-semibold">{formatDate(day.date)}</p>
      {!quantityOnly && <p className="mt-1">Doanh thu {formatMoney(day.totalRevenue)}</p>}
      <p>{quantityFormat.format(day.unitsSold)} món bán</p>
      {quantityOnly && <p>{quantityFormat.format(day.toppingUnits)} phần topping</p>}
      {day.invoiceCount != null && <p>{quantityFormat.format(day.invoiceCount)} hóa đơn</p>}
    </div>
  );
}

function RevenueWeekChart({ days, loading, selectedDate, onSelect, formatDate, chartRef, titleRef, quantityOnly, selectionHint }) {
  const data = days.map((day) => ({
    ...day,
    totalRevenue: Number(day.totalRevenue) || 0,
    unitsSold: (day.drinksSold ?? []).reduce((sum, row) => sum + (Number(row.totalQuantity) || 0), 0),
    toppingUnits: (day.toppingsSold ?? []).reduce((sum, row) => sum + (Number(row.totalQuantity) || 0), 0),
  }));
  const barProps = { selectedDate, onSelect, formatDate, quantityOnly };
  return (
    <section ref={chartRef} className={panel} aria-labelledby="weekly-revenue-title">
      <h2 ref={titleRef} id="weekly-revenue-title" tabIndex={-1} className="flex items-center gap-2 text-base font-bold">
        <TrendingUp size={18} aria-hidden="true" style={{ color: selectedBarColor }} /> {quantityOnly ? 'Số món bán theo ngày' : 'Doanh thu theo ngày'}
      </h2>
      <p className="mt-1 text-xs text-slate-400" aria-live="polite">
        {selectedDate ? `Đang xem ngày ${formatDate(selectedDate)}` : selectionHint}
      </p>
      <div className="mt-4 h-60 min-w-0 sm:h-72">
        {loading ? <LoadingState tone="dark" message={quantityOnly ? 'Đang tải số lượng bán…' : 'Đang tải doanh thu…'} /> : days.length === 0
          ? <p className="pt-5 text-sm text-slate-400">{quantityOnly ? 'Chưa có món bán trong khoảng ngày đã chọn.' : 'Chưa có dữ liệu doanh thu trong tuần này.'}</p>
          : <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={data} margin={{ right: 1, left: 1 }}>
              <CartesianGrid vertical={false} stroke="#dccdbc" strokeDasharray="3 3" />
              <XAxis dataKey="date" interval={quantityOnly && data.length > 7 ? 'preserveStartEnd' : 0} tickFormatter={(date) => formatDate(date).slice(0, 5)}
                tick={{ fontSize: 11, fill: '#6d574a' }} axisLine={false} tickLine={false} />
              <YAxis width={quantityOnly ? 46 : 61} allowDecimals={!quantityOnly} tickFormatter={quantityOnly ? quantityFormat.format : formatAxisMoney}
                tick={{ fontSize: 11, fill: selectedBarColor }} axisLine={false} tickLine={false} />
              <Tooltip content={<RevenueTooltip formatDate={formatDate} quantityOnly={quantityOnly} />} cursor={{ fill: '#d9f1eb', opacity: 0.55 }} />
              <Bar name={quantityOnly ? 'Số món bán' : 'Doanh thu (VND)'} dataKey={quantityOnly ? 'unitsSold' : 'totalRevenue'} fill={barColor} maxBarSize={48}
                minPointSize={(amount) => amount === 0 ? 0 : amount > 0 ? 6 : -6}
                isAnimationActive={false} shape={(props) => <SalesBar {...props} {...barProps} />} />
            </BarChart>
          </ResponsiveContainer>}
      </div>
    </section>
  );
}

function SalesComposition({ title, data, nameKey, getKey, unit, empty, colors, accent, revenue }) {
  const [hoveredKey, setHoveredKey] = useState(null);
  const [selectedKey, setSelectedKey] = useState(null);
  const slices = data.map((entry) => {
    const sliceKey = getKey(entry);
    const fill = colors.get(sliceKey);
    return { ...entry, sliceKey, fill, stroke: fill, totalQuantity: Number(entry.totalQuantity) || 0 };
  }).filter((entry) => entry.totalQuantity > 0);
  const total = slices.reduce((sum, entry) => sum + entry.totalQuantity, 0);
  const activeItem = slices.find((entry) => entry.sliceKey === (hoveredKey ?? selectedKey));
  const centerQuantity = quantityFormat.format(activeItem?.totalQuantity ?? total);
  const handleSelect = (key) => {
    setSelectedKey((current) => current === key ? null : key);
  };
  return (
    <section className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900 p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-bold"><PieIcon size={16} aria-hidden="true" style={{ color: accent }} /> {title}</h3>
        {revenue != null && <span className="text-sm font-semibold tabular-nums">{formatMoney(revenue)}</span>}
      </div>
      {total > 0 ? <div className="mt-2 grid h-32 grid-cols-[clamp(5.5rem,28%,8rem)_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] items-center gap-3 sm:gap-4">
        <div className="relative aspect-square min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
              <Pie data={slices} dataKey="totalQuantity" nameKey={nameKey} innerRadius="67%" outerRadius="97%"
                paddingAngle={0} strokeWidth={1} isAnimationActive={false} className="cursor-pointer"
                onClick={(sector) => handleSelect(sector.payload.sliceKey)}
                onMouseEnter={(sector) => setHoveredKey(sector.payload.sliceKey)} onMouseLeave={() => setHoveredKey(null)} />
            </PieChart>
          </ResponsiveContainer>
          <p className="sr-only">{quantityFormat.format(total)} {unit} tất cả</p>
          <div aria-hidden="true" data-chart-quantity
            className="pointer-events-none absolute inset-0 grid place-content-center gap-0.5 text-center">
            <strong className={`font-bold leading-none tabular-nums ${centerQuantity.length > 6 ? 'text-sm' : 'text-lg sm:text-xl'}`}>
              {centerQuantity}
            </strong>
            <span className="text-[11px] font-medium text-slate-500">{activeItem ? unit : `Tổng ${unit}`}</span>
          </div>
        </div>
        <ul className="max-h-full min-w-0 overflow-y-auto text-sm">
          {slices.map((entry) => {
            const selected = entry.sliceKey === selectedKey;
            const color = entry.fill;
            return <li key={entry.sliceKey}><button
              type="button"
              aria-pressed={selected}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-left transition-colors focus-visible:-outline-offset-2 ${selected ? '' : 'hover:bg-slate-100'}`}
              style={selected ? {
                backgroundColor: `color-mix(in srgb, ${color} 19%, ${paper})`,
                boxShadow: `inset 0 0 0 1px ${color}`,
              } : undefined}
              onMouseEnter={() => setHoveredKey(entry.sliceKey)}
              onMouseLeave={() => setHoveredKey(null)}
              onFocus={() => setHoveredKey(entry.sliceKey)}
              onBlur={() => setHoveredKey(null)}
              onClick={() => handleSelect(entry.sliceKey)}>
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
              <span className="min-w-0 flex-1 break-words">{entry[nameKey]}</span>
              <strong className="shrink-0 text-right font-bold tabular-nums">
                {quantityFormat.format(entry.totalQuantity ?? 0)}<span className="sr-only"> {unit}</span>
              </strong>
            </button></li>;
          })}
        </ul>
      </div> : <p className="mt-2 flex h-32 items-center gap-2 text-sm text-slate-400"><Layers size={18} aria-hidden="true" /> {empty}</p>}
    </section>
  );
}

function isComboSale(entry) {
  return entry.comboId != null || (entry.comboId === undefined && entry.productName?.startsWith('Combo · '));
}

function DailyRevenueCharts({ day, days, formatDate, onClose, detailsRef, showComboBreakdown, quantityOnly }) {
  const colors = useMemo(() => compositionColors(days), [days]);
  const sales = day.drinksSold ?? [];
  const combos = showComboBreakdown ? sales.filter(isComboSale) : [];
  const drinks = showComboBreakdown ? sales.filter((entry) => !isComboSale(entry)) : sales;
  const toppings = day.toppingsSold ?? [];
  const toppingRevenue = quantityOnly ? undefined : toppings.reduce((sum, entry) => sum + Number(entry.totalRevenue || 0), 0);
  return (
    <section ref={detailsRef} id="daily-revenue-details" aria-labelledby="daily-revenue-title" className="min-w-0 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="daily-revenue-title" className="font-bold">Chi tiết ngày {formatDate(day.date)}</h2>
        <button type="button" className="min-h-10 rounded-lg border border-slate-800 bg-slate-900 px-3 text-sm font-semibold hover:bg-slate-800" onClick={onClose}>Thu gọn</button>
      </div>
      <div className={`grid gap-2 lg:grid-cols-2 ${combos.length ? 'xl:grid-cols-3' : ''}`}>
        <SalesComposition key={`drinks-${day.date}`} title="Cơ cấu món" data={drinks} nameKey="productName" getKey={saleKey} unit="món"
          colors={colors} accent={compositionPalette[0]} empty="Chưa bán món nào trong ngày." />
        <SalesComposition key={`toppings-${day.date}`} title="Cơ cấu topping" data={toppings} nameKey="toppingName" getKey={toppingKey} unit="phần"
          colors={colors} accent={compositionPalette[1]}
          empty="Chưa bán topping nào trong ngày." revenue={toppingRevenue} />
        {combos.length > 0 && <SalesComposition key={`combos-${day.date}`} title="Cơ cấu combo"
          data={combos} nameKey="productName" getKey={saleKey} unit="suất" colors={colors} accent={compositionPalette[2]} />}
      </div>
    </section>
  );
}

export function DashboardRevenueCharts({ day, days, loading, selectedDate, onSelect, formatDate, showComboBreakdown = false,
  quantityOnly = false, selectionHint = 'Chọn một cột để xem chi tiết ngày đó.' }) {
  const chartRef = useRef(null);
  const titleRef = useRef(null);
  const detailsRef = useRef(null);
  const scrollAnchor = useRef(null);

  const selectDate = (date) => {
    if (date === selectedDate) {
      onSelect(date);
      return;
    }
    const section = date === null ? detailsRef.current : chartRef.current;
    scrollAnchor.current = section?.getBoundingClientRect().top ?? null;
    onSelect(date);
  };

  useLayoutEffect(() => {
    const previousTop = scrollAnchor.current;
    scrollAnchor.current = null;
    if (previousTop == null || !chartRef.current) return;

    // Daily details open above the weekly chart. Keep the part the user acted on in view.
    const offset = chartRef.current.getBoundingClientRect().top - previousTop;
    if (Math.abs(offset) >= 1) window.scrollBy({ top: offset, behavior: 'instant' });
    if (selectedDate === null) titleRef.current?.focus({ preventScroll: true });
  }, [selectedDate]);

  return (
    <div className="min-w-0 space-y-3">
      {day && <DailyRevenueCharts day={day} days={days} formatDate={formatDate} detailsRef={detailsRef}
        showComboBreakdown={showComboBreakdown} quantityOnly={quantityOnly} onClose={() => selectDate(null)} />}
      <RevenueWeekChart days={days} loading={loading} selectedDate={selectedDate}
        onSelect={selectDate} formatDate={formatDate} chartRef={chartRef} titleRef={titleRef} quantityOnly={quantityOnly} selectionHint={selectionHint} />
    </div>
  );
}
