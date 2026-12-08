import { useState } from 'react';
import { getApiErrorMessage } from '../../api/apiErrors';

export function readAuthError(error, fallback) {
  const data = error?.response?.data;
  const fields = Object.fromEntries(Object.entries(data?.fieldErrors ?? {}).filter(
    ([, message]) => typeof message === 'string' && message.trim(),
  ));
  return {
    fields,
    message: getApiErrorMessage(error, error?.isAxiosError && !error.response
      ? 'Không thể kết nối máy chủ. Vui lòng thử lại.'
      : fallback),
  };
}

export function readAuthSuccess(response, fallback) {
  if (typeof response === 'string') return response;
  return response?.message || (typeof response?.data === 'string' ? response.data : fallback);
}

export function useAuthFieldErrors() {
  const [errors, setErrors] = useState({});
  const fieldProps = (name) => ({
    id: `auth-${name}`,
    name,
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `auth-${name}-error` : undefined,
    onInput: () => {
      if (errors[name]) setErrors((previous) => ({ ...previous, [name]: '' }));
    },
  });
  return { errors, setErrors, fieldProps };
}

export function AuthFieldError({ name, errors, dark = false }) {
  return errors[name] ? (
    <p id={`auth-${name}-error`} role="alert" className={`mt-1 break-words text-sm ${dark ? 'text-rose-300' : 'text-rose-700'}`}>
      {errors[name]}
    </p>
  ) : null;
}
