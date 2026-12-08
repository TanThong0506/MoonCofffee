import { useOutletContext } from 'react-router-dom';
import FeedbackManagementPage from '../../admin/pages/FeedbackManagementPage';

export default function ManagerFeedbackPage() {
  const { rawRole, permissions = [] } = useOutletContext() || {};
  const canManage = rawRole === 'ADMIN' || permissions.includes('FEEDBACK_MANAGE');
  const canDelete = canManage || permissions.includes('FEEDBACK_DELETE');

  return <FeedbackManagementPage canDelete={canDelete} canManage={canManage} />;
}
