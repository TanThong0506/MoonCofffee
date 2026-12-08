import { ChevronRight, Layers } from 'lucide-react';

export default function AdminAreaOverview({ tableMap, onSelect, loading, error }) {
  const areas = Object.entries(tableMap);
  const totalTables = areas.reduce((total, [, tables]) => total + tables.length, 0);

  return (
    <section className="space-y-3" aria-labelledby="activity-area-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1">
        <h2 id="activity-area-title" className="text-lg font-semibold text-slate-100">Khu vực</h2>
        {areas.length > 0 && <p className="text-xs text-slate-400">{areas.length} khu vực · {totalTables} bàn</p>}
      </div>

      {error && <p role="alert" className="px-1 text-sm text-slate-400">{error}</p>}
      {areas.length > 0 ? (
        <ul className="activity-area-grid">
          {areas.map(([name, tables]) => {
            const emptyTables = tables.filter((table) => table.status === 'EMPTY').length;

            return (
              <li key={name} className="min-w-0">
                <button type="button" className="activity-area-link" onClick={() => onSelect(name)}>
                  <span className="activity-area-icon"><Layers size={19} aria-hidden="true" /></span>
                  <span className="min-w-0">
                    <strong className="block break-words text-sm font-semibold">{name}</strong>
                    <span className="mt-0.5 block text-xs text-slate-400">
                      {tables.length ? `${emptyTables}/${tables.length} bàn trống` : 'Chưa có bàn'}
                    </span>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" className="text-slate-400" />
                </button>
              </li>
            );
          })}
        </ul>
      ) : !error && (
        <p className="activity-map-empty">{loading ? 'Đang tải khu vực…' : 'Chưa có khu vực.'}</p>
      )}
    </section>
  );
}
