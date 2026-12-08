import { useActionDialog } from '../../../../components/ActionDialog';
import React, { useState } from 'react';

const ITEM_STATUS_LABELS = {
  PENDING: 'Chờ pha chế',
  PREPARING: 'Đang pha chế',
  COMPLETED: 'Pha xong · Chờ bưng',
  SERVED: 'Đã bưng',
  CANCELLED: 'Đã hủy',
};

export default function PaidTakeawayOrders({ orders, onComplete, onInvoice, renderItem }) {
  const ask = useActionDialog();
  const [submitting, setSubmitting] = useState(false);

  const confirmDelivery = async (order) => {
    if (!(await ask({ title: 'Hoàn tất giao món', message: 'Xác nhận đã giao đủ món cho khách?', confirmLabel: 'Đã giao đủ' }))) return;
    setSubmitting(true);
    try {
      await onComplete(order);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="bg-slate-900 border border-slate-800 rounded-3xl p-5 space-y-4">
      <h2 className="text-lg font-black text-white">Đơn mang về đã thanh toán</h2>
      {!orders.length ? <p className="text-sm text-slate-400">Chưa có đơn đã thanh toán đang chờ xử lý.</p> : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {orders.map((order) => {
            const items = order.items || [];
            const finished = order.status === 'COMPLETED';
            const ready = !finished && items.some((item) => item.status === 'COMPLETED')
              && items.every((item) => ['COMPLETED', 'SERVED', 'CANCELLED'].includes(item.status));
            return (
              <article key={`${order.source}-${order.orderId}`} className="p-4 rounded-xl bg-slate-950 border border-slate-700 space-y-3">
                <div className="flex justify-between gap-2">
                  <strong className="text-white">Đơn #{order.orderId}</strong>
                  <span className="text-emerald-300 text-xs">Đã thanh toán · {order.paymentMethod === 'CASH' ? 'Tiền mặt' : order.paymentMethod}</span>
                </div>
                {order.customerName && <p className="text-sm text-slate-200">{order.customerName}</p>}
                <p className={`text-sm font-semibold ${ready ? 'text-emerald-300' : 'text-slate-300'}`}>
                  {finished ? 'Đã giao cho khách' : ready ? 'Pha chế xong · Chờ bưng món' : 'Chờ / đang pha chế'}
                </p>
                <ul className="space-y-1.5">
                  {items.map((item, index) => (
                    <li key={item.itemId ?? item.id ?? index}>
                      {renderItem ? renderItem(item, order) : (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                          <span>{item.productName} × {item.quantity}</span>
                          <span className="rounded-md bg-slate-800 px-2 py-1">{ITEM_STATUS_LABELS[item.status] ?? 'Chưa rõ trạng thái'}</span>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="rounded-xl border border-slate-700 px-3 py-2 text-sm font-semibold text-amber-300 hover:bg-slate-800" onClick={() => onInvoice(order.orderId)}>Xem hóa đơn</button>
                  {ready && (
                    <button type="button" disabled={submitting} className="px-3 py-2 bg-emerald-500 text-slate-950 rounded-lg font-bold text-sm disabled:opacity-50" onClick={() => confirmDelivery(order)}>
                      Xác nhận đã bưng món
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
