import { useEffect, useId, useState } from 'react';
import { adminVoucherApi } from '../api/admin/adminVoucherApi';
import { getApiErrorMessage } from '../api/apiErrors';
import { PRODUCT_VOUCHER_SCOPE, validateVoucherForm, voucherDateChanged, voucherNow } from '../utils/voucherForm';

const inputClass = 'w-full rounded-xl border border-slate-700 bg-slate-900 p-2.5 text-slate-200 focus:border-amber-500';

function ProductOptions({ selected, onChange }) {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    adminVoucherApi.getVoucherProducts().then((response) => {
      if (current) setItems(response?.data ?? response);
    }).catch((err) => {
      if (current) setError(getApiErrorMessage(err, 'Chưa tải được sản phẩm.'));
    });
    return () => { current = false; };
  }, [attempt]);

  if (error) return <p role="alert" className="text-rose-400">{error}{' '}
    <button className="underline" type="button" onClick={() => { setError(''); setAttempt((value) => value + 1); }}>Thử lại</button>
  </p>;
  if (!items) return <p role="status">Đang tải sản phẩm…</p>;
  const query = search.trim().toLocaleLowerCase('vi');
  const visible = items.filter((item) => item.name.toLocaleLowerCase('vi').includes(query));
  const unavailable = selected.filter((id) => !items.some((item) => item.id === id));
  return <>
    <input className={inputClass} type="search" aria-label="Tìm sản phẩm áp dụng voucher"
      placeholder="Tìm sản phẩm" value={search} onChange={(event) => setSearch(event.target.value)} />
    <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-800">
      {unavailable.map((id) => <label key={id} className="flex cursor-pointer items-center gap-2 px-3 py-2 text-slate-400">
        <input type="checkbox" checked onChange={() => onChange(selected.filter((value) => value !== id))} />
        Sản phẩm #{id} đã bị xóa · bỏ chọn để cập nhật
      </label>)}
      {visible.map(({ id, name }) => <label key={id} className="flex cursor-pointer items-center gap-2 px-3 py-2 hover:bg-slate-800">
        <input type="checkbox" checked={selected.includes(id)} onChange={(event) =>
          onChange(event.target.checked ? [...selected, id] : selected.filter((value) => value !== id))} />
        <span>{name}</span>
      </label>)}
      {!visible.length && <p className="px-3 py-2 text-slate-400">Không tìm thấy sản phẩm.</p>}
    </div>
  </>;
}

export function VoucherScopeFields({ form, update, errors }) {
  const id = useId();
  return <fieldset className="space-y-2">
    <label htmlFor={id} className="block font-bold text-slate-300">Phạm vi áp dụng</label>
    <select id={id} className={inputClass} value={form.voucherScope}
      aria-invalid={Boolean(errors.voucherScope)} onChange={(event) => update('voucherScope', event.target.value)}>
      <option value="ALL_BILL">Toàn hóa đơn</option>
      <option value="SPECIFIC_PRODUCT">Sản phẩm đã chọn</option>
      <option value="FIRST_REGISTER">Đơn đầu tiên của thành viên</option>
    </select>
    {errors.voucherScope && <p role="alert" className="text-rose-400">{errors.voucherScope}</p>}
    {form.voucherScope === PRODUCT_VOUCHER_SCOPE && <>
      <p className="text-slate-300">Đã chọn {form.productIds.length} sản phẩm</p>
      <ProductOptions selected={form.productIds} onChange={(ids) => update('productIds', ids)} />
      {errors.productIds && <p role="alert" className="text-rose-400">{errors.productIds}</p>}
    </>}
  </fieldset>;
}

export function VoucherDateFields({ form, original, update, errors, setErrors }) {
  const id = useId();
  const today = voucherNow().slice(0, 10) + 'T00:00';
  const endMin = form.startDate && form.startDate > today ? form.startDate : today;
  return <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
    {[['startDate', 'Ngày bắt đầu', today], ['endDate', 'Ngày kết thúc', endMin]].map(([field, label, min]) => {
      const inputId = id + field;
      const validSavedValue = !voucherDateChanged(form, original, field) && form[field] && form[field] < min;
      return <div key={field}>
        <label htmlFor={inputId} className="mb-1 block font-bold text-slate-400">{label}</label>
        <input id={inputId} className={inputClass} type="datetime-local" value={form[field]}
          min={validSavedValue ? form[field] : min} aria-invalid={Boolean(errors[field])}
          aria-describedby={errors[field] ? inputId + '-error' : undefined}
          onChange={(event) => update(field, event.target.value)}
          onInvalid={(event) => {
            event.preventDefault();
            setErrors(validateVoucherForm(form, original));
          }} />
        {errors[field] && <p id={inputId + '-error'} role="alert" className="mt-1 text-rose-400">{errors[field]}</p>}
      </div>;
    })}
  </div>;
}
