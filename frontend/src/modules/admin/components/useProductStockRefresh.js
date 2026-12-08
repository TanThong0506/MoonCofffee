import { adminProductApi } from '../../../api/admin/adminProductApi';
import { useLiveRefresh } from '../../../api/useLiveRefresh';

export function useProductStockRefresh(enabled, products, setProducts) {
  useLiveRefresh(async () => {
    try {
      const before = new Map(products.map((product) => [product.id, product.stockQuantity]));
      const response = await adminProductApi.getAll();
      const entries = response?.data ?? response;
      if (!Array.isArray(entries)) return;
      const quantities = new Map(entries.map((product) => [product.id, product.stockQuantity]));
      setProducts((current) => {
        const updated = current.map((product) => {
          const quantity = quantities.get(product.id);
          return quantity == null || product.stockQuantity === quantity || product.stockQuantity !== before.get(product.id)
            ? product : { ...product, stockQuantity: quantity };
        });
        return updated.some((product, index) => product !== current[index]) ? updated : current;
      });
    } catch {
      // Keep the last successfully loaded quantities on transient network errors.
    }
  }, { enabled, intervalMs: 20000 });
}
