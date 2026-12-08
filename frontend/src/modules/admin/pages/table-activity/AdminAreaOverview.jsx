import { useEffect, useMemo, useState } from 'react';
import { Layers } from 'lucide-react';
import { publicAreasApi } from '../../../../api/public/publicAreasApi';
import MediaImage from '../../../../components/MediaImage';

export default function AdminAreaOverview({ tableMap, onSelect, loading, error }) {
  const [areaDetails, setAreaDetails] = useState([]);
  const areas = Object.entries(tableMap);
  const imageByName = useMemo(() => new Map(areaDetails.map((area) => [area.name, area.imageUrl])), [areaDetails]);

  useEffect(() => {
    const controller = new AbortController();
    publicAreasApi.getAllAreas({ signal: controller.signal })
      .then((response) => {
        const data = response?.data ?? response;
        if (!controller.signal.aborted) setAreaDetails(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAreaDetails([]);
      });
    return () => controller.abort();
  }, []);

  return (
    <section className="space-y-3" aria-labelledby="activity-area-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 px-1">
        <h2 id="activity-area-title" className="text-lg font-semibold text-slate-100">Khu vực</h2>
      </div>

      {error && <p role="alert" className="px-1 text-sm text-slate-400">{error}</p>}
      {areas.length > 0 ? (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {areas.map(([name]) => (
            <li key={name} className="min-w-0">
              <button type="button" onClick={() => onSelect(name)}
                className="group flex min-h-[250px] w-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-left transition-colors hover:border-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400">
                {imageByName.get(name) ? (
                  <MediaImage src={imageByName.get(name)} alt="" loading="lazy" deliveryWidth={640}
                    className="aspect-[4/3] w-full object-cover" />
                ) : (
                  <span className="flex aspect-[4/3] w-full items-center justify-center bg-slate-800 text-amber-300" aria-hidden="true">
                    <Layers size={22} />
                  </span>
                )}
                <span className="flex min-h-[72px] flex-1 items-center justify-between gap-2 p-4 text-slate-100">
                  <strong className="break-words text-base sm:text-lg">{name}</strong>
                  <span className="text-slate-400" aria-hidden="true">›</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : !error && (
        <p className="activity-map-empty">{loading ? 'Đang tải khu vực…' : 'Chưa có khu vực.'}</p>
      )}
    </section>
  );
}
