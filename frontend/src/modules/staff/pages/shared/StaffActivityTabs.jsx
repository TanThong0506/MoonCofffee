import React from 'react';

/** Compact role-specific activity navigation shared by the staff web workspaces. */
export default function StaffActivityTabs({ tabs, active, onSelect, label = 'Hoạt động trong ca' }) {
  if (!tabs?.length) return null;

  return (
    <nav aria-label={label} className="mx-auto w-full max-w-[100rem] px-3 pt-3 sm:px-5">
      <div className="flex min-w-0 gap-1.5 overflow-x-auto rounded-2xl border border-[#ead8bd] bg-[#f2e6d3] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map(({ id, title, icon: Icon, count, disabled = false }) => {
          const selected = active === id;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={selected}
              disabled={disabled}
              onClick={() => onSelect(id)}
              className={`inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-bold transition-all duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#936037] disabled:cursor-not-allowed disabled:opacity-45 sm:px-4 ${
                selected
                  ? 'bg-[#c99c5d] text-[#38271b] shadow-sm'
                  : 'text-[#725a44] hover:bg-[#fffaf2] hover:text-[#38271b]'
              }`}
            >
              {Icon && <Icon size={17} aria-hidden="true" />}
              <span>{title}</span>
              {count !== undefined && count !== null && (
                <span className={`min-w-5 rounded-full px-1.5 py-0.5 text-center text-[11px] leading-none ${
                  selected ? 'bg-[#fff8eb]/80 text-[#513620]' : 'bg-[#fffaf2] text-[#80674f]'
                }`}>{count}</span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
