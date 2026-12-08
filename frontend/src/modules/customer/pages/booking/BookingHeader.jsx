import { Calendar as CalendarIcon, History } from 'lucide-react';


export default function BookingHeader({ model }) {
  const { activeTab, setActiveTab } = model;

  return (
    <header className="coffee-customer-page-header">
      <div>
        <h1 className="coffee-customer-title">Đặt bàn</h1>
        <p>Đặt bàn 24/24 · Chọn khung giờ, khu vực và bàn của bạn.</p>
      </div>
      <div className="flex flex-wrap gap-2" aria-label="Chế độ đặt bàn">
        <button type="button" className="coffee-customer-pill" aria-pressed={activeTab === 'create'} onClick={() => setActiveTab('create')}>
          <CalendarIcon size={15} aria-hidden="true" /> Đặt bàn mới
        </button>
        <button type="button" className="coffee-customer-pill" aria-pressed={activeTab === 'history'} onClick={() => setActiveTab('history')}>
          <History size={15} aria-hidden="true" /> Lịch sử đặt bàn
        </button>
      </div>
    </header>
  );
}
