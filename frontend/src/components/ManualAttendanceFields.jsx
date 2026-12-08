import { useId } from 'react';

export default function ManualAttendanceFields({ form, setForm, errors }) {
  const id = useId();
  const fields = [
    { name: 'checkIn', label: 'Giờ vào' },
    { name: 'checkOut', label: 'Giờ ra', disabled: !form.checkIn },
  ];

  return (
    <div>
      <p className="mb-2 text-xs text-slate-500">Giờ vào và giờ ra được lệch tối đa 15 phút so với đầu ca và cuối ca.</p>
      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        {fields.map(({ name, label, disabled }) => {
          const fieldId = `${id}-${name}`;
          const error = errors[name];
          return (
            <div key={name} className="min-w-0">
              <label htmlFor={fieldId} className="mb-1 block text-xs font-bold text-slate-400">{label}</label>
              <input
                id={fieldId}
                type="time"
                aria-invalid={Boolean(error)}
                aria-describedby={error ? `${fieldId}-error` : undefined}
                disabled={disabled}
                className={`w-full bg-slate-950 border rounded-lg p-2.5 text-xs text-slate-200 [color-scheme:dark] disabled:opacity-40 ${error ? 'border-[#a63150]' : 'border-slate-700'}`}
                value={form[name]}
                onChange={(event) => {
                  const { value } = event.target;
                  setForm((current) => ({
                    ...current,
                    [name]: value,
                    ...(name === 'checkIn' && !value ? { checkOut: '' } : {}),
                  }));
                }}
              />
              {error && <p id={`${fieldId}-error`} role="alert" className="mt-1.5 text-xs text-rose-400">{error}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
