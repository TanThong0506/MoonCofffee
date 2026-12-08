import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { adminProductApi } from '../../../api/admin/adminProductApi';
import { getApiErrorMessage } from '../../../api/apiErrors';

export default function ProductStockControl({ product, editable, onUpdated }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const stock = product.stockQuantity ?? 0;

  const reset = () => {
    setDraft(null);
    setMessage('');
  };

  const save = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (busy || draft == null) return;
    const quantity = Number(draft.value);
    if (!/^\d+$/.test(draft.value) || !Number.isInteger(quantity) || quantity > 2147483647) {
      setMessage('Nhập số nguyên từ 0 đến 2.147.483.647.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await adminProductApi.updateStock(product.id, quantity, draft.expected);
      onUpdated(result.stockQuantity);
      reset();
    } catch (error) {
      setMessage(getApiErrorMessage(error, 'Chưa lưu được tồn kho. Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-1 text-xs text-slate-500">
      {editable ? (
        <form onSubmit={save} onClick={(event) => event.stopPropagation()} className="flex flex-wrap items-center gap-1.5" noValidate>
          <label className="flex items-center gap-1.5">
            <span>Tồn kho</span>
            <input type="text" inputMode="numeric" autoComplete="off" aria-label={'Tồn kho ' + product.name}
              value={draft?.value ?? String(stock)} disabled={busy}
              onChange={(event) => {
                if (!/^\d*$/.test(event.target.value)) return;
                setDraft({ value: event.target.value, expected: draft?.expected ?? stock });
                setMessage('');
              }}
              onKeyDown={(event) => { if (event.key === 'Escape' && !busy) reset(); }}
              className="h-8 w-[4.5rem] rounded-lg border border-slate-700 bg-slate-950 px-2 text-sm font-semibold text-slate-100 tabular-nums" />
          </label>
          <button type="submit" title="Lưu tồn kho" aria-label={'Lưu tồn kho ' + product.name} disabled={busy || draft == null}
            aria-busy={busy} className="grid size-8 place-items-center rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-400 disabled:opacity-40">
            <Check size={15} aria-hidden="true" />
          </button>
          {draft != null && <button type="button" title="Hủy chỉnh tồn kho" aria-label="Hủy chỉnh tồn kho" disabled={busy}
            onClick={reset} className="grid size-8 place-items-center rounded-lg border border-slate-700">
            <X size={14} aria-hidden="true" />
          </button>}
        </form>
      ) : <span>Tồn kho <strong className="text-amber-500 tabular-nums">{stock}</strong></span>}
      {message && <p role="alert" className="mt-1 max-w-64 text-rose-600">{message}</p>}
      {stock === 0 && <p className="mt-1 font-semibold text-rose-600">Hết nguyên liệu</p>}
    </div>
  );
}
