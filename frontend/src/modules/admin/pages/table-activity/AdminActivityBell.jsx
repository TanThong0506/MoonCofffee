import { useId, useState } from 'react';
import { Bell, ChevronRight, X } from 'lucide-react';
import { activityButton, formatTime } from './adminActivityUtils';

export default function AdminActivityBell({ state, areaName }) {
  const { allTablesFlat, notifications, setNotifications, pendingCalls, acknowledgeTableCall, selectedTableId,
    setActiveTab, openTableDrawer, showNotifPopover, setShowNotifPopover, notifRef, isBellRinging, loadErrors } = state;
  const [scope, setScope] = useState('ALL');
  const [acceptingCall, setAcceptingCall] = useState(null);
  const id = useId();
  const tableById = new Map(allTablesFlat.map((table) => [Number(table.id), table]));
  const calls = Object.values(pendingCalls).map((call) => ({
    ...call, id: `call-${call.tableId}`, isCall: true, time: call.createdAt ? formatTime(call.createdAt) : '',
    message: call.message || `${call.tableName || tableById.get(Number(call.tableId))?.tableName || `Bàn #${call.tableId}`} đang gọi phục vụ.`,
  }));
  const items = [...calls, ...notifications.filter((item) => item.type !== 'CALL_WAITER')];
  const canFilter = Boolean(selectedTableId || areaName);
  const localItems = items.filter((item) => selectedTableId
    ? Number(item.tableId) === selectedTableId
    : item.areaName === areaName || tableById.get(Number(item.tableId))?.areaName === areaName);
  const visibleItems = canFilter && scope === 'LOCAL' ? localItems : items;

  const openNotification = (item) => {
    setShowNotifPopover(false);
    if (!item.isCall) setNotifications((previous) => previous.filter((entry) => entry.id !== item.id));
    if (String(item.type).startsWith('BOOKING_')) setActiveTab('BOOKINGS');
    else if (item.tableId) {
      if (Number(item.tableId) !== selectedTableId) {
        openTableDrawer(item.tableId, item.areaName ?? tableById.get(Number(item.tableId))?.areaName);
      }
    }
    else if (item.orderType === 'TAKEAWAY' || String(item.type).startsWith('TAKEAWAY_')) setActiveTab('TAKEAWAY');
  };

  const acceptCall = async (tableId) => {
    setAcceptingCall(tableId);
    try {
      await acknowledgeTableCall(tableId);
    } finally {
      setAcceptingCall(null);
    }
  };

  return (
    <div className="relative shrink-0" ref={notifRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && showNotifPopover) {
          setShowNotifPopover(false);
          notifRef.current?.querySelector('button')?.focus();
        }
      }}>
      <button type="button" aria-label={`Thông báo vận hành${items.length ? `, ${items.length} mục` : ''}`}
        aria-expanded={showNotifPopover} aria-controls={id} title="Thông báo vận hành"
        onClick={() => {
          if (!showNotifPopover) setScope(canFilter && localItems.length ? 'LOCAL' : 'ALL');
          setShowNotifPopover(!showNotifPopover);
        }}
        className={`${activityButton} relative size-10 px-0`}>
        <Bell size={18} aria-hidden="true" className={isBellRinging ? 'motion-safe:animate-[table-activity-bell_.55s_ease-in-out_4]' : ''} />
        {items.length > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-amber-500 px-1 text-center text-xs font-bold leading-5 text-slate-950">
          {items.length > 99 ? '99+' : items.length}
        </span>}
      </button>

      {showNotifPopover && (
        <section id={id} aria-label="Thông báo vận hành"
          className="absolute -right-10 top-full z-50 mt-2 w-[min(23rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 text-slate-100 shadow-xl sm:right-0">
          <div className="space-y-2 border-b border-slate-800 p-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-bold">Thông báo vận hành</h2>
              {visibleItems.some((item) => !item.isCall) && <button type="button"
                onClick={() => setNotifications((previous) => previous.filter((item) => !visibleItems.some((visible) => visible.id === item.id)))}
                className="text-xs font-semibold text-amber-300">Đánh dấu đã xem</button>}
            </div>
            {canFilter && <div className="flex flex-wrap gap-2">
              {[['LOCAL', selectedTableId ? 'Bàn này' : 'Khu vực này', localItems.length], ['ALL', 'Cả quán', items.length]].map(([value, label, count]) => (
                <button key={value} type="button" aria-pressed={scope === value} onClick={() => setScope(value)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${scope === value ? 'border-amber-500/40 bg-amber-500/15 text-amber-300' : 'border-slate-700 text-slate-300'}`}>
                  {label} ({count})
                </button>
              ))}
            </div>}
          </div>
          <div className="max-h-[55dvh] divide-y divide-slate-800 overflow-y-auto overscroll-contain">
            {loadErrors.calls && <p className="p-3 text-xs text-amber-300">{loadErrors.calls}</p>}
            {!visibleItems.length && <p className="p-4 text-sm text-slate-400">Chưa có thông báo.</p>}
            {visibleItems.map((item) => {
              const canOpen = item.tableId || item.orderType === 'TAKEAWAY' || /^(BOOKING|TAKEAWAY)_/.test(item.type || '');
              return <div key={item.id} className="flex items-center gap-2 px-3 py-2.5">
                {canOpen ? <button type="button" onClick={() => openNotification(item)} className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline">
                  <span className="min-w-0 flex-1 break-words text-sm">
                    <span className={item.isCall ? 'font-semibold text-amber-300' : ''}>{item.message}</span>
                    {item.time && <span className="block text-xs text-slate-400">{item.time}</span>}
                  </span>
                  <ChevronRight size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
                </button> : <div className="min-w-0 flex-1 break-words text-sm">
                  {item.message}
                  {item.time && <span className="block text-xs text-slate-400">{item.time}</span>}
                </div>}
                {item.isCall ? <button type="button" onClick={() => acceptCall(item.tableId)} disabled={acceptingCall !== null}
                  className="shrink-0 rounded-lg bg-amber-500 px-2 py-2 text-xs font-bold text-slate-950 disabled:opacity-50">
                  {acceptingCall === item.tableId ? 'Đang nhận…' : 'Nhận yêu cầu'}
                </button> : <button type="button" aria-label={`Đánh dấu đã xem thông báo ${item.message}`}
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 hover:bg-slate-800"
                  onClick={() => setNotifications((previous) => previous.filter((entry) => entry.id !== item.id))}><X size={15} aria-hidden="true" /></button>}
              </div>;
            })}
          </div>
        </section>
      )}
    </div>
  );
}
