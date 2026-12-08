import { useState } from 'react';
import { createPortal } from 'react-dom';
import { UserPlus, X } from 'lucide-react';
import adminUserApi from '../../../../api/admin/adminUserApi';

function canCreateCustomer() {
  try {
    const user = JSON.parse(localStorage.getItem('user_info') || localStorage.getItem('user') || '{}');
    const roleValue = user.roleName ?? user.role?.roleName ?? user.role ?? '';
    const role = String(roleValue).toUpperCase().replace(/^ROLE_/, '');
    const rawPermissions = user.permissions ?? user.role?.permissions ?? [];
    const permissions = (Array.isArray(rawPermissions) ? rawPermissions : []).map((entry) =>
      typeof entry === 'string' ? entry : entry?.permissionCode,
    );
    return role === 'ADMIN' || permissions.includes('USER_CREATE');
  } catch {
    return false;
  }
}

export default function QuickCreateCustomer({ onCreated, disabled = false, label = 'Tạo khách hàng' }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ fullName: '', email: '', phone: '' });
  const allowed = canCreateCustomer();
  if (!allowed) return null;

  const update = (key, value) => setForm((current) => ({ ...current, [key]: value }));
  const submit = async (event) => {
    event.preventDefault();
    const fullName = form.fullName.trim();
    const email = form.email.trim().toLowerCase();
    if (!fullName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Nhập tên khách và email hợp lệ để tạo tài khoản.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await adminUserApi.createUser({
        fullName,
        email,
        phone: form.phone.trim() || null,
      });
      const created = response?.data?.data ?? response?.data ?? response;
      if (!created?.id) throw new Error('Máy chủ chưa trả về tài khoản khách vừa tạo.');
      await onCreated?.(created);
      setForm({ fullName: '', email: '', phone: '' });
      setOpen(false);
    } catch (cause) {
      setError(cause?.response?.data?.message || cause?.response?.data?.error || cause?.message || 'Không thể tạo tài khoản khách.');
    } finally {
      setBusy(false);
    }
  };

  return <>
    <button type="button" disabled={disabled} onClick={() => { setError(''); setOpen(true); }}
      className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#d9c2a1] bg-white px-3 py-2 text-sm font-bold text-[#684629] transition hover:border-[#b88952] hover:bg-[#fbf4e9] disabled:cursor-not-allowed disabled:opacity-50">
      <UserPlus size={16} aria-hidden="true" />{label}
    </button>
    {open && createPortal(<div className="fixed inset-0 z-[120] flex items-center justify-center bg-[#21150f]/55 p-4 backdrop-blur-[3px]"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) setOpen(false); }}>
      <form onSubmit={submit} className="w-full max-w-md overflow-hidden rounded-3xl border border-[#ead8bd] bg-[#fffdf9] shadow-2xl">
        <div className="flex items-center justify-between gap-3 bg-[#3b281e] px-5 py-4 text-[#fff8ed]">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-[#d4ac71] text-[#3b281e]"><UserPlus size={19} /></span>
            <div><p className="text-xs font-bold uppercase tracking-[.16em] text-[#dfc49e]">Khách hàng mới</p><h2 className="text-lg font-extrabold">Tạo tài khoản khách</h2></div>
          </div>
          <button type="button" disabled={busy} onClick={() => setOpen(false)} aria-label="Đóng"
            className="rounded-xl p-2 text-[#f4dfc3] transition hover:bg-white/10 disabled:opacity-50"><X size={20} /></button>
        </div>
        <div className="space-y-4 p-5">
          <p className="text-sm leading-6 text-[#806b57]">Tài khoản sẽ được gắn vào bàn sau khi tạo. Khách có thể đặt mật khẩu bằng chức năng Quên mật khẩu.</p>
          <label className="block space-y-1.5"><span className="text-sm font-bold text-[#523925]">Tên khách hàng</span>
            <input autoFocus value={form.fullName} onChange={(event) => update('fullName', event.target.value)} maxLength={100}
              className="w-full rounded-xl border border-[#e5d2b8] bg-[#fbf6ed] px-4 py-3 text-[#35251b] outline-none transition focus:border-[#b8864f] focus:ring-2 focus:ring-[#c99d632e]" placeholder="Nguyễn Văn A" /></label>
          <label className="block space-y-1.5"><span className="text-sm font-bold text-[#523925]">Email</span>
            <input type="email" value={form.email} onChange={(event) => update('email', event.target.value)} maxLength={100} autoComplete="email"
              className="w-full rounded-xl border border-[#e5d2b8] bg-[#fbf6ed] px-4 py-3 text-[#35251b] outline-none transition focus:border-[#b8864f] focus:ring-2 focus:ring-[#c99d632e]" placeholder="khach@email.com" /></label>
          <label className="block space-y-1.5"><span className="text-sm font-bold text-[#523925]">Số điện thoại <span className="font-normal text-[#9a8875]">(không bắt buộc)</span></span>
            <input type="tel" value={form.phone} onChange={(event) => update('phone', event.target.value)} maxLength={20} autoComplete="tel"
              className="w-full rounded-xl border border-[#e5d2b8] bg-[#fbf6ed] px-4 py-3 text-[#35251b] outline-none transition focus:border-[#b8864f] focus:ring-2 focus:ring-[#c99d632e]" placeholder="090..." /></label>
          {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm leading-5 text-rose-800">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-[#efe3d2] pt-4">
            <button type="button" disabled={busy} onClick={() => setOpen(false)} className="rounded-xl px-4 py-2.5 font-bold text-[#705b47] transition hover:bg-[#f6eddf]">Hủy</button>
            <button type="submit" disabled={busy || !form.fullName.trim() || !form.email.trim()}
              className="rounded-xl bg-[#c99d63] px-5 py-2.5 font-extrabold text-[#35251b] shadow-sm transition hover:bg-[#d7ae78] disabled:cursor-not-allowed disabled:opacity-50">
              {busy ? 'Đang tạo...' : 'Tạo tài khoản'}
            </button>
          </div>
        </div>
      </form>
    </div>, document.body)}
  </>;
}
