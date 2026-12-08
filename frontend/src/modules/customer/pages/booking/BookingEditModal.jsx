import QuantityInput from '../../../../components/QuantityInput';
import { X, Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import React from 'react';
import { formatVND } from './bookingUtils';


export default function BookingEditModal({ model }) {
  const { areas, checkEditTablesAvailability, editAreaId, editAvailabilityMap, editBooking, editDateStr, editItems, editNote, editTableId, editTimeStr, handleSaveEditBooking, handleUpdateEditItemQty, loadingEditTables, openCustomizeProductModal, products, setEditAreaId, setEditBooking, setEditDateStr, setEditItems, setEditNote, setEditTableId, setEditTimeStr, submittingEdit } = model;
  return (
<>
{editBooking && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white border border-[#EADFCF] max-w-xl w-full rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#EADFCF] pb-3">
                <h3 className="text-base font-serif font-bold text-[#1C140E]">
                  Cập Nhật Đơn #{editBooking.bookingId}
                </h3>
                <button type="button" onClick={() => setEditBooking(null)} className="text-stone-400"><X size={18} /></button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#7A6250] mb-1">Ngày hẹn mới</label>
                  <input
                    type="date"
                    min={new Date().toISOString().split('T')[0]}
                    value={editDateStr}
                    onChange={(e) => {
                      setEditDateStr(e.target.value);
                      checkEditTablesAvailability(`${e.target.value}T${editTimeStr}:00`, editBooking.tableId);
                    }}
                    className="w-full bg-[#FCFAF7] border border-[#E5DBCB] rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#7A6250] mb-1">Giờ hẹn mới</label>
                  <input
                    type="time"
                    value={editTimeStr}
                    onChange={(e) => {
                      setEditTimeStr(e.target.value);
                      checkEditTablesAvailability(`${editDateStr}T${e.target.value}:00`, editBooking.tableId);
                    }}
                    className="w-full bg-[#FCFAF7] border border-[#E5DBCB] rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-[#7A6250] mb-1.5">Chọn Khu Vực</label>
                <div className="flex flex-wrap gap-1.5">
                  {areas.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => {
                        setEditAreaId(a.id);
                        setEditTableId(null);
                      }}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                        Number(editAreaId) === Number(a.id)
                          ? 'bg-[#3D291D] text-[#C6A15B] border-[#3D291D]'
                          : 'bg-[#FCFAF7] border-[#E5DBCB] text-[#5A4333]'
                      }`}
                    >
                      {a.name || a.areaName}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-[#7A6250] mb-1.5 flex items-center gap-1.5">
                  <span>Chọn Bàn Trong Khu Vực</span>
                  {loadingEditTables && <Loader2 size={12} className="animate-spin text-[#8C6239]" />}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(areas.find((a) => Number(a.id) === Number(editAreaId))?.tables || []).map((t) => {
                    const info = editAvailabilityMap[t.id];
                    const disabled = loadingEditTables || info?.canBook !== true;
                    const active = Number(editTableId) === Number(t.id);

                    return (
                      <button
                        key={t.id}
                        type="button"
                        disabled={disabled}
                        onClick={() => setEditTableId(t.id)}
                        title={info?.unavailableReason || ''}
                        className={`p-2.5 rounded-xl border text-center text-xs font-bold transition ${
                          disabled
                            ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed'
                            : active
                            ? 'bg-[#3D291D] text-[#C6A15B] border-[#3D291D]'
                            : 'bg-[#FCFAF7] border-[#E5DBCB] text-[#2C1E16]'
                        }`}
                      >
                        <span className="block">{t.tableName}</span>
                        <span className="text-[9px] font-normal block mt-0.5">
                          {disabled ? 'Trùng lịch / Bận' : 'Khả dụng'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#EADFCF] pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-bold uppercase text-[#7A6250]">
                    Món Đặt Trước ({editItems.length})
                  </label>
                  {products.length > 0 && (
                    <select
                      value=""
                      onChange={(e) => {
                        const prod = products.find((p) => Number(p.id) === Number(e.target.value));
                        if (prod) openCustomizeProductModal(prod, null, 'EDIT');
                      }}
                      className="bg-[#FBF6EE] border border-[#C6A15B] rounded-lg px-2.5 py-1 text-[11px] font-bold text-[#8C6239] focus:outline-none"
                    >
                      <option value="">+ Thêm món mới...</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({formatVND(p.price)})
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {editItems.length === 0 ? (
                  <p className="text-[11px] text-stone-400 italic">Chưa có món đặt trước trong đơn này.</p>
                ) : (
                  <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                    {editItems.map((it) => (
                      <div key={it.cartItemId} className="flex items-center justify-between p-2 rounded-xl bg-[#FCFAF7] border border-[#E5DBCB] text-xs gap-2">
                        <div>
                          <span className="font-bold text-[#2C1E16]">{it.name || it.productName}</span>
                          {it.sizeName && (
                            <span className="ml-1 text-[10px] text-[#8C6239] font-semibold">({it.sizeName})</span>
                          )}
                          {it.toppings?.length > 0 && (
                            <span className="block text-[10px] text-[#7A6250]">
                              + {it.toppings.map((tp) => `${tp.toppingName} x${tp.quantity}`).join(', ')}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button type="button" onClick={() => handleUpdateEditItemQty(it.cartItemId, -1)} className="p-1 rounded bg-[#EADFCF]">
                            <Minus size={11} />
                          </button>
                          <QuantityInput value={it.quantity} onChange={(value) => handleUpdateEditItemQty(it.cartItemId, value - it.quantity)} />
                          <button type="button" onClick={() => handleUpdateEditItemQty(it.cartItemId, 1)} className="p-1 rounded bg-[#EADFCF]">
                            <Plus size={11} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditItems((prev) => prev.filter((x) => x.cartItemId !== it.cartItemId))}
                            className="p-1 text-rose-500"
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase text-[#7A6250] mb-1">Ghi chú đặt bàn</label>
                <textarea
                  rows={2}
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full bg-[#FCFAF7] border border-[#E5DBCB] rounded-xl p-2.5 text-xs"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditBooking(null)}
                  className="flex-1 py-2.5 rounded-xl border border-[#E5DBCB] text-xs font-bold text-[#5A4333]"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={submittingEdit}
                  onClick={handleSaveEditBooking}
                  className="flex-1 py-2.5 rounded-xl bg-[#3D291D] text-[#C6A15B] text-xs font-bold flex items-center justify-center gap-1"
                >
                  {submittingEdit ? <Loader2 size={14} className="animate-spin" /> : 'Lưu Cập Nhật'}
                </button>
              </div>
            </div>
          </div>
        )}
</>
  );
}
