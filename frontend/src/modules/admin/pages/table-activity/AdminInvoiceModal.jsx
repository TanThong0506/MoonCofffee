import { useEffect, useId, useRef, useState } from 'react';
import { Mail } from 'lucide-react';
import ActionNotice from '../../../../components/ActionNotice';
import { getApiErrorMessage } from '../../../../api/apiErrors';
import { staffInvoiceApi } from '../../../../api/staff/staffInvoiceApi';
import StaffInvoiceDialog from '../../../staff/pages/shared/StaffInvoiceDialog';
import { isPaidStatus, primaryActivityButton } from './adminActivityUtils';

function InvoiceEmailForm({ orderId }) {
  const inputId = useId();
  const sending = useRef(false);
  const [email, setEmail] = useState('');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    let active = true;
    staffInvoiceApi.getInvoiceRecipient(orderId).then((recipient) => {
      if (!active) return;
      setEmail(recipient?.email ?? '');
      setReady(true);
    }).catch((error) => {
      if (active) setNotice({ error: true, message: getApiErrorMessage(error, 'Chưa kiểm tra được quyền gửi hóa đơn.') });
    });
    return () => { active = false; };
  }, [orderId]);

  const send = async (event) => {
    event.preventDefault();
    if (!ready || sending.current) return;
    sending.current = true;
    setBusy(true);
    setNotice(null);
    try {
      await staffInvoiceApi.sendInvoiceEmail(orderId, email.trim());
      setNotice({ error: false, message: 'Đã gửi tệp hóa đơn qua email.' });
    } catch (error) {
      const fieldError = error?.response?.data?.fieldErrors?.email;
      setNotice({ error: true, message: fieldError || getApiErrorMessage(error, 'Chưa gửi được hóa đơn. Vui lòng thử lại.') });
      if (error?.response?.status === 409) setReady(false);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  return (
    <form onSubmit={send} className="space-y-2 rounded-xl border border-slate-800 bg-slate-950 p-3 sm:p-4">
      <label htmlFor={inputId} className="block text-sm font-semibold">Email nhận hóa đơn</label>
      {ready && <div className="flex flex-wrap gap-2">
        <input id={inputId} type="email" autoComplete="email" required maxLength={254}
          disabled={busy} value={email} placeholder="email@gmail.com"
          onChange={(event) => { setEmail(event.target.value); setNotice(null); }}
          className="min-h-11 min-w-0 flex-1 basis-48 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm" />
        <button type="submit" disabled={busy} className={primaryActivityButton}>
          <Mail size={16} aria-hidden="true" /> {busy ? 'Đang gửi…' : 'Gửi hóa đơn'}
        </button>
      </div>}
      {!ready && !notice && <p role="status" className="text-sm">Đang kiểm tra hóa đơn…</p>}
      {notice && <ActionNotice type={notice.error ? 'error' : 'success'} message={notice.message}
        noticeKey={notice} transient={ready} onClose={ready ? () => setNotice(null) : undefined} />}
    </form>
  );
}

export default function AdminInvoiceModal({ state, canEmailInvoice }) {
  const invoice = state.invoiceModal;
  const emailActions = canEmailInvoice && invoice && isPaidStatus(invoice.paymentStatus)
    ? <InvoiceEmailForm key={invoice.orderId} orderId={invoice.orderId} />
    : null;
  return <StaffInvoiceDialog invoice={invoice} onClose={() => state.setInvoiceModal(null)} extraActions={emailActions} />;
}
