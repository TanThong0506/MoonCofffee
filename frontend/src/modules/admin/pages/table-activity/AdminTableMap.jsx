import { useState } from 'react';
import { QrCode } from 'lucide-react';
import TablePlan from '../../../../components/TablePlan';
import TableQrDialog from '../../../../components/TableQrDialog';
import LoadingState from '../../../../components/LoadingState';
import AdminAreaOverview from './AdminAreaOverview';
import { formatVND, formatTime, TABLE_STATUS_LABEL } from './adminActivityUtils';

export default function AdminTableMap({ state }) {
  const [qrTable, setQrTable] = useState(null);
  const {
    activeTab, tableMap, selectedAreaName, setSelectedAreaName, loadErrors, loading,
    getBookingsForTable, areaMergedTables, openTablePaymentConfirm, handleCardClick, pendingCalls,
  } = state;

  if (activeTab !== 'MAP') return null;
  if (!selectedAreaName) {
    return <AdminAreaOverview tableMap={tableMap} onSelect={setSelectedAreaName} loading={loading} error={loadErrors.map} />;
  }

  return (
    <section aria-label={`Bàn trong khu vực ${selectedAreaName}`} className="space-y-2">
      {qrTable && <TableQrDialog table={qrTable} onClose={() => setQrTable(null)} />}
      {loadErrors.map && <p role="alert" className="px-1 text-sm text-amber-300">{loadErrors.map}</p>}
      {loading && !areaMergedTables.length ? (
        <LoadingState tone="dark" variant="cards" message="Đang tải sơ đồ bàn…" className="p-3" />
      ) : !areaMergedTables.length ? (
        !loadErrors.map && <p className="activity-map-empty">Khu vực này chưa có bàn.</p>
      ) : (
        <ul className="activity-table-grid">
          {areaMergedTables.map((table) => {
            const status = TABLE_STATUS_LABEL[table.status] || TABLE_STATUS_LABEL.EMPTY;
            const bookings = getBookingsForTable(table.id).filter((booking) => booking.status !== 'COMPLETED');
            const readyItems = table.items.filter((item) => item.status === 'COMPLETED').length;
            const canCollect = table.status === 'PAYMENT_REQUESTED' && Number(table.unpaidAmount) > 0;
            const hasCall = Boolean(pendingCalls[table.id]);
            const details = [
              hasCall && 'Gọi phục vụ',
              readyItems > 0 && `${readyItems} món chờ bưng`,
              bookings.length > 0 && `Đặt trước ${formatTime(bookings[0].bookingTime)}${bookings.length > 1 ? ` (+${bookings.length - 1})` : ''}`,
            ].filter(Boolean);
            return (
              <li key={table.id} className="activity-table-card">
                <button type="button" className="activity-table-card-link activity-table-card-link--qr" onClick={() => handleCardClick(table)}>
                  <span className="flex min-w-0 items-center gap-2">
                    <TablePlan className="table-plan--compact shrink-0" />
                    <span className="min-w-0">
                      <strong className="block break-words text-sm font-semibold leading-tight">{table.tableName}</strong>
                      <span className="activity-table-status" data-status={table.status}>
                        {status.shortText}
                      </span>
                    </span>
                  </span>
                  {details.length > 0 && <span className="activity-table-details">{details.join(' · ')}</span>}
                </button>
                <button type="button" className="activity-table-qr" aria-label={`Xem mã QR gọi món bàn ${table.tableName}`}
                  title="Mã QR gọi món" onClick={() => setQrTable({ id: table.id, tableName: table.tableName })}>
                  <QrCode size={17} aria-hidden="true" />
                </button>
                {canCollect && <button type="button" onClick={() => openTablePaymentConfirm(table, 'CASH')}
                  className="activity-table-collect">
                  <span>Thu tiền</span>
                  <strong>{formatVND(table.unpaidAmount)}</strong>
                </button>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
