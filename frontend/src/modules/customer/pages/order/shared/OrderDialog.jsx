import { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export function OrderDialog({ title, onClose, busy = false, className = '', children }) {
  const dialog = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}
      className={`coffee-customer-surface m-auto max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto p-5 text-[var(--coffee-ink)] shadow-xl backdrop:bg-[#23180f]/60 sm:p-6 ${className}`}
    >
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 id={titleId} className="font-serif text-xl font-bold">{title}</h2>
        <button type="button" onClick={onClose} disabled={busy} aria-label="Đóng" className="coffee-customer-pill coffee-customer-icon-button disabled:opacity-50">
          <X size={18} aria-hidden="true" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
