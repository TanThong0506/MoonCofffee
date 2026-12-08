import { useEffect, useState } from 'react';

const EARLY_MS = 15 * 60_000;
const HOLD_MS = 30 * 60_000;
const NO_BOOKINGS = [];

export const earlyCheckInNote = 'Có thể check-in từ 15 phút trước giờ hẹn.';

export function bookingTimestamp(bookingTime) {
  if (typeof bookingTime !== 'string') return NaN;
  const hasOffset = /(?:Z|[+-]\d{2}:\d{2})$/i.test(bookingTime);
  return Date.parse(hasOffset ? bookingTime : `${bookingTime}+07:00`);
}

export function getBookingCheckInState(bookingTime, now) {
  const time = bookingTimestamp(bookingTime);
  if (!Number.isFinite(time)) return 'UNKNOWN';
  if (now < time - EARLY_MS) return 'EARLY';
  return now <= time + HOLD_MS ? 'OPEN' : 'ENDED';
}

export function useBookingCheckInClock(bookings = NO_BOOKINGS, selectedTime = null, trackAppointmentTime = false) {
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const dates = bookings.filter((booking) => String(booking.status).toUpperCase() === 'APPROVED')
      .map((booking) => booking.bookingTime);
    const changes = [...dates, selectedTime].flatMap((date) => {
      const time = bookingTimestamp(date);
      return Number.isFinite(time) ? [time - EARLY_MS, time + HOLD_MS + 1] : [];
    });
    if (trackAppointmentTime) {
      for (const booking of bookings) {
        const time = bookingTimestamp(booking.bookingTime);
        if (Number.isFinite(time)) changes.push(time + 1);
      }
    }
    let timer;
    const sync = () => {
      window.clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      const next = changes.reduce((earliest, change) => change > current ? Math.min(earliest, change) : earliest, Infinity);
      if (Number.isFinite(next)) timer = window.setTimeout(sync, Math.min(next - current, 2_147_483_647));
    };

    timer = window.setTimeout(sync);
    window.addEventListener('focus', sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', sync);
    };
  }, [bookings, selectedTime, trackAppointmentTime]);

  return now;
}
