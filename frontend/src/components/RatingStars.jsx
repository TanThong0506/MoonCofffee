import { useId, useState } from 'react';
import { Star } from 'lucide-react';

const scores = [1, 2, 3, 4, 5];
const formatScore = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

export function RatingStars({ value, size = 15, className = 'text-[#9a6734]' }) {
  const score = Math.max(0, Math.min(5, Number(value) || 0));

  return (
    <span role="img" aria-label={`${formatScore.format(score)} trên 5 sao`}
      className={`inline-flex shrink-0 items-center gap-0.5 ${className}`}>
      {scores.map((star) => {
        const fill = Math.max(0, Math.min(1, score - star + 1));
        return (
          <span key={star} aria-hidden="true" className="relative block">
            <Star size={size} className={fill === 1 ? 'fill-current' : 'opacity-40'} />
            {fill > 0 && fill < 1 && (
              <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
                <Star size={size} className="max-w-none fill-current" />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
}

export function RatingInput({ value, onChange, label, labels, disabled = false, className = '' }) {
  const groupName = useId();
  const [preview, setPreview] = useState(null);
  const displayed = disabled ? value : preview ?? value;

  return (
    <fieldset disabled={disabled} className={`min-w-0 ${className}`}>
      <legend className="text-sm font-semibold">{label}</legend>
      <div className="inline-flex max-w-full items-center py-1 text-[#9a6734]" onPointerLeave={() => setPreview(null)}>
        {scores.map((star) => (
          <label key={star} className="relative flex size-11 items-center justify-center">
            <input type="radio" name={groupName} value={star} checked={value === star}
              onChange={() => onChange(star)} aria-label={`${star} sao`} className="peer sr-only" />
            <span aria-hidden="true" onPointerEnter={(event) => { if (event.pointerType === 'mouse') setPreview(star); }}
              className="grid size-full cursor-pointer place-items-center rounded-lg transition hover:bg-[#b8864d]/10 peer-focus-visible:ring-2 peer-focus-visible:ring-current peer-disabled:cursor-default">
              <Star size={28} className={star <= displayed ? 'fill-current' : 'opacity-40'} />
            </span>
          </label>
        ))}
      </div>
      <p className="min-h-5 text-sm font-semibold text-[#87532e]">
        {displayed ? `${displayed} sao${labels?.[displayed] ? ` · ${labels[displayed]}` : ''}` : 'Chọn từ 1 đến 5 sao'}
      </p>
    </fieldset>
  );
}
