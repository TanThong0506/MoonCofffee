import { ChevronLeft, ChevronRight, Layers } from 'lucide-react';
import MediaImage from '../../../../components/MediaImage';

export function StaffActivityBack({ label, onClick }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick}
      className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#e8dac8] bg-[#fffbf6] text-[#503523] transition-colors hover:bg-[#f0e3d0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#946437]">
      <ChevronLeft size={20} aria-hidden="true" />
    </button>
  );
}

export default function StaffAreaGrid({ areas, onSelect }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {areas.map((area) => (
        <button type="button" key={area.key} onClick={() => onSelect(area.key)}
          className="group flex min-h-[170px] min-w-0 flex-col overflow-hidden rounded-2xl border border-[#e8dac8] bg-[#fffbf6] text-left transition-colors hover:border-[#b98552] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#946437]">
          {area.imageUrl ? (
            <MediaImage src={area.imageUrl} alt="" loading="lazy" className="aspect-[2/1] w-full object-cover" />
          ) : (
            <span className="flex aspect-[2/1] w-full items-center justify-center bg-[#f3e9da] text-[#805833]" aria-hidden="true">
              <Layers size={19} />
            </span>
          )}
          <span className="flex min-h-[65px] min-w-0 flex-1 items-center justify-between gap-1 p-3 text-[#38271b]">
            <span className="min-w-0">
              <span className="block break-words text-sm font-bold sm:text-base">{area.name}</span>
              <span className="mt-1 block text-xs text-[#765a45]">{area.tableCount} bàn</span>
              {area.attention && <span className="mt-1 block text-xs font-semibold text-[#984d2c]">{area.attention}</span>}
            </span>
            <ChevronRight size={16} className="shrink-0 text-[#805833]" aria-hidden="true" />
          </span>
        </button>
      ))}
    </div>
  );
}
