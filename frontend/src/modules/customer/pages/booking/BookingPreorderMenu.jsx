import { Search } from 'lucide-react';
import { useState } from 'react';
import OrderMenu from '../order/shared/OrderMenu';
import { TakeawayComboModal } from '../order/takeaway/TakeawayComboModal';

export default function BookingPreorderMenu({ model }) {
  const { addPreorderCombo, openCustomizeProductModal, searchKeyword, setSearchKeyword, wantPreorder } = model;
  const [combo, setCombo] = useState(null);
  if (!wantPreorder) return null;

  return (
    <section className="space-y-4">
      <label className="coffee-menu-search block">
        <span className="sr-only">Tìm món đặt trước</span>
        <Search size={18} aria-hidden="true" className="coffee-menu-search-icon" />
        <input type="search" placeholder="Tìm món đặt trước" value={searchKeyword} onChange={(event) => setSearchKeyword(event.target.value)} />
      </label>
      <OrderMenu search={searchKeyword} onClearSearch={() => setSearchKeyword('')} onSelectCombo={setCombo} onSelectProduct={(product, sizeIndex) => {
          const sizes = product.sizes || product.productSizes || product.variants || product.sizesList || [];
          openCustomizeProductModal(product, sizes[sizeIndex] ?? null, 'CREATE');
        }} />
      {combo && <TakeawayComboModal combo={combo} onClose={() => setCombo(null)} onAddToCart={addPreorderCombo} />}
    </section>
  );
}
