const secondsPerDay = 24 * 60 * 60;
const toleranceMinutes = 15;
const toleranceSeconds = toleranceMinutes * 60;

function clockSeconds(value) {
  if (!value) return NaN;
  if (Array.isArray(value)) {
    const [hour, minute, second = 0] = value.length >= 5 ? value.slice(3) : value;
    return hour * 3600 + minute * 60 + second;
  }
  if (typeof value === 'object') {
    return value.hour * 3600 + value.minute * 60 + (value.second ?? 0);
  }
  const match = value.split('T').at(-1).match(/^(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/);
  if (!match) return NaN;
  const [, h, m, s = '0'] = match;
  if (Number(h) > 23 || Number(m) > 59 || Number(s) > 59) return NaN;
  return Number(h) * 3600 + Number(m) * 60 + Number(s);
}

export function attendanceClockOffset(time, reference) {
  const difference = clockSeconds(time) - clockSeconds(reference);
  if (difference < -secondsPerDay / 2) return difference + secondsPerDay;
  if (difference > secondsPerDay / 2) return difference - secondsPerDay;
  return difference;
}

function formatClock(seconds) {
  const wrapped = (seconds + secondsPerDay) % secondsPerDay;
  const hour = String(Math.floor(wrapped / 3600)).padStart(2, '0');
  const minute = String(Math.floor(wrapped / 60) % 60).padStart(2, '0');
  const second = wrapped % 60;
  return second ? `${hour}:${minute}:${String(second).padStart(2, '0')}` : `${hour}:${minute}`;
}

export function formatShiftRange(startTime, endTime) {
  const start = clockSeconds(startTime);
  const end = clockSeconds(endTime);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return '';
  return `${formatClock(start)} – ${formatClock(end)}${end < start ? ' (+1 ngày)' : ''}`;
}

export function validateManualAttendance({ checkIn, checkOut, startTime, endTime, workDate }) {
  if (!checkIn) return checkOut ? { checkOut: 'Nhập giờ vào trước khi nhập giờ ra.' } : {};

  const start = clockSeconds(startTime);
  const end = clockSeconds(endTime);
  if (!workDate || !Number.isFinite(start) || !Number.isFinite(end)) {
    return { checkIn: 'Ca làm chưa có đầy đủ ngày và khung giờ.' };
  }
  const errors = {};
  const inOffset = attendanceClockOffset(checkIn, startTime);
  const outOffset = attendanceClockOffset(checkOut, endTime);
  if (!Number.isFinite(inOffset)) {
    errors.checkIn = 'Giờ vào không hợp lệ.';
  } else if (Math.abs(inOffset) > toleranceSeconds) {
    errors.checkIn = `Giờ vào từ ${formatClock(start - toleranceSeconds)} đến ${formatClock(start + toleranceSeconds)} (±${toleranceMinutes} phút).`;
  }
  if (checkOut && !Number.isFinite(outOffset)) {
    errors.checkOut = 'Giờ ra không hợp lệ.';
  } else if (checkOut && Math.abs(outOffset) > toleranceSeconds) {
    errors.checkOut = `Giờ ra từ ${formatClock(end - toleranceSeconds)} đến ${formatClock(end + toleranceSeconds)} (±${toleranceMinutes} phút).`;
  } else if (checkOut && !errors.checkIn) {
    const endOnSchedule = end < start ? end + secondsPerDay : end;
    if (endOnSchedule + outOffset <= start + inOffset) errors.checkOut = 'Giờ ra phải sau giờ vào.';
  }
  return errors;
}
