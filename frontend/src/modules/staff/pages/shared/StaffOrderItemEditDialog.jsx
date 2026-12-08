import { useState } from 'react';
import { Pencil, X } from 'lucide-react';
import { staffActivityApi } from '../../../../api/staff/staffActivityApi';
import { extractErrorMessage } from '../../../admin/pages/table-activity/adminActivityUtils';

export default function StaffOrderItemEditDialog({ item, bill, onClose, onSaved }) {
  const [quantity, setQuantity] = useState(String(item.quantity ?? 1));
  const [note, setNote] = useState(item.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const id = item.itemId ?? item.id;
  const source = item.source ?? bill.source;
  const validQuantity = /^\d{1,2}$/.test(quantity) && Number(quantity) >= 1 && Number(quantity) <= 99;

  const submit = async (event) => {
    event.preventDefault();
    if (!id || !source || !validQuantity || note.length > 255) return;
    setBusy(true);
    setError('');
    try {
      await staffActivityApi.updateItem(id, source, { quantity: Number(quantity), note: note.trim() || null });
      await onSaved?.();
      onClose();
    } catch (failure) {
      setError(extractErrorMessage(failure, 'Không thể cập nhật món. Tải lại đơn rồi thử lại.'));
    } finally {
      setBusy(false);
    }
  };

  return <div className="fixed inset-0 z-[110] flex items-center justify-center bg-[#21150f]/55 p-4 backdrop-blur-[3px]"
    onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
    <form onSubmit={submit} className="w-full max-w-md overflow-hidden rounded-3xl border border-[#ead8bd] bg-[#fffdf9] shadow-2xl">
      <header className="flex items-center justify-between gap-3 bg-[#3b281e] px-5 py-4 text-[#fff8ed]">
        <div className="flex min-w-0 items-center gap-3"><span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#d4ac71] text-[#3b281e]"><Pencil size={17} /></span>
          <div className="min-w-0"><p className="text-xs font-bold uppercase tracking-[.14em] text-[#dfc49e]">Chỉnh sửa món</p>
            <h2 className="truncate text-lg font-extrabold">{item.productName ?? item.name ?? 'Món trong đơn'}</h2></div>
        </div>
        <button type="button" disabled={busy} onClick={onClose} aria-label="Đóng" className="rounded-xl p-2 text-[#f4dfc3] hover:bg-white/10 disabled:opacity-50"><X size={20} /></button>
      </header>
      <div className="space-y-4 p-5">
        <label className="block space-y-1.5"><span className="text-sm font-bold text-[#523925]">Số lượng</span>
          <input type="number" min="1" max="99" step="1" inputMode="numeric" value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            className="w-full rounded-xl border border-[#e5d2b8] bg-[#fbf6ed] px-4 py-3 text-[#35251b] outline-none focus:border-[#b8864f] focus:ring-2 focus:ring-[#c99d632e]" />
          {!validQuantity && <span className="text-xs font-semibold text-rose-700">Số lượng phải từ 1 đến 99.</span>}
        </label>
        <label className="block space-y-1.5"><span className="text-sm font-bold text-[#523925]">Ghi chú pha chế</span>
          <textarea rows="3" maxLength="255" value={note} onChange={(event) => setNote(event.target.value)}
            className="w-full resize-y rounded-xl border border-[#e5d2b8] bg-[#fbf6ed] px-4 py-3 text-[#35251b] outline-none focus:border-[#b8864f] focus:ring-2 focus:ring-[#c99d632e]" placeholder="Ví dụ: ít đá, ít ngọt" />
          <span className="block text-right text-xs text-[#9a8875]">{note.length}/255</span>
        </label>
        {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800">{error}</p>}
        <footer className="flex justify-end gap-2 border-t border-[#efe3d2] pt-4">
          <button type="button" disabled={busy} onClick={onClose} className="rounded-xl px-4 py-2.5 font-bold text-[#705b47] hover:bg-[#f6eddf]">Hủy</button>
          <button type="submit" disabled={busy || !validQuantity || note.length > 255}
            className="rounded-xl bg-[#c99d63] px-5 py-2.5 font-extrabold text-[#35251b] hover:bg-[#d7ae78] disabled:opacity-50">
            {busy ? 'Đang lưu...' : 'Lưu thay đổi'}
          </button>
        </footer>
      </div>
    </form>
  </div>;
}
