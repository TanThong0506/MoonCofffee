import { X } from 'lucide-react';
import ImageFileField from '../../../components/ImageFileField';

export default function NewsImageFields({ images, onChange, disabled }) {
  const setImage = (index, image) => {
    onChange(Array.from({ length: 3 }, (_, slot) => slot === index ? image : images[slot]));
  };
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-2 text-xs font-semibold">Ảnh minh họa · tối đa 3 ảnh</legend>
      <div className="grid grid-cols-3 gap-2 sm:max-w-lg sm:gap-3">
        {Array.from({ length: 3 }, (_, index) => {
          const image = images[index];
          return (
            <div key={index} className="relative">
              <ImageFileField label={'ảnh ' + (index + 1)} className="aspect-square sm:aspect-[4/3]"
                file={typeof image === 'string' ? null : image} existingUrl={typeof image === 'string' ? image : null}
                onChange={(file) => setImage(index, file)} disabled={disabled} />
              {image && <button type="button" aria-label={'Bỏ ảnh ' + (index + 1)} onClick={() => setImage(index, null)}
                className="absolute right-1.5 top-1.5 rounded-full bg-[#271a13]/85 p-1.5 text-white hover:bg-rose-700">
                <X size={14} aria-hidden="true" />
              </button>}
            </div>
          );
        })}
      </div>
    </fieldset>
  );
}
