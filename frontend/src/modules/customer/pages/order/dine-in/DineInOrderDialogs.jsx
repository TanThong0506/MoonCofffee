import { useState } from 'react';
import CustomerToppingList from '../../../components/CustomerToppingList';
import LoadingState from '../../../../../components/LoadingState';
import { OrderDialog } from '../shared/OrderDialog';
import { useProductToppings } from '../shared/useProductToppings';

export function CallStaffModal({ tableName, areaName, onClose, onConfirm, isCalling }) {
  const [message, setMessage] = useState('');
  return (
    <OrderDialog title="Gọi nhân viên phục vụ" onClose={onClose} busy={isCalling}>
      <form onSubmit={(event) => { event.preventDefault(); if (!isCalling) onConfirm(message.trim()); }} className="space-y-3">
        <p className="text-sm text-[#7A6250]">{[tableName, areaName].filter(Boolean).join(' · ')}</p>
        <label className="block text-sm font-semibold">
          Lời nhắn cho nhân viên (tuỳ chọn)
          <textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={200} rows={3} className="mt-1 block w-full rounded-xl border border-[#EADFCF] bg-white p-2 font-normal" />
        </label>
        <button type="submit" disabled={isCalling} className="w-full rounded-xl bg-[#3D291D] p-3 font-bold text-white disabled:opacity-50">{isCalling ? 'Đang gửi…' : 'Gọi phục vụ'}</button>
      </form>
    </OrderDialog>
  );
}

export function AddToppingToOrderedItemModal({ orderItem, onClose, onConfirmAddToppings, isSaving }) {
  const { options, loading, failed, retry } = useProductToppings({ id: orderItem.productId });
  const [quantities, setQuantities] = useState({});


  const selection = options
    .filter(({ id }) => quantities[id] > 0)
    .map(({ id }) => ({ toppingId: id, quantity: quantities[id] }));

  return (
    <OrderDialog title="Thêm topping" onClose={onClose} busy={isSaving}>
      <p className="mb-3 text-sm font-semibold">{orderItem.productName || orderItem.name}</p>
      {loading && <LoadingState variant="inline" message="Đang tải topping…" />}
      {failed && (
        <p role="alert" className="text-sm text-red-700">Chưa tải được topping. <button type="button" onClick={retry} className="font-bold underline">Thử lại</button></p>
      )}
      {!loading && !failed && options.length === 0 && <p className="text-sm">Món này hiện không có topping khả dụng.</p>}
      {options.length > 0 && (
        <form onSubmit={(event) => { event.preventDefault(); if (selection.length && !isSaving) onConfirmAddToppings(orderItem.id, selection); }} className="space-y-3">
          <CustomerToppingList toppings={options} quantities={quantities} disabled={isSaving}
            onQuantityChange={(id, value) => setQuantities((previous) => ({ ...previous, [id]: value }))} />
          <button type="submit" disabled={isSaving || !selection.length} className="w-full rounded-xl bg-[#3D291D] p-3 font-bold text-white disabled:opacity-50">{isSaving ? 'Đang lưu…' : 'Thêm topping'}</button>
        </form>
      )}
    </OrderDialog>
  );
}
