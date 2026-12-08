import { STORE_NAME } from '../../../../config/storeBrand';
import BrandMark from '../../../../components/BrandMark';
import { X } from 'lucide-react';
import React from 'react';
import { formatVND } from './bookingUtils';
import { isPaidStatus } from '../../../../api/paymentStatus';


export default function BookingInvoiceModal({ model }) {
  const { invoiceBooking, setInvoiceBooking } = model;
  const paid = isPaidStatus(invoiceBooking?.paymentStatus);
  return (
<>
{invoiceBooking && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white border border-[#EADFCF] max-w-md w-full rounded-3xl p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between border-b border-dashed border-[#D9CBB5] pb-3">
                <BrandMark className="mr-3 size-9 shrink-0" />
                <div className="flex-1">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-[#C6A15B]">{STORE_NAME}</span>
                  <h3 className="text-base font-serif font-bold text-[#1C140E]">
                    {paid ? 'Hóa đơn đặt bàn' : 'Chi tiết đặt bàn'} #{invoiceBooking.bookingId}
                  </h3>
                </div>
                <button type="button" onClick={() => setInvoiceBooking(null)} className="text-stone-400"><X size={18} /></button>
              </div>

              <div className="text-xs space-y-1 text-[#5A4333]">
                <p className="flex justify-between"><span>Khách hàng:</span><strong>{invoiceBooking.customerName}</strong></p>
                <p className="flex justify-between"><span>Bàn / Khu vực:</span><strong>{invoiceBooking.tableName} {invoiceBooking.areaName ? `(${invoiceBooking.areaName})` : ''}</strong></p>
                <p className="flex justify-between"><span>Giờ hẹn:</span><strong>{new Date(invoiceBooking.bookingTime).toLocaleString('vi-VN')}</strong></p>
                <p className="flex justify-between"><span>Thanh toán:</span><strong>{invoiceBooking.paymentMethod} ({paid ? 'Đã thanh toán' : 'Chưa thanh toán'})</strong></p>
              </div>

              <div className="border-t border-b border-dashed border-[#D9CBB5] py-3 space-y-2 max-h-48 overflow-y-auto">
                {(invoiceBooking.items || []).map((it, idx) => (
                  <div key={idx} className="text-xs flex justify-between">
                    <div>
                      <span className="font-bold">{it.quantity}x {it.productName}</span>
                      {it.sizeName && <span className="text-[10px] text-[#8C6239] ml-1">[{it.sizeName}]</span>}
                      {it.toppings?.length > 0 && (
                        <span className="block text-[10px] text-[#7A6250]">
                          + {it.toppings.map((t) => `${t.toppingName} x${t.quantity}`).join(', ')}
                        </span>
                      )}
                    </div>
                    <span className="font-bold">{formatVND(it.itemTotal)}</span>
                  </div>
                ))}
              </div>

              <div className="text-xs space-y-1">
                <div className="flex justify-between"><span>Tạm tính:</span><span>{formatVND(invoiceBooking.totalAmount)}</span></div>
                {Number(invoiceBooking.discountAmount) > 0 && (
                  <div className="flex justify-between text-emerald-700 font-bold">
                    <span>Giảm giá ({invoiceBooking.voucherCode}):</span>
                    <span>-{formatVND(invoiceBooking.discountAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-sm font-extrabold text-[#1C140E] pt-1">
                  <span>Tổng cộng:</span>
                  <span className="text-[#8C6239]">{formatVND(invoiceBooking.finalAmount)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setInvoiceBooking(null)}
                className="w-full py-2.5 rounded-xl bg-[#3D291D] text-white font-bold text-xs uppercase"
              >
                Đóng Hóa Đơn
              </button>
            </div>
          </div>
        )}
</>
  );
}
