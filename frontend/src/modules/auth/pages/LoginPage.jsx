import ActionNotice from '../../../components/ActionNotice';
import { STORE_NAME } from '../../../config/storeBrand';
import BrandMark from '../../../components/BrandMark';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../../../api/authApi';
import { AuthFieldError, readAuthError, readAuthSuccess, useAuthFieldErrors } from '../AuthFieldError';
import OtpInput from '../OtpInput';
import { readOtpDeadline, useOtpSeconds } from '../otpCountdown';
import NotFoundForbiddenPage from '../../../pages/NotFoundForbiddenPage';
import { MOBILE_APP_DOWNLOADS } from '../../../config/mobileAppDownloads';
import { readLoginSession, saveLoginSession } from '../authSession';
import { loginPortalError, portalForRole, portalMismatchMessage, workspaceHome } from '../portalAccess';
import {
  ChevronLeft, Lock, Mail, Loader2, Eye, EyeOff, CheckCircle2, AlertCircle, X, ShieldCheck
} from 'lucide-react';

function LoginField({ label, icon: Icon, name, type = 'text', action, fieldProps, errors, ...inputProps }) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const attributes = fieldProps(name);

  return (
    <div>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <label htmlFor={attributes.id} className="text-sm font-semibold text-[var(--workspace-ink)]">{label}</label>
        {action}
      </div>
      <div className="workspace-login-field">
        <Icon size={18} aria-hidden="true" />
        <input {...attributes} {...inputProps} required type={visible ? 'text' : type} />
        {isPassword && (
          <button type="button" aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            onClick={() => setVisible(!visible)}>
            {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
      <AuthFieldError name={name} errors={errors} />
    </div>
  );
}

function LoginSubmit({ loading, disabled = false, children }) {
  return (
    <button type="submit" disabled={loading || disabled} aria-busy={loading} className="workspace-login-submit">
      {loading && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
      {loading ? 'Đang xử lý…' : children}
    </button>
  );
}

function LoginBack({ disabled, onClick, children }) {
  return (
    <button type="button" aria-label={children} title={children} disabled={disabled} onClick={onClick}
      className="workspace-login-link mx-auto grid size-11 place-items-center">
      <ChevronLeft size={20} aria-hidden="true" />
    </button>
  );
}

const LoginPage = ({ portal }) => {
  // Mode: 'LOGIN' | 'FORGOT_PASSWORD' | 'RESET_PASSWORD'
  const [mode, setMode] = useState('LOGIN');
  const [otpDeadline, setOtpDeadline] = useState(null);
  const otpSeconds = useOtpSeconds(mode === 'RESET_PASSWORD' ? otpDeadline : null);

  // Form Fields State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');


  // Modal Pop-up State
  const [modal, setModal] = useState({
    isOpen: false,
    type: 'success', // 'success' | 'error'
    title: '',
    message: '',
  });

  const [loading, setLoading] = useState(false);
  const [portalError, setPortalError] = useState('');
  const { errors, setErrors, fieldProps } = useAuthFieldErrors();
  const navigate = useNavigate();

  const showModal = (type, title, message) => {
    setModal({ isOpen: true, type, title, message });
  };

  const closeModal = () => {
    setModal({ ...modal, isOpen: false });
  };

  const switchMode = (nextMode) => {
    setErrors({});
    setMode(nextMode);
  };

  const showRequestError = (error, title, fallback) => {
    const { fields, message } = readAuthError(error, fallback);
    setErrors(fields);
    if (!Object.keys(fields).length || (mode === 'RESET_PASSWORD' && fields.email)) {
      showModal('error', title, fields.email || message);
    }
  };

  // 1. Xử lý Đăng nhập & Giải mã Token xác định Role điều hướng
  const handleLogin = async (e) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);

    try {
      const session = readLoginSession(await authApi.login({ email: email.trim(), password }, portal));
      if (!session) {
        showModal('error', 'Đăng nhập thất bại', 'Máy chủ chưa trả về mã xác thực.');
        return;
      }
      if (portalForRole(session.role) !== portal) {
        setPortalError(portalMismatchMessage(portal));
        return;
      }
      saveLoginSession(session);
      window.dispatchEvent(new Event('authChange'));
      navigate(workspaceHome(session.role), { replace: true });
    } catch (err) {
      const message = loginPortalError(err, portal);
      if (message) setPortalError(message);
      else showRequestError(err, 'Đăng nhập thất bại', 'Chưa thể đăng nhập. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  // 2. QUÊN MẬT KHẨU: Gửi mã OTP về Email
  const handleSendOTP = async (e) => {
    e.preventDefault();
    setErrors({});
    setLoading(true);

    try {
      const response = await authApi.forgotPassword(email.trim());
      setOtpDeadline(readOtpDeadline(response));

      showModal(
        'success',
        'Đã gửi mã OTP',
        readAuthSuccess(response, `Mã OTP đã được gửi tới ${email.trim()}.`)
      );

      switchMode('RESET_PASSWORD');
    } catch (err) {
      showRequestError(err, 'Gửi OTP thất bại', 'Chưa gửi được mã OTP. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  // 3. QUÊN MẬT KHẨU: Nhập OTP & Đặt lại Mật khẩu Mới
  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (loading || (otpDeadline != null && Date.now() >= otpDeadline)) return;
    setErrors({});
    const otpCode = new FormData(e.currentTarget).get('otpCode') ?? '';
    if (!/^[0-9]{6}$/.test(otpCode)) {
      setErrors({ otpCode: 'Mã OTP phải gồm đúng 6 chữ số.' });
      return;
    }

    if (newPassword && newPassword !== confirmPassword) {
      setErrors({ confirmPassword: 'Mật khẩu nhập lại không khớp.' });
      return;
    }

    setLoading(true);

    try {
      const response = await authApi.resetPassword({ email: email.trim(), otpCode, newPassword });

      showModal(
        'success',
        'Thành công',
        readAuthSuccess(response, 'Đã đặt lại mật khẩu. Vui lòng đăng nhập lại.')
      );

      switchMode('LOGIN');
      setEmail('');
      setPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      showRequestError(err, 'Lỗi đổi mật khẩu', 'Chưa thể đặt lại mật khẩu. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  if (portalError) return <NotFoundForbiddenPage title="404 – Sai cổng đăng nhập" message={portalError} />;

  return (
    <div className="workspace-login grid min-h-dvh place-items-center px-4 py-8 sm:px-8">
      <section aria-labelledby="workspace-login-title" className="workspace-login-card w-full max-w-[28rem] rounded-3xl border px-6 py-7 sm:p-9">
        <p className="mb-6 flex items-center gap-3 text-sm font-bold tracking-wide text-[var(--workspace-ink)]">
          <BrandMark className="size-11 shrink-0" />
          {STORE_NAME}
        </p>
        <div className="mb-6">
          <h1 id="workspace-login-title" className="text-3xl font-semibold leading-tight text-[var(--workspace-ink)]">
            {{ LOGIN: 'Đăng nhập', FORGOT_PASSWORD: 'Quên mật khẩu', RESET_PASSWORD: 'Đặt lại mật khẩu' }[mode]}
          </h1>
          <p className="mt-2 break-words text-sm leading-relaxed text-[var(--workspace-muted)]">
            {mode === 'LOGIN' && (portal === 'STAFF'
              ? 'Dành cho nhân viên phục vụ, pha chế và thu ngân.'
              : 'Dành cho quản lý, chủ quán và quản trị viên.')}
            {mode === 'FORGOT_PASSWORD' && 'Nhập email tài khoản để nhận mã xác thực.'}
            {mode === 'RESET_PASSWORD' && <>Nhập mã xác thực đã gửi đến <strong>{email.trim()}</strong>.</>}
          </p>
        </div>

        {mode === 'LOGIN' && (
          <form noValidate onSubmit={handleLogin} autoComplete="off" className="space-y-4">
            <LoginField name="email" label="Email" icon={Mail} type="email" autoComplete="off"
              value={email} onChange={(event) => setEmail(event.target.value)} placeholder="email@gmail.com"
              fieldProps={fieldProps} errors={errors} />
            <LoginField name="password" label="Mật khẩu" icon={Lock} type="password" autoComplete="new-password"
              value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Nhập mật khẩu"
              fieldProps={fieldProps} errors={errors}
              action={<button type="button" disabled={loading} onClick={() => switchMode('FORGOT_PASSWORD')}
                className="workspace-login-link">Quên mật khẩu?</button>} />
            <LoginSubmit loading={loading}>Đăng nhập</LoginSubmit>
          </form>
        )}

        {mode === 'FORGOT_PASSWORD' && (
          <form noValidate onSubmit={handleSendOTP} autoComplete="off" className="space-y-4">
            <LoginField name="email" label="Email tài khoản" icon={Mail} type="email" autoComplete="off"
              value={email} onChange={(event) => setEmail(event.target.value)} placeholder="email@gmail.com"
              fieldProps={fieldProps} errors={errors} />
            <LoginSubmit loading={loading}>Gửi mã xác thực</LoginSubmit>
            <LoginBack disabled={loading} onClick={() => switchMode('LOGIN')}>Quay lại đăng nhập</LoginBack>
          </form>
        )}

        {mode === 'RESET_PASSWORD' && (
          <form noValidate onSubmit={handleResetPassword} autoComplete="off" className="space-y-4">
            <OtpInput label="Mã xác thực (6 chữ số)" fieldProps={fieldProps} errors={errors}
              secondsLeft={otpSeconds} disabled={loading || otpSeconds === 0} />
            <LoginField name="newPassword" label="Mật khẩu mới" icon={Lock} type="password" autoComplete="new-password"
              value={newPassword} onChange={(event) => setNewPassword(event.target.value)} placeholder="Nhập mật khẩu mới"
              fieldProps={fieldProps} errors={errors} />
            <LoginField name="confirmPassword" label="Nhập lại mật khẩu mới" icon={ShieldCheck} type="password"
              autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}
              placeholder="Nhập lại mật khẩu mới" fieldProps={fieldProps} errors={errors} />
            <LoginSubmit loading={loading} disabled={otpSeconds === 0}>Đặt lại mật khẩu</LoginSubmit>
            {otpSeconds === 0 && <button type="button" className="workspace-login-link" disabled={loading}
              onClick={() => switchMode('FORGOT_PASSWORD')}>Yêu cầu mã OTP mới</button>}
            <LoginBack disabled={loading} onClick={() => switchMode('FORGOT_PASSWORD')}>Đổi email nhận mã</LoginBack>
          </form>
        )}
      </section>

      {mode === 'LOGIN' && <a
        href={portal === 'STAFF' ? MOBILE_APP_DOWNLOADS.staff : MOBILE_APP_DOWNLOADS.management}
        className="mt-4 text-center text-sm font-semibold text-[var(--workspace-ink)] underline underline-offset-4 transition-opacity hover:opacity-75"
        aria-label={`Tải ứng dụng ${portal === 'STAFF' ? 'MoonStaff' : 'MoonManager'} cho Android`}
      >
        Tải app để nhận nhiều tiện lợi
      </a>}

      {/* POP-UP CỬA SỔ THÔNG BÁO (MODAL) */}
      {modal.isOpen && <ActionNotice {...modal} noticeKey={modal} floating onClose={closeModal} />}
    </div>
  );
};

export default LoginPage;
