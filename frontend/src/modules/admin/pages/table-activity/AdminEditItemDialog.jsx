import { useEffect, useId, useRef, useState } from 'react';
import { getApiErrorMessage } from '../../../../api/apiErrors';

export default function AdminEditItemDialog({ item, onClose, onSave }) {
  const dialog = useRef(null);
  const title = useId();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      await onSave({ quantity: Number(fields.get('quantity')), note: fields.get('note') });
    } catch (failure) {
      setError(getApiErrorMessage(failure, 'Chưa cập nhật được món.'));
      setSaving(false);
    }
  };

  return (
    <dialog ref={dialog} aria-labelledby={title} onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl backdrop:bg-black/65">
      <form className="space-y-4" onSubmit={submit}>
        <h2 id={title} className="text-lg font-bold">Sửa món · {item.productName}</h2>
        <label className="block text-sm">Số lượng
          <input name="quantity" type="number" min="1" max="99" step="1" required defaultValue={item.quantity}
            className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2" />
        </label>
        <label className="block text-sm">Ghi chú
          <textarea name="note" rows="3" maxLength="255" defaultValue={item.note || ''}
            className="mt-1 block w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2" />
        </label>
        {error && <p role="alert" className="rounded-lg bg-rose-950/70 p-3 text-sm text-rose-100">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" disabled={saving} onClick={onClose} className="rounded-lg border border-slate-700 px-4 py-2 text-sm">Hủy</button>
          <button type="submit" disabled={saving} className="rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950 disabled:opacity-50">
            {saving ? 'Đang lưu…' : 'Lưu món'}
          </button>
        </div>
      </form>
    </dialog>
  );
}
