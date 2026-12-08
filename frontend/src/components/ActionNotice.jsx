import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { createPortal } from 'react-dom';
import './actionNotice.css';

export default function ActionNotice({
  type = 'info', title, message, children, floating = false, transient = floating || !children, noticeKey, onClose,
}) {
  const [closed, setClosed] = useState(null);
  const expired = closed && closed.noticeKey === noticeKey && closed?.type === type &&
    closed.title === title && closed.message === message;
  const close = () => {
    setClosed({ noticeKey, type, title, message });
    onClose?.();
  };
  const autoClose = useEffectEvent(close);

  useEffect(() => {
    if (!transient) return;
    const timer = window.setTimeout(autoClose, 3500);
    return () => window.clearTimeout(timer);
  }, [transient, noticeKey, type, title, message]);

  if (expired) return null;
  const Icon = type === 'error' ? AlertCircle : type === 'success' ? CheckCircle2 : Info;
  const notice = (
    <div key={`${type}:${title ?? ''}:${message ?? ''}`} className={`coffee-notice${floating ? ' coffee-notice-floating' : ''}`} data-type={type}
      role={type === 'error' ? 'alert' : 'status'}>
      <Icon aria-hidden="true" size={19} />
      <div className="min-w-0 flex-1">
        {title && <strong className="block">{title}</strong>}
        {message && <p>{message}</p>}
        {children}
      </div>
      {(onClose || floating) && <button type="button" onClick={close} aria-label="Đóng thông báo"><X aria-hidden="true" size={16} /></button>}
    </div>
  );
  return floating && typeof document !== 'undefined' ? createPortal(notice, document.body) : notice;
}
