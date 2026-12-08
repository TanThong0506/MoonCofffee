import { X } from 'lucide-react';
import BookingTableGrid from './BookingTableGrid';


export default function AdminBookingCreateModal({state}) {
 const { customers, showCreateBookingModal, setShowCreateBookingModal, bookingForm, setBookingForm, allTablesFlat, handleCreateBooking } = state;
 return (<>
{showCreateBookingModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="create-booking-title"
            className="max-h-[calc(100dvh-2rem)] w-full max-w-2xl space-y-4 overflow-y-auto rounded-3xl border border-slate-700 bg-slate-900 p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <h3 id="create-booking-title" className="text-lg font-bold text-amber-400">Tạo lịch đặt bàn</h3>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setShowCreateBookingModal(false)}
                className="p-1.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-3">
              <select
                value={bookingForm.customerId}
                onChange={(e) => {
                  const cust = customers.find((c) => String(c.id) === e.target.value);
                  setBookingForm((p) => ({
                    ...p,
                    customerId: e.target.value,
                    customerName: cust ? cust.fullName || cust.name || '' : p.customerName,
                    customerPhone: cust ? cust.phone || '' : p.customerPhone,
                    customerEmail: cust ? cust.email || '' : p.customerEmail,
                  }));
                }}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-100"
              >
                <option value="">-- Chọn khách thành viên (hoặc nhập tay bên dưới) --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName || c.name} ({c.phone || c.email})
                  </option>
                ))}
              </select>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  placeholder="Tên khách hàng..."
                  value={bookingForm.customerName}
                  onChange={(e) => setBookingForm((p) => ({ ...p, customerName: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
                <input
                  type="text"
                  placeholder="Số điện thoại..."
                  value={bookingForm.customerPhone}
                  onChange={(e) => setBookingForm((p) => ({ ...p, customerPhone: e.target.value }))}
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <input
                  type="number"
                  min="1"
                  aria-label="Số khách"
                  placeholder="Số khách"
                  value={bookingForm.numberOfPeople}
                  onChange={(e) =>
                    setBookingForm((p) => ({ ...p, numberOfPeople: e.target.value }))
                  }
                  className="bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
                <input
                  type="datetime-local"
                  aria-label="Thời gian khách đến"
                  value={bookingForm.bookingTime}
                  onChange={(e) => setBookingForm((p) => ({ ...p, bookingTime: e.target.value }))}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
                />
              </div>

              <div className="space-y-2 rounded-xl border border-slate-800 p-3">
                <h4 className="text-sm font-semibold text-slate-100">Chọn bàn <span className="text-xs font-normal text-slate-400">(tùy chọn)</span></h4>
                <BookingTableGrid tables={allTablesFlat.filter((table) => table.status !== 'OUT_OF_SERVICE')}
                  value={bookingForm.tableId} onChange={(tableId) => setBookingForm((previous) => ({ ...previous, tableId }))}
                  clearLabel="Bỏ chọn bàn" />
              </div>

              <input
                type="text"
                placeholder="Ghi chú đặt bàn..."
                value={bookingForm.note}
                onChange={(e) => setBookingForm((p) => ({ ...p, note: e.target.value }))}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white"
              />

              <label className="flex items-center gap-2.5 text-sm text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={bookingForm.autoApprove}
                  onChange={(e) =>
                    setBookingForm((p) => ({ ...p, autoApprove: e.target.checked }))
                  }
                  className="accent-emerald-500 w-4 h-4"
                />
                <span>Yêu cầu duyệt khi tạo (máy chủ quyết định)</span>
              </label>
            </div>

            <button
              onClick={handleCreateBooking}
              className="w-full py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm cursor-pointer"
            >
              Lưu Lịch Đặt Bàn
            </button>
          </div>
        </div>
      )}
 </>);
}
