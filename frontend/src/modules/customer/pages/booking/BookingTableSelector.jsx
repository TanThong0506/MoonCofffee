import LoadingState from '../../../../components/LoadingState';
import { BookingRoomPhoto } from './BookingAreaSelector';

import TablePlan from '../../../../components/TablePlan';
export { default as BookingTablePlan } from '../../../../components/TablePlan';

export default function BookingTableSelector({ model, area, onSelectTable }) {
  const { loadingTables, tablesInArea, signedIn, openAuth, selectedTables, groupGuests,
    setGroupGuests, totalSeats, validGuestCount, confirmTables } = model;
  const selectedIds = new Set(selectedTables.map((table) => table.id));
  return (
    <section aria-labelledby="booking-step-title">
      <div className="coffee-booking-room-stage">
        <BookingRoomPhoto area={area} />
        <div className="coffee-booking-room-description">
          <h2 id="booking-step-title" tabIndex={-1} className="coffee-customer-heading">{area.name || area.areaName}</h2>
          <p>{area.description?.trim() || 'Khu vực này chưa có mô tả.'}</p>
        </div>
      </div>
      <h3 className="mt-5 mb-3 font-serif text-xl">Chọn một hoặc nhiều bàn</h3>
      {!signedIn ? (
        <div className="coffee-customer-surface flex flex-wrap items-center justify-between gap-3 p-4">
          <p className="text-sm">Đăng nhập để kiểm tra bàn trống trong khung giờ đã chọn.</p>
          <button type="button" className="coffee-customer-pill coffee-customer-primary" onClick={() => openAuth()}>Đăng nhập</button>
        </div>
      ) : loadingTables ? (
        <LoadingState variant="cards" message="Đang kiểm tra bàn trống…" />
      ) : tablesInArea.length ? (
        <>
        <div className="coffee-booking-map">
          {tablesInArea.map((table) => (
            <button className={`coffee-booking-table ${selectedIds.has(table.id) ? 'ring-2 ring-[#90603c]' : ''}`}
              key={table.id} type="button" aria-pressed={selectedIds.has(table.id)}
              disabled={!table.canBook && !selectedIds.has(table.id)}
              data-booking-table={table.id} onClick={() => onSelectTable(table)} title={table.unavailableReason || undefined}>
              <TablePlan />
              <strong>{table.tableName || 'Bàn ' + table.id}</strong>
              <small>{table.capacity || 4} chỗ · {table.canBook ? selectedIds.has(table.id) ? 'Đã chọn' : 'Còn trống' : 'Chưa khả dụng'}</small>
            </button>
          ))}
        </div>
        <div className="coffee-customer-surface mt-4 flex flex-wrap items-end justify-between gap-3 p-4">
          <div>
            <label className="block text-sm font-semibold" htmlFor="booking-guest-count">Số khách</label>
            <input id="booking-guest-count" type="number" min="1" step="1" max={Math.max(1, totalSeats)}
              value={groupGuests} onChange={(event) => setGroupGuests(event.target.value)}
              placeholder={String(totalSeats || '')}
              className="mt-1 w-24 rounded-xl border border-[#e5d5be] bg-white/60 px-3 py-2" />
          </div>
          <p className="text-sm" aria-live="polite">{selectedTables.length} bàn · {totalSeats} chỗ
            {selectedTables.length > 0 && !validGuestCount && ' · Chọn thêm bàn hoặc điều chỉnh số khách'}
          </p>
          <button type="button" onClick={confirmTables} disabled={!validGuestCount
            || selectedTables.some((table) => !tablesInArea.find((entry) => entry.id === table.id)?.canBook)}
            className="coffee-customer-pill coffee-customer-primary disabled:opacity-50">Tiếp tục</button>
        </div>
        </>
      ) : <p className="text-sm text-[#6d574a]">Khu vực này chưa có bàn.</p>}
    </section>
  );
}
