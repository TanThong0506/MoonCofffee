import ImageFileField from './ImageFileField';

export default function ReceiptImageField({ file, existingUrl, onChange, disabled }) {
  return (
    <div className="space-y-2">
      <ImageFileField file={file} existingUrl={existingUrl} onChange={onChange} disabled={disabled}
        label="ảnh chứng từ" className="h-28 [&>img]:object-contain" />
      {file && <button type="button" disabled={disabled} onClick={() => onChange(null)}
        className="text-xs underline">Bỏ ảnh vừa chọn</button>}
    </div>
  );
}
