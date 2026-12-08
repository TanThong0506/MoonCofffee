import QuantityInput from '../../../../../components/QuantityInput';
import { availableQuantity, outOfStockLabel } from '../../../../../utils/catalogStock';
import { formatVND as formatMoneyVnd } from '../../../../../utils/money';
import MediaImage from '../../../../../components/MediaImage';
import LoadingState from '../../../../../components/LoadingState';
import { useRef, useState } from 'react';
import { DEFAULT_PRODUCT_IMAGE } from '../shared/orderUtils';
import { useProductToppings } from '../shared/useProductToppings';
import CustomerToppingList from '../../../components/CustomerToppingList';
import { motion } from 'framer-motion';
import { X, Minus, Plus } from 'lucide-react';

export const TakeawayProductModal = ({
  product,
  initialSizeIdx = 0,
  notePlaceholder = 'VD: Ít ngọt, nhiều đá, mang về...',
  onClose,
  onAddToCart,
}) => {
  const sizes = product.sizes || product.productSizes || product.variants || [];
  const hasSizes = sizes.length > 0;
  const modalImgRef = useRef(null);

  const safeInitialIdx =
    sizes[initialSizeIdx]?.isAvailable !== false
      ? initialSizeIdx
      : Math.max(
          0,
          sizes.findIndex((s) => s.isAvailable !== false)
        );

  const [selectedSizeIdx, setSelectedSizeIdx] = useState(safeInitialIdx);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');

  const { options: toppingOptions, loading: loadingToppings, failed: toppingsFailed, retry: retryToppings } = useProductToppings(product);
  const [selectedToppingMap, setSelectedToppingMap] = useState({});


  const selectedToppingsList = toppingOptions
    .filter((t) => (selectedToppingMap[t.id] || 0) > 0)
    .map((t) => ({
      toppingId: t.id,
      toppingName: t.name,
      price: Number(t.price || 0),
      quantity: selectedToppingMap[t.id],
    }));

  const toppingUnitPrice = selectedToppingsList.reduce(
    (sum, t) => sum + t.price * t.quantity,
    0
  );

  const selectedSize = hasSizes ? sizes[selectedSizeIdx] : null;
  const rawBasePrice =
    selectedSize?.price !== undefined && selectedSize?.price !== null
      ? selectedSize.price
      : product.price;
  const baseDrinkPrice = Number(rawBasePrice || 0);
  const singleCupTotal = baseDrinkPrice + toppingUnitPrice;

  const currentImage =
    selectedSize?.imageUrl && selectedSize.imageUrl.trim() !== ''
      ? selectedSize.imageUrl
      : product.imageUrl || DEFAULT_PRODUCT_IMAGE;

  const stockLimit = availableQuantity(product);
  const canAdd = quantity <= (stockLimit ?? Infinity)
    && product.isAvailable !== false && (!hasSizes || (selectedSize && selectedSize.isAvailable !== false));
  const handleAdd = () => {
    if (!canAdd) return;
    const resolvedSizeName = selectedSize
      ? selectedSize.sizeName || selectedSize.name || 'Tiêu chuẩn'
      : 'Tiêu chuẩn';

    const sourceRect = modalImgRef.current?.getBoundingClientRect() || null;

    const added = onAddToCart(
      {
        isCombo: false,
        comboId: null,
        productId: product.id,
        name: product.name,
        sizeName: resolvedSizeName,
        price: baseDrinkPrice,
        toppingUnitPrice,
        toppings: selectedToppingsList,
        cartImage: currentImage,
        quantity,
        availableQuantity: stockLimit,
        note: note.trim(),
      },
      sourceRect
    );
    if (added !== false) onClose();
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
      className="fixed inset-0 z-[70] bg-[#1C140E]/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ y: 36, opacity: 0, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: 24, opacity: 0, scale: 0.96 }}
        transition={{ type: 'spring', damping: 26, stiffness: 260 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#FAF6EE] border border-[#EADFCF] rounded-t-[2rem] sm:rounded-[2rem] w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[calc(100dvh-1rem-env(safe-area-inset-top))] sm:max-h-[88dvh] pb-[env(safe-area-inset-bottom)] sm:pb-0"
      >
        <div
          ref={modalImgRef}
          className="relative h-[clamp(6rem,22dvh,10rem)] sm:h-52 bg-[#EADFCF] shrink-0 overflow-hidden"
        >
          <MediaImage
            src={currentImage}
            alt={product.name}
            className="w-full h-full object-cover"
          />
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 bg-white/90 backdrop-blur-md rounded-full p-2 text-[#1C140E] hover:text-[#8C6239] shadow-md transition-transform hover:scale-105"
          >
            <X size={19} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:space-y-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-xl font-serif font-bold text-[#1C140E] leading-snug">
                {product.name}
              </h3>
              {toppingUnitPrice > 0 && (
                <p className="text-[11px] font-semibold text-[#7A6250] mt-0.5">
                  Ly: {formatMoneyVnd(baseDrinkPrice)} + Topping:{' '}
                  {formatMoneyVnd(toppingUnitPrice)}
                </p>
              )}
            </div>
            <span className="text-[#8C6239] font-black text-xl shrink-0">
              {formatMoneyVnd(singleCupTotal)}
            </span>
          </div>

          {hasSizes && (
            <div>
              <label className="block text-[11px] font-extrabold text-[#7A6250] mb-2 uppercase tracking-wider">
                Chọn kích cỡ
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {sizes.map((sz, idx) => {
                  const isAvailable = sz.isAvailable ?? true;
                  const szPrice =
                    sz.price !== undefined && sz.price !== null
                      ? formatMoneyVnd(Number(sz.price))
                      : '';
                  const active = idx === selectedSizeIdx;
                  return (
                    <button
                      type="button"
                      key={sz.id || idx}
                      disabled={!isAvailable}
                      onClick={() => isAvailable && setSelectedSizeIdx(idx)}
                      className={`px-3.5 py-2.5 rounded-2xl text-left transition-all border ${
                        !isAvailable
                          ? 'bg-[#F3ECE1]/50 text-[#B8ABA0] border-transparent line-through cursor-not-allowed'
                          : active
                          ? 'bg-[#3D291D] text-[#C6A15B] border-[#3D291D] shadow-md'
                          : 'bg-white text-[#2C1E16] border-[#E5DBCB] hover:border-[#C6A15B]'
                      }`}
                    >
                      <div className="text-xs font-extrabold">
                        {sz.sizeName || sz.name}
                      </div>
                      {szPrice && (
                        <div
                          className={`text-[11px] font-semibold mt-0.5 ${
                            active ? 'text-[#FDFBF7]/80' : 'text-[#7A6250]'
                          }`}
                        >
                          {szPrice}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {(loadingToppings || toppingsFailed || toppingOptions.length > 0) && (
            <section aria-label="Topping">
              <div className="mb-1 flex items-baseline justify-between gap-2">
                <h4 className="font-serif text-base font-semibold text-[#38271c]">Thêm topping</h4>
                {toppingUnitPrice > 0 && <span className="text-xs font-semibold text-[#81502e]">+{formatMoneyVnd(toppingUnitPrice)}/ly</span>}
              </div>
              {loadingToppings && !toppingOptions.length && <LoadingState variant="inline" message="Đang tải topping…" />}
              {toppingsFailed && <p role="status" className="text-xs text-[#81502e]">Chưa cập nhật được topping.{' '}
                <button type="button" onClick={retryToppings} className="font-semibold underline">Thử lại</button>
              </p>}
              <CustomerToppingList toppings={toppingOptions} quantities={selectedToppingMap}
                onQuantityChange={(id, value) => setSelectedToppingMap((previous) => ({ ...previous, [id]: value }))} />
            </section>
          )}


          <div>
            <label className="block text-[11px] font-extrabold text-[#7A6250] mb-2 uppercase tracking-wider">
              Ghi chú pha chế
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={notePlaceholder}
              className="w-full bg-white border border-[#E5DBCB] rounded-2xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/30 focus:border-[#9C7649] placeholder:text-[#A89B90] font-medium text-[#1C140E]"
            />
          </div>

          <div className="flex items-center justify-between bg-white border border-[#EADFCF] p-2.5 rounded-2xl">
            <span className="text-sm font-extrabold text-[#1C140E] ml-2">
              Số lượng ly
            </span>
            <div className="flex items-center bg-[#FAF6EE] rounded-xl p-1">
              <button
                type="button"
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="w-8 h-8 flex items-center justify-center text-[#1C140E] hover:bg-white rounded-lg transition-colors"
              >
                <Minus size={16} />
              </button>
              <QuantityInput value={quantity} onChange={setQuantity} max={stockLimit} disabled={stockLimit === 0} />
              <button
                type="button"
                onClick={() => setQuantity(quantity + 1)}
                disabled={stockLimit != null && quantity >= stockLimit}
                className="w-8 h-8 flex items-center justify-center text-[#1C140E] hover:bg-white rounded-lg transition-colors"
              >
                <Plus size={16} />
              </button>
            </div>
          </div>
        </div>

        <div className="p-4 sm:p-5 bg-white border-t border-[#EADFCF] shrink-0">
          {stockLimit != null && <p className="mb-2 text-center text-xs font-semibold text-[#87532e]">
            {stockLimit === 0 ? outOfStockLabel : `Còn ${stockLimit} phần có thể đặt`}
          </p>}
          <motion.button
            type="button"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleAdd}
            disabled={!canAdd}
            className="w-full bg-[#3D291D] text-[#C6A15B] py-3.5 rounded-2xl font-extrabold text-base hover:bg-[#2A1B12] transition-colors shadow-lg shadow-[#3D291D]/20 flex justify-center items-center gap-2"
          >
            Thêm vào giỏ • {formatMoneyVnd((singleCupTotal * quantity))}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};
