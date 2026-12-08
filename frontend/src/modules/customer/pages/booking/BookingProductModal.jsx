import { X } from 'lucide-react';
import CustomerToppingList from '../../components/CustomerToppingList';
import { useRef } from 'react';
import MediaImage from '../../../../components/MediaImage';
import { DEFAULT_PRODUCT_IMAGE } from '../order/shared/orderUtils';
import { formatVND } from './bookingUtils';


export default function BookingProductModal({ model }) {
const { productToppingPool, toppingsLoading, toppingsLoadFailed, fetchToppings, customNote, customSize, customToppings, customizingProduct, handleConfirmAddCustomizedItem, setCustomNote, setCustomSize, setCustomToppings, setCustomizingProduct } = model;
  const productPhoto = useRef(null);
  return (
<>
{customizingProduct && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
            <div className="max-h-[90dvh] w-full max-w-md space-y-4 overflow-y-auto overscroll-contain rounded-3xl border border-[#EADFCF] bg-white p-5 shadow-2xl">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <MediaImage ref={productPhoto} src={customSize?.imageUrl || customizingProduct.imageUrl}
                    fallback={DEFAULT_PRODUCT_IMAGE} alt="" loading="eager" deliveryWidth={192}
                    className="size-[4.25rem] shrink-0 rounded-full bg-[#EADFCF] object-cover" />
                  <div>
                    <h3 className="text-base font-serif font-bold text-[#1C140E]">{customizingProduct.name}</h3>
                    <p className="text-xs text-[#8C6239] font-bold">
                      {formatVND(customSize?.price || customizingProduct.price)}
                    </p>
                  </div>
                </div>
                <button type="button" onClick={() => setCustomizingProduct(null)} className="text-stone-400"><X size={18} /></button>
              </div>

              {Array.isArray(customizingProduct.sizes || customizingProduct.productSizes) &&
                (customizingProduct.sizes || customizingProduct.productSizes).length > 0 && (
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#7A6250] block mb-1.5">Chọn Size</span>
                    <div className="flex flex-wrap gap-2">
                      {(customizingProduct.sizes || customizingProduct.productSizes).map((sz, idx) => {
                        const label = typeof sz === 'string' ? sz : sz.sizeName || sz.name;
                        const active = (customSize?.sizeName || customSize?.name || customSize) === label;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setCustomSize(sz)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                              active ? 'bg-[#3D291D] text-[#C6A15B] border-[#3D291D]' : 'bg-[#FCFAF7] border-[#E5DBCB] text-[#2C1E16]'
                            }`}
                          >
                            {label} {sz.price ? `(${formatVND(sz.price)})` : ''}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {(toppingsLoading || toppingsLoadFailed || productToppingPool.length > 0) && (
                <section aria-label="Topping">
                  <h4 className="mb-1 font-serif text-base font-semibold text-[#38271c]">Thêm topping</h4>
                  {toppingsLoading && !productToppingPool.length && <p role="status" className="text-xs text-[#81502e]">Đang tải topping…</p>}
                  {toppingsLoadFailed && <p role="status" className="text-xs text-[#81502e]">Chưa cập nhật được topping.{' '}
                    <button type="button" onClick={fetchToppings} className="font-semibold underline">Thử lại</button>
                  </p>}
                  <CustomerToppingList toppings={productToppingPool} quantities={customToppings}
                    onQuantityChange={(id, value) => setCustomToppings((previous) => ({ ...previous, [id]: value }))} />
                </section>
              )}


              <div>
                <span className="text-[10px] font-bold uppercase text-[#7A6250] block mb-1">Ghi chú món</span>
                <input
                  type="text"
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="VD: 50% đường, ít đá, để riêng trân châu..."
                  className="w-full bg-[#FCFAF7] border border-[#E5DBCB] rounded-xl px-3 py-2 text-xs focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={() => handleConfirmAddCustomizedItem(productPhoto.current)}
                className="w-full py-3 rounded-xl bg-[#3D291D] text-[#C6A15B] font-bold text-xs uppercase tracking-wider"
              >
                Thêm Vào Danh Sách Đặt Trước
              </button>
            </div>
          </div>
        )}
</>
  );
}
