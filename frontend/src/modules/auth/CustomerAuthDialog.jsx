import { STORE_NAME } from '../../config/storeBrand';
import BrandMark from '../../components/BrandMark';
import CustomerNotice from '../customer/components/CustomerNotice';
import { useLayoutEffect, useRef, useState, useId } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft, Eye, EyeOff, UserRound } from 'lucide-react';
import { authApi } from '../../api/authApi';
import MediaImage from '../../components/MediaImage';
import { AuthFieldError, readAuthError, readAuthSuccess, useAuthFieldErrors } from './AuthFieldError';
import OtpInput from './OtpInput';
import { readOtpDeadline, useOtpSeconds } from './otpCountdown';
import { flyAuthCard, turnAuthCard } from './customerAuthMotion';
import { readLoginSession, saveLoginSession } from './authSession';
import { loginPortalError, portalForRole, portalMismatchMessage } from './portalAccess';
import './customerAuthDialog.css';

const steps = {
  login: { title: 'Đăng nhập', action: 'Đăng nhập', fallback: 'Chưa thể đăng nhập. Vui lòng thử lại.' },
  register: { title: 'Đăng ký', action: 'Tạo tài khoản', fallback: 'Chưa thể đăng ký tài khoản. Vui lòng thử lại.' },
  forgot: { title: 'Quên mật khẩu', action: 'Gửi mã OTP', fallback: 'Chưa gửi được mã OTP. Vui lòng thử lại.' },
  otp: { title: 'Xác minh mã OTP', action: 'Xác minh mã OTP', fallback: 'Chưa thể xác minh mã OTP. Vui lòng thử lại.' },
  reset: { title: 'Đặt lại mật khẩu', action: 'Xác nhận đổi mật khẩu', fallback: 'Chưa thể đặt lại mật khẩu. Vui lòng thử lại.' },
};

function AuthInput({ label, type = 'text', field, errors, fieldProps, placeholder, ...props }) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  const [editing, setEditing] = useState(false);
  const input = fieldProps(field);
  const secret = type === 'password';

  const beginEditing = ({ currentTarget }) => {
    if (!currentTarget.readOnly) return;
    // Keep untouched inputs out of browser autofill. Unlock before the pointer focuses the field.
    currentTarget.value = '';
    currentTarget.readOnly = false;
    setEditing(true);
  };

  return (
    <div className="customer-auth-field">
      <label htmlFor={input.id}>{label}</label>
      <div className="customer-auth-input">
        <input {...input} {...props} required autoComplete="off" readOnly={!editing}
          type={secret && visible ? 'text' : type} placeholder={focused ? '' : placeholder}
          onPointerDown={beginEditing}
          onFocus={(event) => { beginEditing(event); setFocused(true); }}
          onBlur={() => setFocused(false)} />
        {secret && (
          <button type="button" aria-label={visible ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`}
            onClick={() => setVisible(!visible)}>
            {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
          </button>
        )}
      </div>
      <AuthFieldError name={field} errors={errors} />
    </div>
  );
}

const waitForMotion = (animation) => animation?.finished.catch(() => {});

export default function CustomerAuthDialog({
  initialMode, origin, getAccountTarget, onDismiss, onAuthenticated, onPortalMismatch, standalone = false,
}) {
  const dialog = useRef(null);
  const flight = useRef(null);
  const panel = useRef(null);
  const heading = useRef(null);
  const active = useRef(false);
  const flipping = useRef(false);
  const signedIn = useRef(false);
  const titleId = useId();
  const { errors, setErrors, fieldProps } = useAuthFieldErrors();
  const [mode, setMode] = useState(initialMode);
  const [recovery, setRecovery] = useState(null);
  const otpSeconds = useOtpSeconds(mode === 'otp' ? recovery?.otpDeadline : null);
  const [feedback, setFeedback] = useState(null);
  const [busy, setBusy] = useState(false);
  const [turning, setTurning] = useState(false);
  const [closing, setClosing] = useState(false);
  const [account, setAccount] = useState(null);
  const step = steps[mode];
  const accountMode = mode === 'login' || mode === 'register';
  const showEmail = accountMode || mode === 'forgot';

  useLayoutEffect(() => {
    const element = dialog.current;
    active.current = true;
    element.showModal();
    const entrance = flyAuthCard(flight.current, origin ?? getAccountTarget());
    return () => {
      active.current = false;
      entrance?.cancel();
      element.close();
    };
  }, [getAccountTarget, origin]);

  useLayoutEffect(() => {
    heading.current.focus({ preventScroll: true });
    panel.current.scrollTop = 0;
  }, [mode, account]);

  const close = async () => {
    if (!active.current || signedIn.current) return;
    active.current = false;
    setClosing(true);
    const element = dialog.current;
    await waitForMotion(flyAuthCard(flight.current, getAccountTarget() ?? origin, { returning: true }));
    if (!element.open) return;
    element.close();
    onDismiss();
  };

  const flip = async (update, direction) => {
    const card = panel.current;
    card.getAnimations?.().forEach((animation) => animation.cancel());
    const outgoing = turnAuthCard(card, direction, false);
    await waitForMotion(outgoing);
    if (active.current) flushSync(update);
    outgoing?.cancel();
    if (active.current) await waitForMotion(turnAuthCard(card, direction, true));
  };

  const switchMode = async (next, notice = null) => {
    if (!active.current || flipping.current || next === mode) return;
    flipping.current = true;
    setTurning(true);
    try {
      await flip(() => {
        setErrors({});
        setMode(next);
        setFeedback(notice);
        if (next === 'login' || next === 'register' || next === 'forgot') setRecovery(null);
      }, next === 'login' ? -1 : 1);
    } finally {
      flipping.current = false;
      if (active.current) setTurning(false);
    }
  };

  const finishLogin = async (profile) => {
    signedIn.current = true;
    try {
      await flip(() => setAccount(profile), 1);
      if (active.current) await new Promise((resolve) => setTimeout(resolve, 650));
      if (active.current) {
        setClosing(true);
        await waitForMotion(flyAuthCard(flight.current, getAccountTarget() ?? origin, { returning: true }));
      }
    } finally {
      window.dispatchEvent(new Event('authChange'));
      if (active.current) {
        dialog.current.close();
        onAuthenticated();
      }
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!active.current || busy || flipping.current || signedIn.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    for (const input of form.querySelectorAll('input[readonly][name]')) data.set(input.name, '');
    const address = (data.get('email') ?? '').trim();
    const password = data.get('password') ?? '';
    const newPassword = data.get('newPassword') ?? '';
    const otpCode = data.get('otpCode') ?? '';
    setFeedback(null);
    setErrors({});
    if (mode === 'otp' && recovery?.otpDeadline != null && Date.now() >= recovery.otpDeadline) return;
    if (mode === 'otp' && !/^[0-9]{6}$/.test(otpCode)) {
      setErrors({ otpCode: 'Mã OTP phải gồm đúng 6 chữ số.' });
      return;
    }
    if (mode === 'register' || mode === 'reset') {
      const resetting = mode === 'reset';
      const chosenPassword = resetting ? newPassword : password;
      const confirmation = data.get('confirmPassword');
      const passwordErrors = {};
      if (!chosenPassword) {
        passwordErrors[resetting ? 'newPassword' : 'password'] =
          resetting ? 'Vui lòng nhập mật khẩu mới.' : 'Vui lòng nhập mật khẩu.';
      }
      if (!confirmation) {
        passwordErrors.confirmPassword =
          resetting ? 'Vui lòng nhập lại mật khẩu mới.' : 'Vui lòng nhập lại mật khẩu.';
      } else if (chosenPassword && chosenPassword !== confirmation) {
        passwordErrors.confirmPassword = 'Mật khẩu nhập lại không khớp.';
      }
      if (Object.keys(passwordErrors).length) {
        setErrors(passwordErrors);
        return;
      }
    }
    setBusy(true);

    try {
      if (mode === 'login') {
        const result = await authApi.login({ email: address, password });
        if (!active.current) return;
        const session = readLoginSession(result);
        if (!session) {
          setFeedback({ error: true, message: 'Đăng nhập thất bại. Máy chủ chưa trả về mã xác thực.' });
          return;
        }
        if (portalForRole(session.role) !== 'CUSTOMER') {
          onPortalMismatch(portalMismatchMessage('CUSTOMER'));
          return;
        }
        saveLoginSession(session);
        const { profile } = session;
        await finishLogin({
          name: profile.fullName || profile.name || 'Tài khoản của bạn',
          avatar: profile.avatarUrl || profile.avatar,
        });
      } else if (mode === 'register') {
        const result = await authApi.register({
          fullName: data.get('fullName').trim(), email: address, phone: data.get('phone').trim(), password,
        });
        if (active.current) await switchMode('login', { message: readAuthSuccess(result, 'Đăng ký thành công. Mời bạn đăng nhập.') });
      } else if (mode === 'forgot') {
        const result = await authApi.forgotPassword(address);
        if (active.current) {
          setRecovery({ email: address, otpDeadline: readOtpDeadline(result) });
          await switchMode('otp', { message: readAuthSuccess(result, 'Mã OTP đã được gửi đến email của bạn.') });
        }
      } else if (mode === 'otp') {
        const result = await authApi.verifyResetOtp({ email: recovery.email, otpCode });
        if (active.current) {
          if (!result?.resetToken) {
            setFeedback({ error: true, message: step.fallback });
            return;
          }
          setRecovery({ ...recovery, resetToken: result.resetToken });
          await switchMode('reset');
        }
      } else {
        const result = await authApi.completePasswordReset({ email: recovery.email, resetToken: recovery.resetToken, newPassword });
        if (active.current) await switchMode('login', { message: readAuthSuccess(result, 'Đã đặt lại mật khẩu. Mời bạn đăng nhập.') });
      }
    } catch (error) {
      if (!active.current) return;
      const portalError = mode === 'login' ? loginPortalError(error, 'CUSTOMER') : null;
      if (portalError) {
        onPortalMismatch(portalError);
        return;
      }
      const { fields, message } = readAuthError(error, step.fallback);
      setErrors(fields);
      const recoveryError = !showEmail && (fields.resetToken || fields.email);
      if (recoveryError || !Object.keys(fields).length) setFeedback({ error: true, message: recoveryError || message });
    } finally {
      if (active.current) setBusy(false);
    }
  };

  const inputProps = { errors, fieldProps };
  const locked = busy || turning || closing || Boolean(account);
  const otpExpired = mode === 'otp' && otpSeconds === 0;
  return (
    <dialog className="customer-auth-dialog coffee-customer-theme" ref={dialog} aria-labelledby={titleId}
      data-closing={closing || undefined}
      onCancel={(event) => { event.preventDefault(); if (!standalone) close(); }}
      onClick={(event) => {
        if (!standalone && event.target === event.currentTarget) close();
      }}>
      <div className="customer-auth-flight" ref={flight}>
        <div className="customer-auth-panel" ref={panel}>
          {account ? (
            <section className="customer-auth-account">
              <div className="customer-auth-account-avatar">
                {account.avatar ? <MediaImage src={account.avatar} alt="" deliveryWidth={128} /> : <UserRound size={34} aria-hidden="true" />}
              </div>
              <h2 id={titleId} tabIndex={-1} ref={heading}>{account.name}</h2>
            </section>
          ) : <>
            <header className="customer-auth-header">
              <span className="customer-auth-brand"><BrandMark className="size-7" /> {STORE_NAME}</span>
              <h2 id={titleId} tabIndex={-1} ref={heading}>{standalone && mode === 'login' ? 'Đăng nhập khách hàng' : step.title}</h2>
            </header>

            <div className="customer-auth-body">
              {feedback && (
                <CustomerNotice type={feedback.error ? 'error' : 'success'} message={feedback.message} noticeKey={feedback}
                  transient onClose={() => setFeedback(null)} />
              )}
              <form key={mode} noValidate autoComplete="off" onSubmit={submit} className="customer-auth-form" aria-busy={locked}>
                {mode === 'register' && <AuthInput {...inputProps} field="fullName" label="Họ và tên" placeholder="Ví dụ: Nguyễn Văn An" />}
                {showEmail && <AuthInput {...inputProps} field="email" label="Email" type="email" placeholder="Ví dụ: email@gmail.com" />}
                {mode === 'register' && <AuthInput {...inputProps} field="phone" label="Số điện thoại" type="tel" placeholder="Ví dụ: 09xx xxx xxx" />}
                {accountMode && <AuthInput {...inputProps} field="password" label="Mật khẩu" type="password"
                  placeholder={mode === 'login' ? 'Nhập mật khẩu' : 'Tạo mật khẩu'} />}
                {mode === 'register' &&
                  <AuthInput {...inputProps} field="confirmPassword" label="Nhập lại mật khẩu" type="password" placeholder="Nhập lại mật khẩu" />}
                {mode === 'otp' && <OtpInput {...inputProps} secondsLeft={otpSeconds} disabled={locked || otpExpired} />}
                {mode === 'reset' && (
                  <>
                    <AuthInput {...inputProps} field="newPassword" label="Mật khẩu mới" type="password" placeholder="Nhập mật khẩu mới" />
                    <AuthInput {...inputProps} field="confirmPassword" label="Nhập lại mật khẩu mới" type="password" placeholder="Nhập lại mật khẩu mới" />
                  </>
                )}
                {mode === 'login' && <button type="button" className="customer-auth-link justify-self-end" disabled={locked}
                  onClick={() => switchMode('forgot')}>Quên mật khẩu?</button>}
                <button type="submit" className="coffee-customer-pill coffee-customer-primary customer-auth-submit" disabled={locked || otpExpired}>
                  {busy ? 'Đang xử lý…' : step.action}
                </button>
                {(mode === 'otp' || mode === 'reset') && <button type="button" className="customer-auth-link justify-self-center" disabled={locked}
                  onClick={() => switchMode('forgot')}>Yêu cầu mã OTP mới</button>}
                <p className="customer-auth-footer">
                  {mode === 'login' && 'Bạn chưa có tài khoản? '}
                  {mode === 'register' && 'Bạn đã có tài khoản? '}
                  <button type="button" className="customer-auth-link" disabled={locked}
                    aria-label={mode === 'login' || mode === 'register' ? undefined : 'Quay lại đăng nhập'}
                    onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
                    {mode === 'login' ? 'Đăng ký ngay' : mode === 'register' ? 'Đăng nhập ngay' : <ChevronLeft size={20} aria-hidden="true" />}
                  </button>
                </p>
              </form>
            </div>
          </>}
        </div>
      </div>
    </dialog>
  );
}
