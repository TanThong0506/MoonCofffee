import { STORE_NAME } from '../../../../config/storeBrand';
import { vnd as sharedVnd } from '../../../../utils/money';
export const STATUS_META = {
  PENDING: { label: 'Chờ duyệt', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  APPROVED: { label: 'Đã duyệt', badge: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  REJECTED: { label: 'Bị từ chối', badge: 'bg-rose-100 text-rose-800 border-rose-200' },
  CANCEL_REQUESTED: { label: 'Chờ duyệt hủy', badge: 'bg-orange-100 text-orange-800 border-orange-200' },
  CANCELLED: { label: 'Đã hủy', badge: 'bg-stone-200 text-stone-700 border-stone-300' },
  COMPLETED: { label: 'Đã nhận bàn', badge: 'bg-sky-100 text-sky-800 border-sky-200' },
};

export const formatVND = (val) =>
  sharedVnd.format(Number(val || 0));

export const bookingArrivalNote = `Bạn có thể check-in trước giờ hẹn 15 phút. Quán giữ bàn tối đa 30 phút sau giờ hẹn. Hẹn gặp bạn ở ${STORE_NAME}!`;
export const bookingRoomImageKey = (areaId) => 'booking-room-' + areaId;

export const getInitialFutureSlot = () => {
  const now = new Date();
  const next = new Date(now.getTime() + 60 * 60 * 1000);
  const mins = next.getMinutes();
  const roundedMin = Math.ceil(mins / 15) * 15;
  if (roundedMin === 60) {
    next.setHours(next.getHours() + 1, 0, 0, 0);
  } else {
    next.setMinutes(roundedMin, 0, 0);
  }

  return {
    dateObj: next,
    hour: String(next.getHours()).padStart(2, '0'),
    minute: String(next.getMinutes()).padStart(2, '0'),
  };
};

export const hasBookingToken = () => Boolean(localStorage.getItem('access_token') || localStorage.getItem('token') || localStorage.getItem('accessToken'));

export const readPendingBookingId = () => {
  try { return Number(sessionStorage.getItem('pending_paypal_booking_id')) || null; } catch { return null; }
};
