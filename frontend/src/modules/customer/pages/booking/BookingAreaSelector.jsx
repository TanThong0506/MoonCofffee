import MediaImage from '../../../../components/MediaImage';
import roomFallback from '../../../../assets/about/coffee-and-chill.webp';
import { bookingRoomImageKey } from './bookingUtils';

export function BookingRoomPhoto({ area }) {
  return <MediaImage src={area.imageUrl || roomFallback} fallback={roomFallback} alt="" deliveryWidth={1200}
    data-catalog-image={bookingRoomImageKey(area.id)} />;
}

export default function BookingAreaSelector({ areas, onSelectArea, restoredAreaId }) {
  return (
    <section aria-labelledby="booking-step-title">
      <h2 id="booking-step-title" tabIndex={-1} className="coffee-booking-area-title coffee-customer-heading mb-4">Chọn khu vực</h2>
      {areas.length ? (
        <ul className="coffee-booking-areas">
          {areas.map((area, index) => {
            const name = area.name || area.areaName;
            const description = area.description?.trim();
            const descriptionId = 'booking-room-description-' + area.id;
            return (
              <li key={area.id} data-restored={area.id === restoredAreaId}
                style={{ '--booking-room-delay': Math.min(index, 5) * 55 + 'ms' }}>
                <button type="button" className="coffee-booking-room"
                  aria-label={'Chọn khu vực ' + name} aria-describedby={description ? descriptionId : undefined}
                  onClick={() => onSelectArea(area.id)}>
                  <span className="coffee-booking-room-photo"><BookingRoomPhoto area={area} /></span>
                  <span className="coffee-booking-room-copy">
                    <strong>{name}</strong>
                    {description && <span id={descriptionId}>{description}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : <p role="status">Chưa có khu vực để đặt bàn.</p>}
    </section>
  );
}
