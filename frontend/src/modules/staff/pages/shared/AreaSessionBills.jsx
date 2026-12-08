import { vnd as sharedVnd } from '../../../../utils/money';
import { ArrowUpRight, ReceiptText } from 'lucide-react';
import { isPaidStatus } from '../../../../api/paymentStatus';

const amount = sharedVnd;

export default function AreaSessionBills({ area, tables, openTable }) {
  const bills = tables.flatMap((table) => (table.bills || []).map((bill) => ({ table, bill })));
  const paidCount = bills.filter(({ bill }) => isPaidStatus(bill.paymentStatus)).length;
  return (
    <section aria-label={`Đơn và hóa đơn khu vực ${area}`} className="rounded-2xl border border-slate-800 bg-slate-900 p-4 sm:p-5">
      <h3 className="flex items-center gap-2 font-bold text-white"><ReceiptText size={17} aria-hidden="true" /> Đơn và hóa đơn tại {area}</h3>
      <p className="mt-1 text-sm text-slate-400">{paidCount} hóa đơn đã thu · {bills.length - paidCount} đơn chưa thu trong các phiên đang mở</p>
      {bills.length > 0 && <ul className="mt-3 divide-y divide-slate-800">
        {bills.map(({ table, bill }) => {
          const paid = isPaidStatus(bill.paymentStatus);
          return <li key={`${table.id}-${bill.source}-${bill.orderId}`}>
            <button type="button" onClick={() => openTable(table.id)}
              className="grid w-full grid-cols-[1fr_auto_auto] items-center gap-3 py-2.5 text-left text-sm text-slate-100 hover:text-amber-300">
              <span>{table.tableName || table.name} · {paid ? 'Hóa đơn' : 'Đơn'} #{bill.orderId}</span>
              <span>{amount.format(Number(bill.totalAmount) || 0)}</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </li>;
        })}
      </ul>}
    </section>
  );
}
