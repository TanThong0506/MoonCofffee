import { useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import CustomerAuthDialog from '../CustomerAuthDialog';
import NotFoundForbiddenPage from '../../../pages/NotFoundForbiddenPage';

const noOrigin = () => null;

export default function CustomerLoginPage() {
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [portalError, setPortalError] = useState('');
  const initialMode = params.get('mode') === 'register' ? 'register' : 'login';

  if (portalError) return <NotFoundForbiddenPage title="404 – Sai cổng đăng nhập" message={portalError} />;

  const finishLogin = () => {
    const returnTo = state?.returnTo;
    const destination = typeof returnTo === 'string' && /^\/(profile|orders)(?:[?#]|$)/.test(returnTo) ? returnTo : '/';
    navigate(destination, { replace: true, state: { customerSignedIn: true } });
  };

  return (
    <main className="min-h-dvh bg-[#f8eee1]">
      <CustomerAuthDialog initialMode={initialMode} getAccountTarget={noOrigin} standalone
        onAuthenticated={finishLogin} onPortalMismatch={setPortalError} />
    </main>
  );
}
