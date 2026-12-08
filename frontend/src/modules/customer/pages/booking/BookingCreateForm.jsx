import { useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { ChevronLeft } from 'lucide-react';
import BookingCalendar from './BookingCalendar';
import BookingAreaSelector from './BookingAreaSelector';
import BookingTableSelector from './BookingTableSelector';
import BookingPreorderMenu from './BookingPreorderMenu';
import BookingCart from './BookingCart';
import { bookingArrivalNote, bookingRoomImageKey } from './bookingUtils';
import { getCatalogImage, transitionCatalogImage } from '../../components/catalogMotion';

const steps = ['time', 'area', 'table', 'summary', 'menu', 'confirmation'];

function BookingDetails({ table, area, date, time }) {
  return (
    <dl className="mt-6 grid grid-cols-2 gap-x-5 gap-y-4 sm:grid-cols-4">
      {[
        ['Bàn nhận', table],
        ['Khu vực', area],
        ['Ngày đến', date.split('-').reverse().join('/')],
        ['Giờ hẹn', time],
      ].map(([label, value]) => (
        <div key={label}>
          <dt className="text-sm text-[#795434]">{label}</dt>
          <dd className="mt-1 font-semibold text-[#38251a]">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function BookingCreateForm({ model }) {
  const { activeTab, handleSubmitBooking, pendingBookingId, bookingSlotConfirmed, confirmBookingSlot, changeBookingSlot,
    bookingDateFormatted, bookingTimeFormatted, isSelectedDateTimeInPast, selectedAreaId, selectedTable,
    setSelectedAreaId, setSelectedTable, wantPreorder, setWantPreorder, areas, loadingSubmit, loadingTables,
    bookingConfirmation, setBookingConfirmation, setActiveTab, cartItems, handleSelectTableClick, setIsBookingCartOpen,
    selectedTables, setSelectedTables, generalNote, setGeneralNote } = model;
  const area = areas.find((entry) => String(entry.id) === String(selectedAreaId));
  const step = bookingConfirmation ? 'confirmation' : !bookingSlotConfirmed ? 'time' :
    selectedTable ? (wantPreorder ? 'menu' : 'summary') : area ? 'table' : 'area';
  const stage = useRef(null);
  const previousStep = useRef(step);
  const areaScroll = useRef(0);
  const tableAnchor = useRef(null);
  const [restoredAreaId, setRestoredAreaId] = useState(null);

  useLayoutEffect(() => {
    const previous = previousStep.current;
    if (step === previous) return;
    previousStep.current = step;
    const section = stage.current;
    if (!section) return;
    section.dataset.bookingDirection = steps.indexOf(step) < steps.indexOf(previous) ? 'back' : 'forward';
    if (step === 'area' && previous === 'table' && restoredAreaId != null) {
      getCatalogImage(bookingRoomImageKey(restoredAreaId))?.closest('button')?.focus({ preventScroll: true });
      return;
    }
    if (step === 'table' && previous === 'summary' && tableAnchor.current) {
      const { id, scrollY } = tableAnchor.current;
      const button = section.querySelector(`[data-booking-table="${CSS.escape(String(id))}"]`);
      if (button) {
        window.scrollTo({ top: scrollY, behavior: 'instant' });
        button.focus({ preventScroll: true });
        return;
      }
    }
    section.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true });
    const top = section.getBoundingClientRect().top;
    const headerOffset = parseFloat(getComputedStyle(section).scrollMarginTop);
    if (top < headerOffset || top > window.innerHeight / 2) {
      section.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [step, restoredAreaId]);

  const moveBetweenAreaAndTables = (areaId, back = false) => {
    const key = bookingRoomImageKey(areaId);
    const section = stage.current;
    if (!back) areaScroll.current = window.scrollY;
    const sectionTop = window.scrollY + section.getBoundingClientRect().top - parseFloat(getComputedStyle(section).scrollMarginTop);
    transitionCatalogImage({
      source: getCatalogImage(key),
      targetKey: key,
      direction: back ? 'booking-area-back' : 'booking-area-open',
      scrollY: back ? areaScroll.current : Math.max(0, sectionTop),
      navigate: () => flushSync(() => {
        setRestoredAreaId(back ? areaId : null);
        setSelectedTables([]);
        setSelectedAreaId(back ? null : areaId);
      }),
    });
  };

  const chooseTable = (table) => {
    tableAnchor.current = { id: table.id, scrollY: window.scrollY };
    handleSelectTableClick(table);
  };

  if (activeTab !== 'create' || pendingBookingId) return null;

  if (bookingConfirmation) {
    return (
      <section ref={stage} className="coffee-booking-steps coffee-booking-step-content coffee-customer-surface mx-auto max-w-3xl p-5 sm:p-8" aria-labelledby="booking-step-title">
        <h2 id="booking-step-title" tabIndex={-1} className="coffee-customer-heading">
          {bookingConfirmation.approved ? 'Đã xác nhận đặt bàn' : 'Đã gửi yêu cầu đặt bàn'}
        </h2>
        {!bookingConfirmation.approved && <p className="mt-2 text-sm text-[#694833]">Vui lòng chờ quán duyệt trước khi đến nhận bàn.</p>}
        {bookingConfirmation.groupBookingId && <p className="mt-2 text-sm font-semibold">Mã nhóm #{bookingConfirmation.groupBookingId}</p>}
        <BookingDetails {...bookingConfirmation} />
        <p className="mt-6 max-w-prose leading-relaxed text-[#624635]">{bookingArrivalNote}</p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" className="coffee-customer-pill" onClick={() => setBookingConfirmation(null)}>Đặt bàn khác</button>
          <button type="button" className="coffee-customer-pill coffee-customer-primary" onClick={() => {
            setBookingConfirmation(null);
            setActiveTab('history');
          }}>Xem lịch đặt bàn</button>
        </div>
      </section>
    );
  }

  const tableName = selectedTables.map((table) => table.tableName || 'Bàn ' + table.id).join(', ');

  return (
    <form onSubmit={handleSubmitBooking} className="space-y-6">
      <div ref={stage} className="coffee-booking-steps">
        {step === 'time' ? (
          <div className="coffee-booking-step-content space-y-4">
            <BookingCalendar model={model} />
            <div className="flex justify-end">
              <button type="button" disabled={isSelectedDateTimeInPast} onClick={confirmBookingSlot}
                className="coffee-customer-pill coffee-customer-primary disabled:opacity-50">Tiếp tục chọn khu vực</button>
            </div>
          </div>
        ) : step === 'summary' ? (
          <section className="coffee-booking-step-content coffee-customer-surface mx-auto max-w-3xl p-5 sm:p-8" aria-labelledby="booking-step-title">
            <h2 id="booking-step-title" tabIndex={-1} className="coffee-customer-heading">Thông tin đặt bàn</h2>
            <BookingDetails table={tableName} area={area?.name || area?.areaName}
              date={bookingDateFormatted} time={bookingTimeFormatted} />
            {selectedTables.length > 1 && (
              <label className="mt-5 block text-sm font-semibold">Ghi chú cho nhóm
                <textarea value={generalNote} onChange={(event) => setGeneralNote(event.target.value)}
                  placeholder="Ví dụ, cần các bàn cạnh nhau để họp" maxLength={500}
                  className="mt-2 block w-full rounded-xl border border-[#e5d5be] bg-white/60 p-3 font-normal" />
              </label>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button type="button" className="coffee-customer-pill" aria-label="Quay lại chọn bàn" onClick={() => setSelectedTable(null)}>
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button type="button" className="coffee-customer-pill" onClick={() => setWantPreorder(true)}>
                {cartItems.length ? 'Xem món đã chọn' : 'Đặt món trước'}
              </button>
              {!cartItems.length && <button type="submit" className="coffee-customer-pill coffee-customer-primary sm:ml-auto"
                disabled={loadingSubmit || loadingTables || isSelectedDateTimeInPast}>
                {loadingSubmit ? 'Đang gửi yêu cầu…' : 'Xác nhận đặt bàn'}
              </button>}
            </div>
          </section>
        ) : (
          <div className="space-y-5" key={step}>
            <div className="coffee-customer-surface flex items-center justify-between gap-3 px-4 py-3">
              <button type="button" className="coffee-customer-pill shrink-0"
                aria-label={step === 'menu' ? 'Quay lại thông tin đặt bàn' : step === 'table' ? 'Quay lại khu vực' : 'Quay lại chọn khung giờ'}
                onClick={step === 'menu' ? () => {
                  setWantPreorder(false);
                  setIsBookingCartOpen(false);
                } : step === 'table' ? () => moveBetweenAreaAndTables(area.id, true) : () => {
                  setRestoredAreaId(null);
                  changeBookingSlot();
                }}>
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <p className="min-w-0 break-words text-right text-sm font-semibold">{step === 'menu' ? tableName + ' · ' : ''}{bookingDateFormatted} · {bookingTimeFormatted}</p>
            </div>
            {step === 'area' && <BookingAreaSelector areas={areas} restoredAreaId={restoredAreaId} onSelectArea={moveBetweenAreaAndTables} />}
            {step === 'table' && <BookingTableSelector model={model} area={area} onSelectTable={chooseTable} />}
            {step === 'menu' && <div className="coffee-booking-step-content"><BookingPreorderMenu model={model} /></div>}
          </div>
        )}
      </div>
      {step === 'menu' && <BookingCart model={model} areaName={area?.name || area?.areaName} />}
    </form>
  );
}
