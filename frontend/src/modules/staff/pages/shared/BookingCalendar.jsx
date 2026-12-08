import { useMemo } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { getBookingDay, shiftBookingDay } from './bookingCalendarDates';

const shortDate = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
const longDate = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeZone: 'UTC' });
const weekdays = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
const statuses = {
  PENDING: ['Chờ duyệt', 'border-amber-400/40 text-amber-200'],
  APPROVED: ['Đã duyệt', 'border-sky-400/40 text-sky-200'],
  CANCEL_REQUESTED: ['Yêu cầu hủy', 'border-orange-400/40 text-orange-200'],
  COMPLETED: ['Đã nhận bàn', 'border-emerald-400/40 text-emerald-200'],
  REJECTED: ['Từ chối', 'border-rose-400/40 text-rose-200'],
  CANCELLED: ['Đã hủy', 'border-slate-600 text-slate-300'],
};

export default function BookingCalendar({ bookings, day, onDayChange, statusFilter, linkToDetails = true }) {
  const today = getBookingDay();
  const selectedDate = new Date(`${day}T00:00:00Z`);
  const monday = shiftBookingDay(day, -((selectedDate.getUTCDay() + 6) % 7));
  const days = weekdays.map((weekday, index) => ({ weekday, date: shiftBookingDay(monday, index) }));

  const bookingsByDay = useMemo(() => {
    const groups = new Map();
    for (const booking of bookings) {
      const date = getBookingDay(booking.bookingTime ?? null);
      const status = String(booking.status || '').toUpperCase();
      if (!date || !(booking.bookingId ?? booking.id) || (statusFilter !== 'ALL' && status !== statusFilter)) continue;
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date).push(booking);
    }
    return groups;
  }, [bookings, statusFilter]);

  const agenda = [...(bookingsByDay.get(day) || [])].sort((a, b) => a.bookingTime.localeCompare(b.bookingTime));
  const hours = new Map();
  for (const booking of agenda) {
    const hour = `${booking.bookingTime.slice(11, 13)}:00`;
    if (!hours.has(hour)) hours.set(hour, []);
    hours.get(hour).push(booking);
  }

  return (
    <section aria-label="Lịch đặt bàn theo tuần" className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-slate-100"><CalendarDays size={18} className="text-amber-400" /> Lịch đặt bàn</h3>
          <p className="mt-1 text-xs text-slate-400">{longDate.format(selectedDate)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => onDayChange(shiftBookingDay(day, -7))} aria-label="Tuần trước" className="rounded-lg border border-slate-700 p-2 text-slate-200 hover:bg-slate-800"><ChevronLeft size={16} /></button>
          <button type="button" onClick={() => onDayChange(today)} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800">Hôm nay</button>
          <button type="button" onClick={() => onDayChange(shiftBookingDay(day, 7))} aria-label="Tuần sau" className="rounded-lg border border-slate-700 p-2 text-slate-200 hover:bg-slate-800"><ChevronRight size={16} /></button>
          <input type="date" aria-label="Chọn ngày đặt bàn" value={day} onChange={(event) => onDayChange(event.target.value || today)} className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-sm text-slate-100 [color-scheme:dark]" />
        </div>
      </header>

      <div className="overflow-x-auto pb-1">
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {days.map(({ weekday, date }) => {
            const label = shortDate.format(new Date(`${date}T00:00:00Z`));
            const count = bookingsByDay.get(date)?.length || 0;
            return (
              <button key={date} type="button" aria-pressed={date === day} aria-current={date === today ? 'date' : undefined} aria-label={`${weekday} ${label}, ${count} lịch đặt`} onClick={() => onDayChange(date)} className={`flex min-w-0 flex-col items-center gap-1 rounded-lg border px-0.5 py-2 text-[10px] transition sm:rounded-xl sm:text-xs ${date === day ? 'border-amber-400 bg-amber-400/10 text-amber-200' : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-600'}`}>
                <span>{weekday}</span>
                <span className="font-bold">{label}</span>
                <span className={count ? 'font-semibold text-sky-300' : 'text-slate-500'}>{count || '—'}{count > 0 && <span className="hidden sm:inline"> lịch</span>}</span>
              </button>
            );
          })}
        </div>
      </div>

      {hours.size === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-700 p-4 text-sm text-slate-400">Ngày này chưa có lịch theo trạng thái đã chọn.</p>
      ) : (
        <ul aria-label="Khung giờ có lịch đặt" className="divide-y divide-slate-800">
          {[...hours].map(([hour, entries]) => (
            <li key={hour} className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-2 py-2 sm:gap-3">
              <span className="pt-2 text-xs font-bold tabular-nums text-slate-400">{hour}</span>
              <ul className="grid gap-2 md:grid-cols-2">
                {entries.map((booking) => {
                  const id = booking.bookingId ?? booking.id;
                  const status = String(booking.status || '').toUpperCase();
                  const [label, color] = statuses[status] || [status, 'border-slate-600 text-slate-300'];
                  const start = booking.bookingTime.slice(11, 16);
                  const end = booking.expectedEndTime?.slice(11, 16);
                  const Card = linkToDetails ? 'a' : 'div';
                  return (
                    <li key={id}>
                      <Card href={linkToDetails ? `#booking-detail-${id}` : undefined} className="block rounded-xl border border-slate-800 bg-slate-950 px-3 py-2 text-sm hover:border-amber-400/60">
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-bold tabular-nums text-amber-200">{start}{end ? ` – ${end}` : ''}</span>
                          <span className={`rounded-full border px-2 py-0.5 text-xs ${color}`}>{label}</span>
                        </div>
                        <p className="mt-1 truncate font-semibold text-slate-100">{booking.customerName || 'Khách đặt bàn'}</p>
                        <p className="truncate text-xs text-slate-400">{[booking.tableName || (booking.tableId ? `Bàn #${booking.tableId}` : 'Chưa gán bàn'), booking.areaName, booking.numberOfPeople ? `${booking.numberOfPeople} khách` : ''].filter(Boolean).join(' · ')}</p>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
