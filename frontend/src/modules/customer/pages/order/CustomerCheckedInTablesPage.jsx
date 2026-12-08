import { Link, useOutletContext, useParams } from 'react-router-dom';
import { CoffeePageLoading } from '../../../../components/CoffeePour';
import TablePlan from '../../../../components/TablePlan';
import { readSessionToken } from '../../../auth/authSession';
import { CustomerDineInPage } from './dine-in/CustomerDineInPage';

export default function CustomerCheckedInTablesPage() {
  const { bookingId } = useParams();
  const { checkedInTables } = useOutletContext();
  const { tables, loading, failed, refresh } = checkedInTables;
  const selected = tables.find((table) => String(table.bookingId) === bookingId);

  if (loading) return <CoffeePageLoading />;
  if (selected) {
    return <CustomerDineInPage key={`${selected.bookingId}:${selected.tableId}`}
      tableId={selected.tableId} bookingId={selected.bookingId}
      switchTablePath={tables.length > 1 ? '/order/checked-in' : undefined} />;
  }

  return (
    <section className="coffee-customer-frame py-6 sm:py-10">
      <h1 className="mb-5 font-serif text-4xl sm:text-5xl">Bàn của bạn</h1>
      {failed ? (
        <p role="alert" className="text-sm text-[#70513a]">
          Chưa tải được các bàn đã nhận.{' '}
          <button type="button" onClick={refresh} className="font-semibold underline">Thử lại</button>
        </p>
      ) : tables.length > 0 ? (
        <>
          {bookingId && <p role="status" className="mb-4 text-sm text-[#70513a]">Phiên bàn này đã kết thúc.</p>}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tables.map((table) => (
              <li key={table.bookingId}>
                <Link to={`/order/checked-in/${table.bookingId}`}
                  className="flex h-full min-h-20 items-center gap-4 rounded-2xl border border-[#E5D5BE] bg-[#FCF8F0] px-4 py-3.5 text-[#3D291D] transition-colors hover:bg-[#F0E4D1]">
                  <TablePlan className="table-plan--compact shrink-0" />
                  <div className="min-w-0">
                    <strong className="block break-words text-base">{table.tableName}</strong>
                    {table.areaName && <span className="block break-words text-sm text-[#70513a]">{table.areaName}</span>}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-[#70513a]">
          {readSessionToken()
            ? bookingId ? 'Phiên bàn này đã kết thúc hoặc không thuộc tài khoản của bạn.' : 'Bạn chưa có bàn nào đang phục vụ.'
            : 'Đăng nhập tài khoản đã đặt bàn để xem các bàn đang phục vụ.'}
        </p>
      )}
      <Link to="/order/takeaway" className="mt-5 inline-block text-sm font-semibold text-[#70513a] underline">
        Gọi món mang về
      </Link>
    </section>
  );
}
