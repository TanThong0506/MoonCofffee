import React from 'react';


export default function BookingPendingPayment({ model }) {
  const { cancelPendingBooking, checkingPending, isCheckingPayPal, pendingBooking, pendingBookingId, pendingCancelBusy, resumePendingBooking } = model;
  return (
<>
{pendingBookingId && (
          <div className="max-w-4xl mx-auto mb-6 bg-amber-50 border border-amber-300 rounded-2xl p-4 text-xs text-amber-900 space-y-2">
            <p className="font-extrabold">Đặt bàn chưa hoàn tất thanh toán PayPal</p>
            <p>{pendingBooking?.tableName ? `${pendingBooking.tableName} • ` : ''}Bạn có thể thanh toán lại với giỏ món đã chọn. Lịch đặt được xác nhận sau khi thanh toán thành công.</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={checkingPending || pendingCancelBusy || isCheckingPayPal} onClick={resumePendingBooking} className="px-3 py-2 bg-[#3D291D] text-white rounded-xl font-bold disabled:opacity-50">{checkingPending ? 'Đang kiểm tra...' : 'Thử lại PayPal'}</button>
              <button type="button" disabled={checkingPending || pendingCancelBusy || isCheckingPayPal} onClick={cancelPendingBooking} className="px-3 py-2 border border-rose-300 text-rose-700 rounded-xl font-bold disabled:opacity-50">{pendingCancelBusy ? 'Đang xác minh...' : 'Hủy giao dịch'}</button>
            </div>
          </div>
        )}
</>
  );
}
