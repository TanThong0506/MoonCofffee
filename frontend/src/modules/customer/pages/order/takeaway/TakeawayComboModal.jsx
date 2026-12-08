import QuantityInput from '../../../../../components/QuantityInput';
import { availableQuantity, comboUnavailableLabel } from '../../../../../utils/catalogStock';
import { formatVND as formatMoneyVnd } from '../../../../../utils/money';
import MediaImage from '../../../../../components/MediaImage';
import { useId, useRef, useState } from 'react';
import { DEFAULT_PRODUCT_IMAGE } from '../shared/orderUtils';
import { motion, useReducedMotion } from 'framer-motion';
import { X, Ticket, Minus, Plus } from 'lucide-react';
import { catalogPrice } from '../../../components/CustomerComboCard';

export const TakeawayComboModal = ({ combo, onClose, onAddToCart }) => {
  const modalImgRef = useRef(null);
  const title = useId();
  const reducedMotion = useReducedMotion();
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');

  if (!combo) return null;

  const targetComboId = combo.comboId || combo.id;
  const origPrice = Number(combo.originalPrice || 0);
  const salePrice = Number(combo.price || 0);
  const savedPerCombo = Math.max(0, origPrice - salePrice);
  const hasDiscount = origPrice > salePrice;
  const comboItems = Array.isArray(combo.comboItems) ? combo.comboItems : [];
  const currentImage =
    combo.imageUrl && combo.imageUrl.trim() !== ''
      ? combo.imageUrl
      : DEFAULT_PRODUCT_IMAGE;

  const stockLimit = availableQuantity(combo);
  const canAdd = combo.isAvailable !== false && quantity <= (stockLimit ?? Infinity);
  const handleAdd = () => {
    if (!canAdd) return;
    const sourceRect = modalImgRef.current?.getBoundingClientRect() || null;

    const added = onAddToCart(
      {
        isCombo: true,
        comboId: Number(targetComboId),
        productId: null,
        name: combo.name,
        sizeName: `Combo (${comboItems.length} món)`,
        price: salePrice,
        originalPrice: origPrice,
        allowVoucher: Boolean(combo.allowVoucher),
        comboItems,
        toppingUnitPrice: 0,
        toppings: [],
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
        role="dialog"
        aria-modal="true"
        aria-labelledby={title}
        initial={reducedMotion ? false : { y: 36, opacity: 0, scale: 0.96 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={reducedMotion ? { opacity: 0 } : { y: 24, opacity: 0, scale: 0.96 }}
        transition={{ type: 'spring', damping: 26, stiffness: 260 }}
        onClick={(e) => e.stopPropagation()}
        className="bg-[#fffcf7] border border-[#e5d7c6] rounded-t-3xl sm:rounded-3xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col max-h-[calc(100dvh-1rem-env(safe-area-inset-top))] sm:max-h-[90dvh] pb-[env(safe-area-inset-bottom)] sm:pb-0"
      >
        <div
          ref={modalImgRef}
          className="relative h-48 sm:h-52 bg-[#EADFCF] shrink-0 overflow-hidden"
        >
          <MediaImage
            src={currentImage}
            alt={combo.name}
            className="w-full h-full object-cover"
          />

          {hasDiscount && (
            <span className="absolute top-4 left-4 rounded-full bg-[#fcf1db] px-3 py-1 text-xs font-semibold text-[#4d2e1d] shadow-sm">
              Tiết kiệm {catalogPrice(savedPerCombo)}
            </span>
          )}

          <button
            type="button"
            aria-label="Đóng chi tiết combo"
            onClick={onClose}
            className="absolute top-4 right-4 bg-white/90 backdrop-blur-md rounded-full p-2 text-[#1C140E] hover:text-[#8C6239] shadow-md transition-transform hover:scale-105"
          >
            <X size={19} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                combo.allowVoucher
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-[#EADFCF]/70 text-[#5A4333]'
              }`}
            >
              <Ticket size={11} />
              {combo.allowVoucher
                ? 'Được áp kèm Voucher'
                : 'Không áp kèm Voucher khác'}
            </span>
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 id={title} className="break-words font-serif text-2xl leading-tight text-[#281a14]">
                {combo.name}
              </h3>
              {combo.description && (
                <p className="text-xs text-[#7A6250] mt-1 leading-relaxed">
                  {combo.description}
                </p>
              )}
            </div>

            <div className="text-right shrink-0">
              <span className="block text-[#8C6239] font-black text-xl">
                {formatMoneyVnd(salePrice)}
              </span>
              {hasDiscount && (
                <span className="block text-xs font-semibold text-[#A89B90] line-through">
                  {formatMoneyVnd(origPrice)}
                </span>
              )}
            </div>
          </div>

          {/* Thành phần bên trong Combo */}
          <div className="bg-white border border-[#EADFCF] rounded-2xl p-3.5 space-y-2.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#7A6250]">
              Trọn bộ thức uống trong Combo ({comboItems.length} món)
            </p>
            <div className="divide-y divide-[#F3ECE1]">
              {comboItems.map((ci, idx) => (
                <div
                  key={ci.id || idx}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MediaImage
                      src={ci.imageUrl || DEFAULT_PRODUCT_IMAGE}
                      alt={ci.productName}
                      className="w-9 h-9 rounded-lg object-cover border border-[#EADFCF] shrink-0"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#1C140E] truncate">
                        {ci.productName}
                      </p>
                      <p className="text-[10px] text-[#7A6250]">
                        {ci.sizeName ? `Size ${ci.sizeName}` : 'Size tiêu chuẩn'}
                      </p>
                    </div>
                  </div>

                  <span className="px-2.5 py-0.5 rounded-lg bg-[#FBF6EE] border border-[#E5DBCB] text-[#8C6239] text-xs font-black shrink-0">
                    x{ci.quantity || 1}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-extrabold text-[#7A6250] mb-1.5 uppercase tracking-wider">
              Ghi chú pha chế cho Combo
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="VD: Ít đá, để riêng đường..."
              className="w-full bg-white border border-[#E5DBCB] rounded-2xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C6A15B]/30 focus:border-[#9C7649] placeholder:text-[#A89B90] font-medium text-[#1C140E]"
            />
          </div>

          <div className="flex items-center justify-between bg-white border border-[#EADFCF] p-2.5 rounded-2xl">
            <span className="text-sm font-extrabold text-[#1C140E] ml-2">
              Số lượng gói Combo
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
            {stockLimit === 0 ? comboUnavailableLabel : `Còn ${stockLimit} combo có thể đặt`}
          </p>}
          <motion.button
            type="button"
            whileHover={{ scale: 1.01 }}
            whileTap={{ scale: 0.97 }}
            onClick={handleAdd}
            disabled={!canAdd}
            className="w-full bg-[#3D291D] text-[#C6A15B] py-3.5 rounded-2xl font-extrabold text-base hover:bg-[#2A1B12] transition-colors shadow-lg shadow-[#3D291D]/20 flex justify-center items-center gap-2"
          >
            Thêm combo vào giỏ · {catalogPrice(salePrice * quantity)}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
};
