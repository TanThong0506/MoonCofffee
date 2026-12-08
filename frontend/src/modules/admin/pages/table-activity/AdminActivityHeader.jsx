import ActionNotice from '../../../../components/ActionNotice';
import { ChevronLeft, Coffee, RefreshCw } from 'lucide-react';
import TablePlan from '../../../../components/TablePlan';
import AdminActivityBell from './AdminActivityBell';
import { activityButton, TABLE_STATUS_LABEL } from './adminActivityUtils';

export default function AdminActivityHeader({ state, access }) {
  const { tableSession, selectedTableId, selectedAreaName, allTablesFlat, refreshActivity, loading,
    closeTablePage, setSelectedAreaName, wsConnected, toast, setShowCreateBookingModal } = state;
  const table = selectedTableId && (tableSession?.id === selectedTableId
    ? tableSession : allTablesFlat.find((item) => item.id === selectedTableId));
  const areaName = table?.areaName || selectedAreaName;
  const title = selectedTableId ? (table?.tableName || `Bàn #${selectedTableId}`)
    : selectedAreaName || 'Hoạt động bàn';
  const back = selectedTableId ? { label: 'Về danh sách bàn', onClick: closeTablePage }
    : selectedAreaName ? { label: 'Về danh sách khu vực', onClick: () => setSelectedAreaName(null) } : null;
  const tableStatus = TABLE_STATUS_LABEL[table?.status];

  return (
    <>
      <style>{`
        @keyframes table-activity-bell {
          0%, 100% { transform: rotate(0); }
          25% { transform: rotate(14deg); }
          75% { transform: rotate(-14deg); }
        }
      `}</style>
      {toast.show && <ActionNotice {...toast} noticeKey={toast} floating />}
      <header className={`flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-2.5 py-2 sm:px-3 ${selectedTableId
        ? 'border-b border-slate-800' : 'rounded-2xl border border-slate-800 bg-slate-900'}`}>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {back ? <button type="button" className={activityButton} aria-label={back.label} onClick={back.onClick}>
            <ChevronLeft size={20} aria-hidden="true" />
          </button> : <Coffee size={23} aria-hidden="true" className="shrink-0 text-amber-300" />}
          {selectedTableId && <TablePlan className="table-plan--compact shrink-0" />}
          <div className="min-w-0">
            {selectedTableId && areaName && <p className="break-words text-xs text-slate-400">{areaName}</p>}
            <h1 className="break-words text-base font-bold leading-tight text-slate-100 sm:text-lg">{title}</h1>
          </div>
          {tableStatus && <span className={`rounded-full border px-2 py-1 text-xs font-semibold ${tableStatus.badge}`}>{tableStatus.text}</span>}
        </div>
        <div className="ml-auto flex shrink-0 items-center gap-1.5">
          <span title={wsConnected ? 'Đang nhận cập nhật trực tiếp' : 'Đang kết nối lại'}
            aria-label={wsConnected ? 'Đang nhận cập nhật trực tiếp' : 'Đang kết nối lại'}
            className={`size-2.5 shrink-0 rounded-full ${wsConnected ? 'bg-emerald-500' : 'bg-amber-500'}`} />
          {!selectedTableId && !selectedAreaName && access.canCreateBooking && <button type="button" className={activityButton}
            onClick={() => setShowCreateBookingModal(true)}>Tạo đặt bàn</button>}
          <AdminActivityBell state={state} areaName={areaName} />
          <button type="button" className={`${activityButton} size-10 px-0`} aria-label="Làm mới hoạt động" onClick={refreshActivity}>
            <RefreshCw size={16} aria-hidden="true" className={loading ? 'motion-safe:animate-spin' : ''} />
          </button>
        </div>
      </header>
    </>
  );
}
