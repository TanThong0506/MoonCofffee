import CustomerNotice from '../../components/CustomerNotice';

export default function BookingStatusBanner({ model }) {
  const { setStatusBanner, statusBanner } = model;
  if (!statusBanner) return null;
  return <CustomerNotice {...statusBanner} noticeKey={statusBanner} floating onClose={() => setStatusBanner(null)} />;
}
