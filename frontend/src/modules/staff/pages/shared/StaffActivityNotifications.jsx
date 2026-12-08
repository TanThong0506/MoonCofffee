import { useEffect, useId, useRef } from 'react';
import { Bell, Check, X } from 'lucide-react';

export default function StaffActivityNotifications({ menuRef, open, onOpenChange, notifications, unreadCount, onClear, onRead, renderAction }) {
  const panelId = useId();
  const buttonRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleEscape = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      onOpenChange(false);
      buttonRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [open, onOpenChange]);

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button ref={buttonRef} type="button" aria-label={unreadCount ? `Thông báo, ${unreadCount} chưa đọc` : 'Thông báo'}
        aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => onOpenChange(!open)}
        className="relative grid size-11 place-items-center rounded-xl border border-[#e6d6c1] bg-[#fffbf6] text-[#513620] transition-colors hover:bg-[#f2e6d4] focus-visible:outline-2 focus-visible:outline-[#9b6a3d]">
        <Bell size={19} aria-hidden="true" />
        {unreadCount > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full border-2 border-[#fffbf6] bg-[#80522c] px-0.5 text-[10px] font-bold text-[#fff8ec]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <section id={panelId} aria-label="Danh sách thông báo"
          className="absolute right-0 top-full z-10 mt-2 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-[#e6d6c1] bg-[#fffbf6] text-[#38271b] shadow-lg">
          <div className="flex items-center justify-between gap-2 border-b border-[#e6d6c1] bg-[#f6eddf] py-1 pl-4 pr-2">
            <h2 className="text-sm font-bold">Thông báo</h2>
            <div className="flex items-center gap-1">
              {notifications.length > 0 && <button type="button" onClick={onClear}
                className="min-h-10 rounded-lg px-2 text-xs font-semibold text-[#754722] hover:bg-[#eadac4]">Xóa tất cả</button>}
              <button type="button" aria-label="Đóng thông báo" onClick={() => {
                onOpenChange(false);
                buttonRef.current?.focus({ preventScroll: true });
              }} className="grid size-10 place-items-center rounded-lg hover:bg-[#eadac4]">
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
          {notifications.length === 0 ? (
            <p className="px-4 py-5 text-sm text-[#6d5240]">Chưa có thông báo mới.</p>
          ) : (
            <ul className="max-h-[min(24rem,calc(100dvh-9rem))] divide-y divide-[#eadfce] overflow-y-auto overscroll-contain [scrollbar-width:none]">
              {notifications.map((notification) => (
                <li key={notification.id} className="flex min-w-0 items-start gap-2 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold [overflow-wrap:anywhere]">{notification.message}</p>
                    {notification.time && <p className="mt-0.5 text-xs text-[#6d5240]">{notification.time}</p>}
                  </div>
                  {renderAction?.(notification) ?? (
                    <button type="button" onClick={() => onRead(notification.id)}
                      className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#624124] hover:bg-[#f0e3d0]">
                      <Check size={14} aria-hidden="true" /> Đã xem
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
