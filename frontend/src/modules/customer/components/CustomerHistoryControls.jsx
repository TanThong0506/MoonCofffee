import CustomerNotice from './CustomerNotice';

export default function CustomerHistoryControls({ history }) {
  const { error, hasMore, loadingMore, loadMore, reload } = history;
  if (error) {
    return (
      <CustomerNotice type="error" message={error}>
        <button type="button" className="coffee-customer-pill mt-2" onClick={hasMore ? loadMore : reload}>
          Thử lại
        </button>
      </CustomerNotice>
    );
  }
  if (!hasMore) return null;
  return (
    <div className="mt-5 flex justify-center">
      <button type="button" className="coffee-customer-pill" disabled={loadingMore} onClick={loadMore}>
        {loadingMore ? 'Đang tải…' : 'Xem thêm'}
      </button>
    </div>
  );
}
