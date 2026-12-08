import { useState } from 'react';
import QuantityInput from './QuantityInput';

const button = 'min-h-9 rounded-lg border border-[#dfcfb8] px-2.5 text-xs font-semibold text-[#5f422a] hover:bg-[#f4e8d6] disabled:opacity-50';

export default function TakeawayLineEditor({ item, disabled, onChange }) {
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const save = async (change) => {
    if (await onChange(change)) setOpen(false);
  };

  if (!open) return <button type="button" className={button} disabled={disabled} onClick={() => {
    setQuantity(item.quantity || 1);
    setNote(item.note || '');
    setOpen(true);
  }}>Sửa món</button>;

  return (
    <form className="space-y-2 rounded-xl border border-[#dfcfb8] bg-[#fffaf2] p-2.5 text-[#39281c]"
      onSubmit={(event) => { event.preventDefault(); if (!disabled) void save({ quantity, note }); }}>
      <div className="flex flex-wrap items-center gap-2">
        <QuantityInput value={quantity} onChange={setQuantity} max={99} disabled={disabled} />
        <input type="text" aria-label="Ghi chú món" maxLength={255} value={note}
          onChange={(event) => setNote(event.target.value)} disabled={disabled} placeholder="Ghi chú"
          className="min-h-9 min-w-28 flex-1 rounded-md border border-[#dfcfb8] bg-transparent px-2 text-sm" />
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button type="submit" className={button} disabled={disabled}>Lưu món</button>
        <button type="button" className={button} disabled={disabled} onClick={() => setOpen(false)}>Hủy sửa</button>
        <button type="button" className={`${button} text-rose-800`} disabled={disabled} onClick={() => void save(null)}>Bỏ món</button>
      </div>
    </form>
  );
}
