import { useOutletContext, useParams } from 'react-router-dom';
import { getCurrentStaffId } from './table-activity/adminActivityUtils';
import { useAdminTableActivity } from './table-activity/useAdminTableActivity';
import AdminActivityView from './table-activity/AdminActivityView';

function ActivityContent({ staffId, view, tableId, basePath, access }) {
  const state = useAdminTableActivity(staffId, { view, tableId, basePath });
  return <AdminActivityView state={state} access={access} />;
}

export default function TableActivityPage({ managementPortal = false }) {
  const { view, tableId } = useParams();
  const context = useOutletContext();
  const basePath = managementPortal ? '/manager/table-activity' : '/admin/table-activity';
  const staffId = context?.user?.id ?? context?.user?.userId ?? getCurrentStaffId();
  const isAdmin = !managementPortal || context?.isAdmin;
  const canReviewBooking = isAdmin || context?.permissions?.includes('BOOKING_APPROVE');
  const access = {
    managementPortal,
    roleLabel: isAdmin ? 'Toàn quyền Admin' : context?.isOwner ? 'Chủ quán' : 'Quản lý',
    canReviewBooking,
    canCreateBooking: isAdmin || context?.permissions?.includes('BOOKING_CREATE'),
    canEmailInvoice: managementPortal && context?.isManager === true,
  };

  if (!staffId) {
    return <div role="alert" className="p-6 text-amber-300 bg-slate-900 rounded-2xl">Không tìm thấy thông tin tài khoản. Vui lòng đăng nhập lại trước khi thao tác.</div>;
  }
  if (view === 'tables' && (!Number.isSafeInteger(Number(tableId)) || Number(tableId) < 1)) {
    return <p role="alert" className="p-6 text-amber-300">Bàn không hợp lệ.</p>;
  }

  return <ActivityContent staffId={staffId} view={view} tableId={view === 'tables' ? Number(tableId) : null} basePath={basePath} access={access} />;
}
