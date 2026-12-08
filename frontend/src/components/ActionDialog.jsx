import { vnd as sharedVnd } from '../utils/money';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { isWorkspacePath } from '../modules/auth/portalAccess';
import ActionNotice from './ActionNotice';

const ActionDialogContext = createContext(null);
const vnd = sharedVnd;

export function ActionDialogProvider({ children }) {
  const { pathname } = useLocation();
  const customer = !isWorkspacePath(pathname);
  const element = useRef(null);
  const pending = useRef(null);
  const [request, setRequest] = useState(null);
  const [notice, setNotice] = useState(null);
  const [value, setValue] = useState('');

  const finish = useCallback((result) => {
    const resolve = pending.current;
    pending.current = null;
    if (element.current?.open) element.current.close();
    setRequest(null);
    resolve?.(result);
  }, []);

  const ask = useCallback((settings) => {
    if (settings.notice && !settings.field) {
      setNotice({ ...settings });
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      pending.current?.(null);
      pending.current = resolve;
      setValue(settings.initialValue ?? '');
      setRequest(settings);
    });
  }, []);

  useEffect(() => { finish(null); setNotice(null); }, [pathname, finish]);
  useEffect(() => {
    if (request && !element.current.open) element.current.showModal();
  }, [request]);

  const received = value.trim() === '' ? null : Number(value);
  const change = request?.amountDue != null && Number.isFinite(received) ? received - request.amountDue : null;

  return (
    <ActionDialogContext.Provider value={ask}>
      {children}
      {notice && <ActionNotice {...notice} noticeKey={notice} floating onClose={() => setNotice(null)} />}
      {request && (
        <dialog ref={element} aria-labelledby="action-dialog-title"
          aria-describedby={request.message ? 'action-dialog-message' : undefined}
          onCancel={(event) => { event.preventDefault(); finish(null); }}
          className={`action-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl backdrop:bg-slate-950/70 sm:p-6${customer ? ' coffee-action-dialog' : ''}`}>
          <form className="space-y-4" onSubmit={(event) => { event.preventDefault(); finish(request.field ? value.trim() : true); }}>
            <h2 id="action-dialog-title" className="text-lg font-bold">{request.title}</h2>
            {request.message && <p id="action-dialog-message" className="break-words text-sm text-slate-300">{request.message}</p>}
            {request.field && (
              <label className="block space-y-2 text-sm font-medium text-slate-200">
                <span>{request.field}</span>
                {request.options ? (
                  <select autoFocus required value={value} onChange={(event) => setValue(event.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-base">
                    <option value="">Chọn một mục</option>
                    {request.options.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
                  </select>
                ) : request.multiline ? (
                  <textarea autoFocus rows={3} required={request.required} maxLength={request.maxLength}
                    value={value} onChange={(event) => setValue(event.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-base" />
                ) : (
                  <input autoFocus required={request.required} type={request.type || 'text'} min={request.min}
                    step={request.step} inputMode={request.inputMode}
                    value={value} onChange={(event) => setValue(event.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 text-base" />
                )}
              </label>
            )}
            {request.amountDue != null && (
              <dl className="space-y-2 rounded-xl border border-slate-700 bg-slate-950 p-3 text-sm" aria-live="polite">
                <div className="flex justify-between gap-3"><dt>Cần thu</dt><dd>{vnd.format(request.amountDue)}</dd></div>
                <div className="flex justify-between gap-3 font-semibold">
                  <dt>{change != null && change < 0 ? 'Còn thiếu' : 'Tiền thối cho khách'}</dt>
                  <dd className={change != null && change < 0 ? 'text-amber-300' : 'text-emerald-300'}>
                    {change == null ? '—' : vnd.format(Math.abs(change))}
                  </dd>
                </div>
              </dl>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              {!request.notice && <button type="button" onClick={() => finish(null)} className="min-h-11 rounded-xl border border-slate-700 px-4 text-sm font-semibold">Hủy</button>}
              <button type="submit" disabled={request.amountDue != null && (change == null || change < 0)}
                className={`min-h-11 rounded-xl px-4 text-sm font-bold disabled:opacity-50 ${request.danger ? 'bg-rose-600 text-white hover:bg-rose-500' : 'bg-amber-400 text-slate-950 hover:bg-amber-300'}`}>{request.confirmLabel || 'Xác nhận'}</button>
            </div>
          </form>
        </dialog>
      )}
    </ActionDialogContext.Provider>
  );
}

export function useActionDialog() {
  return useContext(ActionDialogContext);
}
