import { ChevronLeft, Minus, Plus } from 'lucide-react';
import MediaImage from '../../../../components/MediaImage';
import QuantityInput from '../../../../components/QuantityInput';
import { DEFAULT_PRODUCT_IMAGE, formatVND, getProductSizes } from './adminActivityUtils';
import { useProductToppings } from '../../../customer/pages/order/shared/useProductToppings';

export default function AdminProductConfig({ state, standalone = false }) {
  const {
    configProduct, setConfigProduct, configSizeObj, setConfigSizeObj, configToppings, setConfigToppings,
    configQty, setConfigQty, configNote, setConfigNote, addProductToCart, submittingTableOrder, configError,
  } = state;
  const { options, loading, failed, retry } = useProductToppings(configProduct);
  if (!configProduct) return null;

  const sizes = getProductSizes(configProduct);
  const unitPrice = Number(configSizeObj?.price ?? configProduct.price ?? 0)
    + configToppings.reduce((total, topping) => total + Number(topping.price || 0), 0);

  const toggleTopping = (topping) => {
    const toppingId = topping.id ?? topping.toppingId;
    setConfigToppings((selected) => selected.some((item) => item.toppingId === toppingId)
      ? selected.filter((item) => item.toppingId !== toppingId)
      : [...selected, {
          toppingId, toppingName: topping.name || topping.toppingName,
          price: Number(topping.price || 0), quantity: 1,
        }]);
  };

  return (
    <section aria-label="Tùy chọn món" className={standalone ? 'staff-product-config' : 'min-w-0 space-y-4 p-3 sm:p-4'}>
      <div className={`space-y-4 ${standalone ? 'staff-product-config-fields' : ''}`}>
        <div className="flex min-w-0 items-center gap-3">
          {!standalone && (
            <button type="button" onClick={() => setConfigProduct(null)} aria-label="Thu gọn tùy chọn món"
              className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800">
              <ChevronLeft size={20} aria-hidden="true" />
            </button>
          )}
          <MediaImage src={configSizeObj?.imageUrl || configProduct.imageUrl || DEFAULT_PRODUCT_IMAGE} alt=""
            className="size-14 shrink-0 rounded-xl border border-slate-700 object-cover" />
          <div className="min-w-0">
            {!standalone && <h3 className="break-words text-lg font-bold text-slate-100">{configProduct.name}</h3>}
            {standalone && <p className="text-xs text-slate-400">Đơn giá</p>}
            <p className="text-sm font-semibold text-amber-800">{formatVND(unitPrice)}</p>
          </div>
        </div>

        {sizes.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-slate-100">Kích cỡ</legend>
            <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
              {sizes.map((size) => {
                const name = size.sizeName || size.name || 'Tiêu chuẩn';
                const selected = (configSizeObj?.sizeName || configSizeObj?.name) === name;
                return (
                  <button key={size.id ?? name} type="button" disabled={size.isAvailable === false}
                    aria-pressed={selected} onClick={() => setConfigSizeObj(size)}
                    className={`flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-x-2 rounded-xl border px-3 py-2 text-left text-sm disabled:opacity-50 ${selected
                      ? 'border-amber-500 bg-amber-100 text-amber-900'
                      : 'border-slate-800 bg-slate-950 text-slate-200'}`}>
                    <span className="min-w-0 break-words font-medium">{name}</span>
                    <span className="whitespace-nowrap">{formatVND(size.price)}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {loading && !options.length && <p role="status" className="text-xs text-slate-400">Đang tải topping…</p>}
        {failed && <p role="status" className="text-xs text-rose-600">Chưa tải được topping.{' '}
          <button type="button" className="underline" onClick={retry}>Thử lại</button>
        </p>}
        {options.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-slate-100">Topping</legend>
            <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2">
              {options.map((topping) => {
                const id = topping.id ?? topping.toppingId;
                const selected = configToppings.some((item) => item.toppingId === id);
                return (
                  <button key={id} type="button" aria-pressed={selected} onClick={() => toggleTopping(topping)}
                    className={`flex min-h-11 min-w-0 flex-wrap items-center justify-between gap-x-2 rounded-xl border px-3 py-2 text-left text-sm ${selected
                      ? 'border-amber-500 bg-amber-100 text-amber-900'
                      : 'border-slate-800 bg-slate-950 text-slate-200'}`}>
                    <span className="min-w-0 break-words font-medium">{topping.name || topping.toppingName}</span>
                    <span className="whitespace-nowrap">+{formatVND(topping.price)}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <label className="block space-y-2 text-sm font-semibold text-slate-100">
          <span>Ghi chú pha chế</span>
          <input type="text" value={configNote} onChange={(event) => setConfigNote(event.target.value)}
            placeholder="Ví dụ, ít đá"
            className="min-h-11 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-base font-normal" />
        </label>
      </div>

      <div className={`space-y-2.5 ${standalone ? 'staff-product-config-actions' : ''}`}>
        {configError && <p role="alert" className="text-sm font-semibold text-rose-700">{configError}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-slate-100">Số lượng</span>
          <div className="flex items-center gap-2">
            <button type="button" aria-label="Giảm số lượng" disabled={configQty <= 1}
              onClick={() => setConfigQty((quantity) => Math.max(1, quantity - 1))}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-800 disabled:opacity-50">
              <Minus size={16} aria-hidden="true" />
            </button>
            <QuantityInput value={configQty} onChange={setConfigQty} className="h-11 text-base" />
            <button type="button" aria-label="Tăng số lượng"
              onClick={() => setConfigQty((quantity) => quantity + 1)}
              className="grid size-11 shrink-0 place-items-center rounded-xl bg-slate-800">
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
        <button type="button" onClick={() => addProductToCart(configProduct, configSizeObj, configToppings, configQty, configNote)}
          disabled={submittingTableOrder || configSizeObj?.isAvailable === false}
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-xl bg-amber-500 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
          <span>Thêm vào đơn</span>
          <span className="whitespace-nowrap">{formatVND(unitPrice * configQty)}</span>
        </button>
      </div>
    </section>
  );
}
