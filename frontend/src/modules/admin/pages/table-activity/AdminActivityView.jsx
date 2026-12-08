import ActionNotice from '../../../../components/ActionNotice';
import AdminActivityHeader from './AdminActivityHeader';
import AdminActivityKpis from './AdminActivityKpis';
import AdminTableMap from './AdminTableMap';
import AdminTakeawayView from './AdminTakeawayView';
import AdminBookingView from './AdminBookingView';
import AdminTableDrawer from './AdminTableDrawer';
import AdminPaymentModal from './AdminPaymentModal';
import AdminBookingCreateModal from './AdminBookingCreateModal';
import AdminInvoiceModal from './AdminInvoiceModal';
import AdminPayPalView from './AdminPayPalView';
import AdminEditItemDialog from './AdminEditItemDialog';
import './adminActivity.css';

export default function AdminActivityView({ state, access }) {
  const viewKey = state.selectedTableId ? `table-${state.selectedTableId}` : state.selectedAreaName ?? state.activeTab;
  const showOverview = !state.selectedTableId && !state.selectedAreaName;
  const loadErrors = [...new Set(Object.values(state.loadErrors).filter(Boolean))];
  return (
    <div className="min-w-0 text-slate-100">
      <div className={`activity-frame ${state.selectedTableId ? 'activity-frame--table rounded-2xl border border-slate-800 bg-slate-900' : ''}`}>
        <div className="activity-toolbar">
          <AdminActivityHeader state={state} access={access} />
          {showOverview && <AdminActivityKpis state={state} />}
          {showOverview && loadErrors.length > 0 && (
            <ActionNotice type="error" title="Chưa tải được hoạt động bàn" transient={false}>
              {loadErrors.map((error) => <p key={error}>{error}</p>)}
              <button type="button" className="mt-1 underline" onClick={state.refreshActivity}>Tải lại dữ liệu</button>
            </ActionNotice>
          )}
        </div>
        <div key={viewKey} className={`activity-view-enter ${state.selectedTableId ? 'activity-session' : 'activity-scroll'}`}
          tabIndex={state.selectedTableId ? undefined : 0} role="region" aria-label="Nội dung hoạt động bàn">
          {state.selectedTableId ? <AdminTableDrawer state={state} managementPortal={access.managementPortal} /> : <>
            <AdminTableMap state={state} />
            <AdminTakeawayView state={state} managementPortal={access.managementPortal} />
            <AdminBookingView state={state} access={access} />
          </>}
        </div>
      </div>
      <AdminPaymentModal state={state} />
      {access.canCreateBooking && <AdminBookingCreateModal state={state} />}
      <AdminInvoiceModal state={state} canEmailInvoice={access.canEmailInvoice} />
      {state.editingItem && <AdminEditItemDialog item={state.editingItem} onClose={() => state.setEditingItem(null)} onSave={state.savePendingItem} />}
      <AdminPayPalView state={state} />
    </div>
  );
}
