import LoadingState from '../../../components/LoadingState';
import { useCallback, useEffect, useState } from 'react';
import { ChevronLeft, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { staffBookingApi } from '../../../api/staff/staffBookingApi';
import BookingCalendar from './shared/BookingCalendar';
import { getBookingDay } from './shared/bookingCalendarDates';

export default function CashierBookingSchedulePage() {
  const [bookings, setBookings] = useState([]);
  const [day, setDay] = useState(getBookingDay);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await staffBookingApi.getBookings();
      const list = response?.data ?? response;
      if (!Array.isArray(list)) throw new Error('Dữ liệu lịch đặt bàn không hợp lệ.');
      setBookings(list);
    } catch (exception) {
      setError(getApiErrorMessage(exception, 'Không thể tải lịch đặt bàn.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  return (
    <main className="min-h-dvh bg-[#0B0F19] p-3.5 text-slate-100 sm:p-6">
      <div className="mx-auto max-w-4xl space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <Link to="/staff/dashboard" aria-label="Về trang chủ nhân viên" title="Trang chủ"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-700 text-slate-200 transition hover:bg-slate-900">
              <ChevronLeft size={20} aria-hidden="true" />
            </Link>
            <h1 className="text-lg font-bold text-slate-100">Lịch đặt bàn</h1>
          </div>
          <button type="button" onClick={load} disabled={loading} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-700 px-3 text-sm text-slate-200 hover:bg-slate-900 disabled:opacity-50">
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Tải lại
          </button>
        </header>
        {loading ? <LoadingState tone="dark" message="Đang tải lịch đặt bàn…" /> :
          error ? <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">{error}</p> :
            <BookingCalendar bookings={bookings} day={day} onDayChange={setDay} statusFilter="ALL" linkToDetails={false} />}
      </div>
    </main>
  );
}
