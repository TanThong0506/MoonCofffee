import { useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { buildOrderCatalog, OrderCatalog } from '../../../customer/pages/order/shared/OrderMenu';
import { OrderDialog } from '../../../customer/pages/order/shared/OrderDialog';
import AdminProductConfig from './AdminProductConfig';
import './adminTableOrderMenu.css';

export default function AdminTableOrderMenu({ state, scrollContainerRef }) {
  const {
    products, combos, menuCategories, loading, loadErrors, loadCatalog, menuSearchTerm, setMenuSearchTerm,
    openProductConfig, addComboToCart, isComboSelectable, configProduct, setConfigProduct, submittingTableOrder,
  } = state;
  const groups = useMemo(() => buildOrderCatalog(products, menuCategories, combos), [products, menuCategories, combos]);
  const [params] = useSearchParams();
  const category = params.get('category');

  useEffect(() => {
    setConfigProduct(null);
  }, [category, setConfigProduct]);

  return (
    <div className="coffee-customer-theme staff-table-menu">
      <div className="staff-table-menu-search">
        <Search size={17} aria-hidden="true" />
        <input type="search" aria-label="Tìm món hoặc combo" placeholder="Tìm món hoặc combo"
          value={menuSearchTerm} onChange={(event) => setMenuSearchTerm(event.target.value)} />
      </div>
      <OrderCatalog groups={groups} loading={loading && !groups.length}
        error={loadErrors.catalog} onRetry={loadCatalog} search={menuSearchTerm} onClearSearch={() => setMenuSearchTerm('')}
        suggestionsTitle="Danh mục khác" disabled={submittingTableOrder} canSelectCombo={isComboSelectable}
        onSelectCombo={addComboToCart} onSelectProduct={openProductConfig} productOpensDialog
        scrollContainerRef={scrollContainerRef} />
      {configProduct && (
        <OrderDialog key={configProduct.id} title={configProduct.name}
          onClose={() => setConfigProduct(null)} className="staff-table-product-dialog">
          <AdminProductConfig state={state} standalone />
        </OrderDialog>
      )}
    </div>
  );
}
