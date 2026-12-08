import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, RefreshCw } from 'lucide-react';
import { publicOrderApi } from '../../../../api/public/publicOrderApi';
import { publicProductApi } from '../../../../api/public/publicProductApi';
import { staffActivityApi } from '../../../../api/staff/staffActivityApi';
import { useLiveRefresh } from '../../../../api/useLiveRefresh';
import {
  activityButton, extractArray, extractErrorMessage, formatVND, ITEM_STATUS_BADGE,
  normalizeComboItem, normalizeProductItem,
} from '../../../admin/pages/table-activity/adminActivityUtils';
import { TakeawayOrderActions, TakeawayWorkspace } from '../../../admin/pages/table-activity/AdminTakeawayView';
import { mapCartItemToPayload, useActivityOrderDraft } from '../../../admin/pages/table-activity/useActivityOrderDraft';

const noUpdates = new Set();
const emptyCatalog = { products: [], combos: [], menuCategories: [] };
const serveStages = ['COMPLETED'];

function CheckoutActions({ order, canOperate, canCollectCash, disabled, onPay, onVoucher, onInvoice }) {
  const [contact, setContact] = useState('');
  const pay = (method) => {
    const value = order.paypalPending ? '' : contact.trim();
    return onPay(order, method, value);
  };

  return <TakeawayOrderActions order={order} disabled={disabled} onInvoice={onInvoice} canCollectCash={canCollectCash}
    onPay={canOperate ? pay : undefined}
    onVoucher={canOperate ? onVoucher : undefined}>
    {canOperate && onInvoice && !order.customerId && (
      <input type="text" value={contact} onChange={(event) => setContact(event.target.value)}
        disabled={disabled} aria-label="Email hoặc số điện thoại của khách"
        placeholder="Email hoặc SĐT thành viên" autoComplete="off"
        className="min-h-10 w-full min-w-0 rounded-lg border border-slate-800 bg-slate-900 px-3 text-sm" />
    )}
  </TakeawayOrderActions>;
}

export default function StaffTakeawayView({
  orders, loading, error, onRefresh, onClose, showToast, staffPayment,
  canOperate = true, canCollectCash = true, actionLoading, onServeItem, onServeOrder, onInvoice,
}) {
  const [catalog, setCatalog] = useState(emptyCatalog);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [customerKeyword, setCustomerKeyword] = useState('');
  const [customerSearch, setCustomerSearch] = useState(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const draft = useActivityOrderDraft(catalog.products);
  const customerSearchResults = customerSearch?.keyword === customerKeyword.trim() ? customerSearch.results : [];

  const loadCatalog = useCallback(async () => {
    try {
      const [products, combos, categories] = await Promise.all([
        publicProductApi.getAllProducts(false),
        publicProductApi.getActiveCombos(),
        publicProductApi.getMenuCategories(),
      ]);
      setCatalog({
        products: extractArray(products).filter((item) => !item.deletedAt).map(normalizeProductItem),
        combos: extractArray(combos).filter((item) => !item.deletedAt).map(normalizeComboItem),
        menuCategories: extractArray(categories),
      });
      setCatalogError('');
    } catch (failure) {
      setCatalogError(extractErrorMessage(failure, 'Chưa tải đủ thực đơn. Vui lòng thử lại.'));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!canOperate) return;
    const timer = setTimeout(loadCatalog, 0);
    return () => clearTimeout(timer);
  }, [canOperate, loadCatalog]);
  useLiveRefresh(loadCatalog, { enabled: canOperate, intervalMs: 30000 });

  useEffect(() => {
    const keyword = customerKeyword.trim();
    if (keyword.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const response = await publicOrderApi.searchCustomers(keyword);
        if (current) setCustomerSearch({ keyword, results: extractArray(response) });
      } catch {
        if (current) setCustomerSearch(null);
      }
    }, 350);
    return () => { current = false; clearTimeout(timer); };
  }, [customerKeyword]);

  const run = async (action, message) => {
    if (!canOperate || lock.current || actionLoading || staffPayment.busy) return false;
    lock.current = true;
    setBusy(true);
    try {
      const result = await action();
      if (message) showToast(message, 'success');
      await onRefresh(true);
      return result ?? true;
    } catch (failure) {
      showToast(extractErrorMessage(failure, 'Chưa xử lý được đơn mang về.'), 'error');
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const handleCreateTakeaway = async (customerId) => {
    if (!draft.tableOrderCart.length) return false;
    return run(async () => {
      const response = await staffActivityApi.createTakeawayOrder({
        orderType: 'TAKEAWAY', customerId: customerId ?? null,
        voucherCode: draft.tableOrderMeta.voucherCode.trim() || null,
        items: draft.tableOrderCart.map(mapCartItemToPayload),
      });
      draft.resetDraft();
      return response?.data?.data ?? response?.data ?? response;
    }, 'Đã tạo đơn mang về. Đơn đang chờ thanh toán.');
  };

  const handleAppendTakeaway = (order, items) => run(async () => {
    await staffActivityApi.appendTakeawayItems(order.orderId, order.source, items.map(mapCartItemToPayload));
    return order;
  }, 'Đã thêm món vào đơn.');

  const handleEditTakeawayItem = (order, itemId, change) => run(() => change
    ? staffActivityApi.updateItem(itemId, order.source, change)
    : staffActivityApi.cancelItem(itemId, order.source), 'Đã cập nhật món.');

  const pay = (order, method, contact) => {
    if (!contact) return staffPayment.pay(order, method);
    if (contact.includes('@')) return staffPayment.pay(order, method, { customerEmail: contact });
    if (/^\d{8,15}$/.test(contact)) return staffPayment.pay(order, method, { customerPhone: contact });
    showToast('Nhập email hoặc số điện thoại hợp lệ.', 'error');
  };

  const locked = busy || actionLoading || staffPayment.busy;
  const state = {
    ...catalog, ...draft, loadCatalog, loading: catalogLoading, submittingTableOrder: locked,
    customerKeyword, setCustomerKeyword, customerSearchResults, handleCreateTakeaway, handleAppendTakeaway, handleEditTakeawayItem, staffPayment,
    takeawayOrders: orders, takeawayLoading: loading, loadErrors: { takeaway: error, catalog: catalogError },
    updatingBills: noUpdates, updatingItems: noUpdates, billActionsBusy: locked,
    updateBillStage: (bill) => onServeOrder?.(bill.orderId, bill.source),
    renderBillItemWithAdminStatus(item, source, key) {
      const badge = ITEM_STATUS_BADGE[item.status];
      const canServe = canOperate && onServeItem && !item.readOnly && item.status === 'COMPLETED';
      return <div key={key} className="space-y-1 border-b border-slate-800 pb-2 last:border-b-0">
        <div className="flex flex-wrap items-start justify-between gap-2 text-sm">
          <p className="min-w-0 break-words font-semibold text-slate-100">
            {item.quantity} × {item.productName}{item.sizeName && ` · ${item.sizeName}`}
          </p>
          <strong className="shrink-0">{formatVND(item.subTotal ?? Number(item.price || 0) * item.quantity)}</strong>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {badge && <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>{item.statusLabel ?? badge.label}</span>}
          {canServe && <button type="button" className={activityButton} disabled={locked}
            onClick={() => onServeItem({ ...item, source: item.source || source })}>Đã giao món</button>}
        </div>
        {!!item.comboItems?.length && <p className="text-xs text-slate-300">
          {item.comboItems.map((part) => `${part.quantity} × ${part.productName}`).join(' · ')}
        </p>}
        {!!item.toppings?.length && <p className="text-xs text-slate-300">
          {item.toppings.map((topping) => `+ ${topping.toppingName} × ${topping.quantity || 1}`).join(' · ')}
        </p>}
        {item.note && <p className="break-words text-xs text-slate-400">{item.note}</p>}
      </div>;
    },
  };

  return <main className="activity-view-enter mx-auto w-full max-w-[100rem] flex-1 px-3 py-4 sm:px-5">
    <TakeawayWorkspace state={state} canCreate={canOperate}
      allowedStages={canOperate && onServeOrder ? serveStages : []}
      headerActions={<div className="flex flex-wrap gap-2">
        <button type="button" className={activityButton} onClick={() => onRefresh(false)} disabled={loading}>
          <RefreshCw size={15} aria-hidden="true" /> Tải lại
        </button>
        <button type="button" className={activityButton} onClick={onClose}>
          <ChevronLeft size={16} aria-hidden="true" /> Tại bàn
        </button>
      </div>}
      actions={(order, disabled) => (
        <CheckoutActions key={`${order.source}-${order.orderId}`} order={order} canOperate={canOperate} canCollectCash={canCollectCash}
          disabled={disabled || locked} onPay={pay}
          onVoucher={(code) => run(() => staffActivityApi.applyVoucher(order.orderId, order.source, code), `Đã áp dụng voucher ${code}.`)}
          onInvoice={onInvoice ? () => onInvoice(order.orderId) : undefined} />
      )} />
  </main>;
}
