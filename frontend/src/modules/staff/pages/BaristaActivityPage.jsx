import { useOutletContext } from 'react-router-dom';
import { readSessionRole } from '../../auth/authSession';
import { useBaristaActivity } from './barista/useBaristaActivity';
import BaristaActivityView from './barista/BaristaActivityView';

export default function BaristaActivityPage() {
  const { featurePermissions = [] } = useOutletContext() ?? {};
  const can = (code) => readSessionRole() === 'ADMIN' || featurePermissions.includes(code);
  const state = useBaristaActivity();
  return <BaristaActivityView state={state} canPrepare={can('BARISTA_PREPARE')}
    canViewMenu={can('BARISTA_MENU_VIEW')} canToggleMenu={can('BARISTA_MENU_TOGGLE')} />;
}
