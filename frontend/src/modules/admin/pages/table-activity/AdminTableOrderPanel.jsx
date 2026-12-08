import { Minus, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import QuantityInput from '../../../../components/QuantityInput';
import { StaffVoucherPicker } from '../../../../components/VoucherPickerButton';
import { activityButton, formatVND, primaryActivityButton } from './adminActivityUtils';

export function AdminTableCart({ state, disabled, customerId = state.tableSession?.customerId, onSubmit = state.handleSubmitTableOrder, submitLabel = 'Gửi món', showVoucher = true }) {
  const { tableOrderCart, setTableOrderCart, tableOrderMeta, setTableOrderMeta, tableOrderTotal,
    submittingTableOrder } = state;
  const reduceMotion = useReducedMotion();

  const changeQuantity = (index, quantity) => setTableOrderCart((cart) =>
    cart.map((item, i) => i === index ? { ...item, quantity } : item).filter((item) => item.quantity > 0));

  return (
    <AnimatePresence initial={false}>
      {tableOrderCart.length > 0 && <motion.div key="draft" initial={{ height: 0, opacity: 0 }}
        animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}
        transition={{ duration: reduceMotion ? 0 : 0.22 }} className="min-w-0 overflow-hidden">
    <section aria-label="Món chờ gửi" className="space-y-3 rounded-xl border border-amber-500/40 bg-slate-950 p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-100">Món chờ gửi</h3>
        <strong className="shrink-0 text-sm text-amber-300">{formatVND(tableOrderTotal)}</strong>
      </div>
      <ul className="divide-y divide-slate-800">
        {tableOrderCart.map((item, index) => (
          <li key={`${item.id}-${index}`} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0">
              <p className="break-words font-semibold text-slate-100">{item.name}{item.isCombo ? '' : ` · ${item.sizeName}`}</p>
              {item.toppings?.length > 0 && <p className="text-xs text-slate-400">{item.toppings.map((topping) => topping.toppingName || topping.name).join(', ')}</p>}
              {item.note && <p className="text-xs text-slate-400">{item.note}</p>}
            </div>
            <div className="flex shrink-0 items-center gap-1" aria-label={`Số lượng ${item.name}`}>
              <button type="button" aria-label={`Bớt ${item.name}`} disabled={submittingTableOrder}
                onClick={() => changeQuantity(index, item.quantity - 1)} className="grid size-8 place-items-center rounded-lg bg-slate-800">
                <Minus size={14} />
              </button>
              <QuantityInput value={item.quantity} disabled={submittingTableOrder} onChange={(quantity) => changeQuantity(index, quantity)} />
              <button type="button" aria-label={`Thêm ${item.name}`} disabled={submittingTableOrder}
                onClick={() => changeQuantity(index, item.quantity + 1)} className="grid size-8 place-items-center rounded-lg bg-slate-800">
                <Plus size={14} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        {!disabled && showVoucher && <StaffVoucherPicker customerId={customerId} value={tableOrderMeta.voucherCode}
          onPick={(voucherCode) => setTableOrderMeta({ voucherCode })} onClear={() => setTableOrderMeta({ voucherCode: '' })}
          disabled={submittingTableOrder} className={activityButton} />}
        <button type="button" className={`${primaryActivityButton} ml-auto`} disabled={disabled || submittingTableOrder} onClick={onSubmit}>
          {submittingTableOrder ? 'Đang gửi…' : submitLabel}
        </button>
      </div>
    </section>
      </motion.div>}
    </AnimatePresence>
  );
}
