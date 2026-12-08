import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useEffect, useId, useRef, useState } from 'react';
import { StaffVoucherPicker } from '../../../../components/VoucherPickerButton';
import { Banknote, QrCode, ShoppingBag } from 'lucide-react';
import ActivityBillCard from './ActivityBillCard';
import AdminTakeawayComposer from './AdminTakeawayComposer';
import { activityButton, billKey, isActiveTakeaway, isPaidStatus, primaryActivityButton } from './adminActivityUtils';
import LoadingState from '../../../../components/LoadingState';
import { useActivityOrderDraft } from './useActivityOrderDraft';
import './adminActivity.css';

export default function AdminTakeawayView({ state, managementPortal }) {
  if (state.activeTab !== 'TAKEAWAY') return null;
  const { openTakeawayPaymentConfirm, handleApplyTakeawayVoucher, handleOpenInvoiceById } = state;
  return (
    <TakeawayWorkspace state={state} managementPortal={managementPortal} actions={(order, disabled) => (
      <TakeawayOrderActions order={order} disabled={disabled || state.paymentSubmitting || state.staffPayment.busy}
        onPay={(method) => openTakeawayPaymentConfirm(order, method)}
        onVoucher={(code) => handleApplyTakeawayVoucher(order, code)}
        onInvoice={() => handleOpenInvoiceById(order.orderId)} />
    )} />
  );
}

export function TakeawayOrderActions({ order, disabled, onPay, onVoucher, onInvoice, canCollectCash = true, children }) {
  if (isPaidStatus(order.paymentStatus)) {
    return onInvoice && <button type="button" className={activityButton} disabled={disabled} onClick={onInvoice}>Xem hóa đơn</button>;
  }
  return <>
    {!order.paypalPending && onVoucher && <StaffVoucherPicker order={order} value={order.voucherCode}
      onPick={onVoucher} disabled={disabled} className={activityButton} />}
    {!order.paypalPending && children}
    {onPay && <>
      {canCollectCash && (
        <button type="button" className={activityButton} disabled={disabled} onClick={() => onPay('CASH')}>
          <Banknote size={15} aria-hidden="true" /> Xác nhận đã thu tiền mặt
        </button>
      )}
      <button type="button" className={primaryActivityButton} disabled={disabled} onClick={() => onPay('PAYPAL')}>
        <QrCode size={15} aria-hidden="true" /> {order.paypalPending ? 'Mở lại PayPal' : 'PayPal QR'}
      </button>
    </>}
  </>;
}

export function TakeawayWorkspace({ state, actions, allowedStages, headerActions, canCreate = true, managementPortal }) {
  const reduceMotion = useReducedMotion();
  const disclosureGroup = useId();
  const composerRef = useRef(null);
  const { takeawayOrders, loadErrors, takeawayLoading } = state;
  const activeOrders = takeawayOrders.filter(isActiveTakeaway);
  const appendDraft = useActivityOrderDraft(state.products);
  const [selectedKey, setSelectedKey] = useState(null);
  const [editKey, setEditKey] = useState(null);
  const paymentResolution = state.staffPayment?.resolvedBill;
  useEffect(() => {
    if (paymentResolution) {
      setSelectedKey((key) => key === billKey(paymentResolution.from) ? billKey(paymentResolution.to) : key);
    }
  }, [paymentResolution]);
  const canEdit = (order) => canCreate && order.paymentStatus === 'UNPAID' && !order.paypalPending;
  const editOrder = activeOrders.find((order) => billKey(order) === editKey && canEdit(order));
  const cancelEdit = () => {
    appendDraft.resetDraft();
    setEditKey(null);
  };
  const onSaved = (bill) => {
    const key = billKey(bill);
    setSelectedKey(key);
    cancelEdit();
    requestAnimationFrame(() => document.getElementById(`${disclosureGroup}-${key}`)?.scrollIntoView({ block: 'nearest' }));
  };
  return (
    <section className="min-w-0 space-y-3 rounded-2xl border border-slate-800 bg-slate-900 p-3 sm:p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-slate-100">
          <ShoppingBag size={20} aria-hidden="true" /> Đơn mang về ({activeOrders.length})
        </h2>
        {headerActions}
      </header>
      {canCreate && <div ref={composerRef} className="scroll-mt-4"><AdminTakeawayComposer key={editOrder ? billKey(editOrder) : 'new-takeaway'}
        state={editOrder ? { ...state, ...appendDraft, submittingTableOrder: state.submittingTableOrder } : state} managementPortal={managementPortal}
        editOrder={editOrder} onCancelEdit={cancelEdit} onSaved={onSaved} /></div>}
      {loadErrors.takeaway && <p role="alert" className="mt-2 text-sm text-amber-300">{loadErrors.takeaway}</p>}
      {!loadErrors.takeaway && !activeOrders.length && ((takeawayLoading ?? state.loading)
        ? <LoadingState tone="staff" variant="rows" message="Đang tải đơn mang về…" />
        : <p className="mt-3 text-sm text-slate-400">Hiện chưa có đơn mang về cần xử lý.</p>)}
      <div className="activity-takeaway-bricks relative">
        <AnimatePresence initial={false} mode="popLayout">
        {activeOrders.map((order) => {
          const key = billKey(order);
          const editable = canEdit(order) && !loadErrors.takeaway;
          return <motion.div key={key} id={`${disclosureGroup}-${key}`} layout={reduceMotion ? false : 'position'}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.2 }} className="activity-takeaway-brick">
            <ActivityBillCard bill={order} state={state} takeaway allowedStages={allowedStages} disclosureGroup={disclosureGroup}
              open={selectedKey === key}
              onToggle={(open) => setSelectedKey((current) => open ? key : current === key ? null : current)}
              disabled={Boolean(loadErrors.takeaway)} canEditTakeaway={editable} actions={<>
                {editable && <button type="button" className={activityButton} disabled={state.submittingTableOrder || state.staffPayment?.busy || editKey === key}
                  onClick={() => {
                    appendDraft.resetDraft();
                    setEditKey(key);
                    requestAnimationFrame(() => composerRef.current?.scrollIntoView({ block: 'start' }));
                  }}>Thêm món</button>}
                {actions(order, Boolean(loadErrors.takeaway))}
              </>} />
          </motion.div>;
        })}
        </AnimatePresence>
      </div>
    </section>
  );
}
