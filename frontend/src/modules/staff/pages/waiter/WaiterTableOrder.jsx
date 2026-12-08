import { Loader2, Minus, Plus, Trash2 } from 'lucide-react';
import QuantityInput from '../../../../components/QuantityInput';
import { formatVND } from '../../../../utils/money';
import AdminTableOrderMenu from '../../../admin/pages/table-activity/AdminTableOrderMenu';
import { getProductSizes } from '../../../admin/pages/table-activity/adminActivityUtils';
import { OrderDialog } from '../../../customer/pages/order/shared/OrderDialog';

export function WaiterOrderMenu({ state }) {
  const {
    products, combos, categories, menuLoading, menuError, fetchMenuProducts,
    searchTerm, setSearchTerm, selectedProduct, setSelectedProduct, selectedCombo, setSelectedCombo,
    selectedSizeObj, setSelectedSizeObj, selectedToppings, setSelectedToppings,
    itemQuantity, setItemQuantity, itemNote, setItemNote, orderError, setOrderError, handleAddToCart,
    handleAddComboToCart, placingOrder, canOrder, blockedOrderMessage,
  } = state;

  const resetOptions = () => {
    setItemQuantity(1);
    setItemNote('');
    setOrderError('');
  };

  if (!canOrder) {
    return <p className="py-5 text-sm text-slate-600">{blockedOrderMessage}</p>;
  }

  return (
    <>
      <AdminTableOrderMenu state={{
        products, combos, menuCategories: categories,
        loading: menuLoading, loadErrors: { catalog: menuError }, loadCatalog: fetchMenuProducts,
        menuSearchTerm: searchTerm, setMenuSearchTerm: setSearchTerm,
        openProductConfig: (product) => {
          const sizes = getProductSizes(product);
          resetOptions();
          setSelectedSizeObj(sizes.find((size) => size.isAvailable !== false) || sizes[0] || null);
          setSelectedToppings([]);
          setSelectedProduct(product);
        },
        addComboToCart: (combo) => {
          resetOptions();
          setSelectedCombo(combo);
        },
        configProduct: selectedProduct, setConfigProduct: setSelectedProduct,
        configSizeObj: selectedSizeObj, setConfigSizeObj: setSelectedSizeObj,
        configToppings: selectedToppings, setConfigToppings: setSelectedToppings,
        configQty: itemQuantity, setConfigQty: setItemQuantity,
        configNote: itemNote, setConfigNote: setItemNote,
        addProductToCart: handleAddToCart, submittingTableOrder: placingOrder, configError: orderError,
      }} />

      {selectedCombo && (
        <OrderDialog title={selectedCombo.name} onClose={() => setSelectedCombo(null)}>
          <div className="space-y-4">
            <ul className="space-y-1 text-sm">
              {(selectedCombo.items || selectedCombo.comboItems || []).map((item, index) => (
                <li key={index}>{item.quantity || 1} × {item.productName || item.product?.name || `Món #${item.productId}`}
                  {item.sizeName && ` (${item.sizeName})`}
                </li>
              ))}
            </ul>
            <label className="block space-y-2 text-sm font-semibold">
              <span>Ghi chú pha chế</span>
              <input className="w-full rounded-xl border border-[#e8dac8] px-3 py-2 font-normal"
                value={itemNote} onChange={(event) => setItemNote(event.target.value)} placeholder="Ví dụ, ít đá" />
            </label>
            <div className="flex items-center justify-between gap-3 text-sm font-semibold">
              <span>Số lượng</span>
              <OrderQuantity name="combo" quantity={itemQuantity}
                onChange={setItemQuantity} onDecrease={() => setItemQuantity(Math.max(1, itemQuantity - 1))}
                onIncrease={() => setItemQuantity(itemQuantity + 1)} />
            </div>
            {orderError && <p role="alert" className="text-sm font-semibold text-rose-700">{orderError}</p>}
            <button type="button" onClick={() => handleAddComboToCart(selectedCombo, itemQuantity, itemNote)}
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950">
              <span>Thêm vào đơn</span>
              <span>{formatVND(Number(selectedCombo.comboPrice ?? selectedCombo.price ?? 0) * itemQuantity)}</span>
            </button>
          </div>
        </OrderDialog>
      )}
    </>
  );
}

function OrderQuantity({ name, quantity, onChange, onDecrease, onIncrease, disabled, onRemove }) {
  const control = 'grid size-9 shrink-0 place-items-center rounded-lg border border-[#e8dac8] bg-[#fcf8f0] disabled:opacity-50';
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" onClick={quantity === 1 && onRemove ? onRemove : onDecrease}
        disabled={disabled || (quantity === 1 && !onRemove)}
        aria-label={quantity === 1 && onRemove ? `Bỏ ${name}` : `Giảm số lượng ${name}`} className={control}>
        {quantity === 1 && onRemove ? <Trash2 size={15} /> : <Minus size={15} />}
      </button>
      <QuantityInput value={quantity} onChange={onChange} label={`Số lượng ${name}`} disabled={disabled} />
      <button type="button" onClick={onIncrease} disabled={disabled} aria-label={`Tăng số lượng ${name}`} className={control}>
        <Plus size={15} />
      </button>
    </div>
  );
}

export function WaiterOrderDraft({ state }) {
  const {
    orderCart, orderError, selectedProduct, selectedCombo, updateCartQty, totalCartAmount, handleSubmitOrder,
    canOrder, detailLoading, placingOrder,
  } = state;
  const showError = orderError && !selectedProduct && !selectedCombo;
  if (!orderCart.length && !showError) return null;

  return (
    <section aria-label="Món chờ gửi" className="space-y-3 border-b border-[#e8dac8] bg-[#fcf8f0] p-3.5">
      <h3 className="text-sm font-bold">Món chờ gửi ({orderCart.reduce((total, item) => total + item.quantity, 0)})</h3>
      <ul className="divide-y divide-[#e8dac8]">
        {orderCart.map((item, index) => (
          <li key={`${item.comboId ?? item.productId}-${item.sizeName}-${index}`}
            className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="min-w-0">
              <p className="break-words font-semibold">{item.productName} <span className="font-normal">· {item.sizeName}</span></p>
              {item.toppings?.length > 0 && <p className="text-xs">+ {item.toppings.map((topping) => topping.toppingName).join(', ')}</p>}
              {item.note && <p className="break-words text-xs text-slate-600">{item.note}</p>}
              <p className="font-semibold">{formatVND(item.price * item.quantity)}</p>
            </div>
            <OrderQuantity name={item.productName} quantity={item.quantity} disabled={placingOrder}
              onChange={(value) => updateCartQty(index, value - item.quantity)}
              onDecrease={() => updateCartQty(index, -1)} onIncrease={() => updateCartQty(index, 1)}
              onRemove={() => updateCartQty(index, -item.quantity)} />
          </li>
        ))}
      </ul>
      {showError && <p role="alert" className="text-sm font-semibold text-rose-700">{orderError}</p>}
      {!!orderCart.length && (
        <button type="button" onClick={handleSubmitOrder} disabled={!canOrder || detailLoading || placingOrder}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
          <span>{placingOrder ? 'Đang gửi món…' : 'Gửi món'}</span>
          {placingOrder ? <Loader2 size={16} className="animate-spin" /> : <span>{formatVND(totalCartAmount)}</span>}
        </button>
      )}
    </section>
  );
}
