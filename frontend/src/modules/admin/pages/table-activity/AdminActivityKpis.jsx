import { Calendar, Coffee, ShoppingBag } from 'lucide-react';
import { groupBookingCalendarRows } from '../../../staff/pages/shared/BookingGroupActions';
import { bookingTimestamp, useBookingCheckInClock } from '../../../staff/pages/shared/useBookingCheckInClock';
import { isActiveTakeaway } from './adminActivityUtils';

export default function AdminActivityKpis({ state }) {
  const { activeTab, setActiveTab, allTablesFlat, bookings, takeawayOrders } = state;
  const now = useBookingCheckInClock(bookings, null, true);
  const occupiedCount = allTablesFlat.filter(({ status }) => status === 'OCCUPIED' || status === 'PAYMENT_REQUESTED').length;
  const upcoming = groupBookingCalendarRows(bookings).filter(({ status, bookingTime }) =>
    ['PENDING', 'APPROVED', 'CANCEL_REQUESTED'].includes(status) && bookingTimestamp(bookingTime) >= now);
  const pendingCount = upcoming.filter(({ status }) => status === 'PENDING').length;
  const takeawayCount = takeawayOrders.filter(isActiveTakeaway).length;
  const cards = [
    { tab: 'MAP', title: 'Bàn đang có khách', value: `${occupiedCount} bàn`, icon: Coffee },
    { tab: 'BOOKINGS', title: 'Lịch đặt sắp tới', value: `${upcoming.length} lịch`, detail: `${pendingCount} lịch chưa duyệt`, icon: Calendar },
    { tab: 'TAKEAWAY', title: 'Đơn mang về', value: `${takeawayCount} đơn`, icon: ShoppingBag },
  ];

  return (
    <div role="group" aria-label="Hoạt động tại bàn, đặt bàn và mang về" className="grid grid-cols-3 gap-2 sm:gap-3">
      {cards.map(({ tab, title, value, detail, icon: Icon }) => (
        <button key={tab} type="button" aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)}
          className={`flex min-w-0 flex-col rounded-2xl border px-2.5 py-2.5 text-left transition-colors hover:border-amber-500/50 sm:px-4 sm:py-3 ${activeTab === tab ? 'activity-kpi-selected border-amber-500' : 'border-slate-800 bg-slate-900'}`}>
          <span className="flex min-h-8 w-full items-start justify-between gap-1 text-xs font-semibold leading-4 text-slate-300 sm:min-h-0 sm:items-center sm:gap-2">
            {title}<Icon size={16} className="hidden shrink-0 text-amber-400 sm:block" aria-hidden="true" />
          </span>
          <span className="mt-1 max-w-full text-lg font-bold leading-tight text-amber-300 [overflow-wrap:anywhere] sm:text-2xl">{value}</span>
          {detail && <span className="mt-1 block text-xs text-slate-300">{detail}</span>}
        </button>
      ))}
    </div>
  );
}

