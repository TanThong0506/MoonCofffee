import { useRef, useState } from 'react';
import { AuthFieldError } from './AuthFieldError';
import './otpInput.css';

const codeLength = 6;

export default function OtpInput({ label = 'Mã OTP', errors, fieldProps, secondsLeft = null, disabled = false }) {
  const fields = useRef([]);
  const [digits, setDigits] = useState(() => Array(codeLength).fill(''));
  const { id, name, onInput, ...validation } = fieldProps('otpCode');

  const write = (index, text) => {
    const numbers = text.replace(/[^0-9]/g, '').slice(0, codeLength);
    if (text && !numbers) return;
    const start = numbers.length === codeLength ? 0 : index;
    setDigits((previous) => {
      const next = [...previous];
      if (!numbers) next[index] = '';
      else Array.from(numbers.slice(0, codeLength - start)).forEach((digit, offset) => { next[start + offset] = digit; });
      return next;
    });
    onInput();
    if (numbers) fields.current[Math.min(start + numbers.length, codeLength - 1)]?.focus();
  };

  return <fieldset className="auth-otp" disabled={disabled} {...validation}>
    <legend>{label}</legend>
    <input type="hidden" name={name} value={digits.join('')} />
    <div className="auth-otp-digits">
      {digits.map((digit, index) => <input key={index}
        id={index === 0 ? id : `${id}-${index + 1}`}
        ref={(element) => { fields.current[index] = element; }}
        aria-label={`Chữ số ${index + 1} trên ${codeLength}`}
        {...validation}
        type="text" inputMode="numeric" value={digit} spellCheck={false}
        autoComplete={index === 0 ? 'one-time-code' : 'off'}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          const { data, inputType } = event.nativeEvent;
          write(index, inputType === 'insertText' && data?.length === 1 ? data : event.target.value);
        }}
        onPaste={(event) => {
          event.preventDefault();
          const text = event.clipboardData.getData('text');
          if (text) write(index, text);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Backspace' && !digit && index > 0) {
            event.preventDefault();
            write(index - 1, '');
            fields.current[index - 1]?.focus();
          }
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            const next = fields.current[index + (event.key === 'ArrowLeft' ? -1 : 1)];
            if (next) { event.preventDefault(); next.focus(); }
          }
        }} />)}
    </div>
    {secondsLeft != null && <p className="auth-otp-time">
      {secondsLeft === 0 ? 'Mã OTP đã hết hạn. Vui lòng yêu cầu mã mới.' :
        <>Mã có hiệu lực trong <strong>{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}</strong></>}
    </p>}
    <AuthFieldError name={name} errors={errors} />
  </fieldset>;
}
