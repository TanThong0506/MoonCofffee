import TablePlan from '../../../../components/TablePlan';
import { activityButton } from './adminActivityUtils';

export default function BookingTableGrid({ tables, value, onChange, clearLabel }) {
  const areas = new Map();
  for (const table of tables) {
    const area = table.areaName || 'Chưa xếp khu vực';
    if (!areas.has(area)) areas.set(area, []);
    areas.get(area).push(table);
  }

  return (
    <div className="space-y-3" role="group" aria-label="Chọn bàn">
      {value && (
        <button type="button" className={activityButton} onClick={() => onChange('')}>
          {clearLabel}
        </button>
      )}
      {areas.size === 0 && <p className="text-sm text-slate-400">Chưa có bàn để chọn.</p>}
      {[...areas].map(([area, areaTables]) => (
        <div key={area} className="space-y-2">
          <p className="break-words text-xs font-semibold text-slate-400">{area}</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,6.75rem),1fr))] gap-2">
            {areaTables.map((table) => {
              const selected = String(value) === String(table.id);
              return (
                <button key={table.id} type="button" aria-pressed={selected} onClick={() => onChange(String(table.id))}
                  className={`flex min-w-0 flex-col items-center gap-1 rounded-xl border px-2 py-2.5 text-center transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${selected
                    ? 'border-amber-500 bg-amber-500/15 text-amber-300'
                    : 'border-slate-800 bg-slate-950 text-slate-100 hover:border-amber-400/60'}`}>
                  <TablePlan className="table-plan--compact" />
                  <span className="max-w-full break-words text-sm font-semibold">{table.tableName || `Bàn #${table.id}`}</span>
                  {Number(table.capacity) > 0 && <span className="text-xs text-slate-400">{table.capacity} chỗ</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
