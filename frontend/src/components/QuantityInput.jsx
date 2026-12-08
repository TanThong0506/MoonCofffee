import { useState } from 'react';

export default function QuantityInput({ value, onChange, min = 1, max = 2147483647, disabled, label = 'Số lượng món', className = '' }) {
  const [empty, setEmpty] = useState(false);

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={label}
      disabled={disabled}
      value={empty ? '' : value}
      onBlur={() => setEmpty(false)}
      onChange={(event) => {
        const raw = event.target.value;
        if (raw === '') {
          setEmpty(true);
          return;
        }
        const next = Number(raw);
        if (!/^\d+$/.test(raw) || !Number.isSafeInteger(next) || next > max) return;
        setEmpty(false);
        onChange(Math.max(min, next));
      }}
      className={`w-[3.25rem] min-w-0 rounded-md border border-current/20 bg-transparent px-1 py-1 text-center font-semibold tabular-nums ${className}`}
    />
  );
}
