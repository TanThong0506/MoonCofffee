export const unwrapCatalog = (response) => response?.result ?? response?.data?.data ?? response?.data ?? response;

export function productDetailPath(product, isCombo = false) {
  const reference = product.slug || (isCombo ? product.comboId ?? product.id : product.id);
  return `/product/${encodeURIComponent(reference)}${isCombo ? '?type=combo' : ''}`;
}

export function matchesProductReference(product, reference, isCombo = false) {
  if (!product) return false;
  const id = isCombo ? product.comboId ?? product.id : product.id;
  const separator = reference.lastIndexOf('--');
  return String(id) === reference || product.slug === reference
    || (separator > 0 && product.slug?.endsWith(reference.slice(separator)));
}

let categoryCatalog;

export function getCachedCategoryCatalog() {
  return categoryCatalog;
}

export function cacheCategoryCatalog({ products, categories }) {
  categoryCatalog = { products, categories };
  return categoryCatalog;
}

export function unwrapCatalogList(response) {
  const payload = unwrapCatalog(response);
  return Array.isArray(payload) ? payload : [];
}

export const categoriesFor = (product) =>
  (Array.isArray(product.categories) && product.categories.length ? product.categories : [product.category]).filter(Boolean);

const uncategorized = { id: 'other', name: 'Món khác' };

export function groupMenuProducts(products, categories = []) {
  const groups = new Map(categories.filter((category) => category?.id != null && category.name)
    .map((category) => [String(category.id), { ...category, id: String(category.id), products: [] }]));
  for (const product of products) {
    const categories = categoriesFor(product).filter((category) => category.id != null && category.name);
    const byId = new Map((categories.length ? categories : [uncategorized])
      .map((category) => [String(category.id), category]));
    for (const [id, category] of byId) {
      if (!groups.has(id)) groups.set(id, { ...category, id, products: [] });
      groups.get(id).products.push(product);
    }
  }
  return [...groups.values()];
}
export const MENU_CATEGORY_LIST_PATH = '/menu#menu-products-title';

