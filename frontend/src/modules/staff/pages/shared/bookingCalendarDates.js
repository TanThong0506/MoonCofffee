const shopDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

export function getBookingDay(bookingTime) {
  if (bookingTime === undefined) return shopDate.format(new Date());
  return typeof bookingTime === 'string' ? bookingTime.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || '' : '';
}

export function shiftBookingDay(day, amount) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}
