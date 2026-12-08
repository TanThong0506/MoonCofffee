import { ImagePlus, Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import MediaImage from './MediaImage';
import { useImagePreview } from './useImagePreview';

export default function ImageFileField({ file, existingUrl, onChange, disabled, label, className = '' }) {
  const input = useRef(null);
  const preview = useImagePreview(file);
  const [error, setError] = useState('');
  const src = preview || existingUrl;
  const pick = (event) => {
    const image = event.currentTarget.files[0];
    event.currentTarget.value = '';
    if (!image) return;
    if (!image.size || image.size > 5 * 1024 * 1024) {
      setError('Chọn ảnh có dung lượng tối đa 5 MB.');
      return;
    }
    if (image.type && !image.type.startsWith('image/') && image.type !== 'application/octet-stream') {
      setError('Tệp đã chọn phải là ảnh.');
      return;
    }
    setError('');
    onChange(image);
  };

  return (
    <div className="min-w-0">
      <button type="button" disabled={disabled} aria-label={(src ? 'Thay ' : 'Thêm ') + label}
        onClick={() => input.current?.click()}
        className={`group relative grid w-full place-items-center overflow-hidden rounded-xl border border-dashed border-current/25 bg-current/5 outline-offset-2 hover:border-current/60 disabled:opacity-50 ${className}`}>
        {src ? <>
          <MediaImage src={src} alt="" deliveryWidth={480} className="absolute inset-0 size-full object-cover" />
          <Pencil size={25} aria-hidden="true" className="absolute bottom-2 right-2 rounded-full bg-[#271a13]/85 p-1.5 text-white" />
        </> : <>
          <span className="grid justify-items-center gap-1 px-1 text-center text-xs font-semibold">
            <ImagePlus size={22} aria-hidden="true" /> {label}
          </span>
        </>}
      </button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif,image/heic,image/heif,.heic,.heif" hidden disabled={disabled} onChange={pick} />
      {error && <p role="alert" className="mt-1 text-xs font-medium text-rose-500">{error}</p>}
    </div>
  );
}
