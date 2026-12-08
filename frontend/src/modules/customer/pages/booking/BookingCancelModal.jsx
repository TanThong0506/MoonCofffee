import { ChevronLeft } from 'lucide-react';
import React from 'react';


export default function BookingCancelModal({ model }) {
  const { cancelModalBooking, cancelReason, handleConfirmCancelRequest, setCancelModalBooking, setCancelReason, submittingCancel } = model;
  return (
<>
{cancelModalBooking && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white border border-[#EADFCF] max-w-sm w-full rounded-3xl p-5 shadow-2xl space-y-3">
              <h3 className="text-base font-serif font-bold text-[#1C140E]">
                {cancelModalBooking.paymentMethod === 'PAYPAL' && cancelModalBooking.paymentStatus !== 'PAID'
                  ? `Hủy Đơn Chưa Thanh Toán #${cancelModalBooking.bookingId}`
                  : `Yêu Cầu Hủy Đơn #${cancelModalBooking.bookingId}`}
              </h3>
              <p className="text-xs text-[#7A6250]">
                {cancelModalBooking.paymentMethod === 'PAYPAL' && cancelModalBooking.paymentStatus !== 'PAID'
                  ? 'Hệ thống sẽ kiểm tra giao dịch PayPal trước khi hủy. Nhập lý do (tùy chọn):'
                  : 'Yêu cầu hủy sẽ được gửi đến nhân viên quán xác nhận. Vui lòng nhập lý do hủy:'}
              </p>
              {cancelModalBooking.paymentMethod === 'PAYPAL' && cancelModalBooking.paymentStatus === 'PAID' && (
                <p className="text-xs text-[#7A6250]">Quán sẽ xem xét yêu cầu hủy và khoản PayPal đã thu.</p>
              )}
              <textarea
                rows={3}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="VD: Thay đổi kế hoạch đột xuất..."
                className="w-full bg-[#FCFAF7] border border-[#E5DBCB] rounded-xl p-2.5 text-xs focus:outline-none"
              />
              <div className="flex gap-2">
                <button aria-label="Quay lại lịch đặt bàn"
                  type="button"
                  onClick={() => setCancelModalBooking(null)}
                  className="inline-grid min-w-11 place-items-center px-2 py-2.5 rounded-xl border border-[#E5DBCB] text-xs font-bold text-[#5A4333]"
                >
                  <ChevronLeft size={20} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={submittingCancel}
                  onClick={handleConfirmCancelRequest}
                  className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold"
                >
                  {submittingCancel
                    ? 'Đang xử lý...'
                    : cancelModalBooking.paymentMethod === 'PAYPAL' && cancelModalBooking.paymentStatus !== 'PAID'
                    ? 'Xác Nhận Hủy'
                    : 'Gửi Yêu Cầu Hủy'}
                </button>
              </div>
            </div>
          </div>
        )}
</>
  );
}
