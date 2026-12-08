import CatalogCover from '../components/CatalogCover';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Coffee } from 'lucide-react';
import { CoffeePageLoading } from '../../../components/CoffeePour';
import { publicProductApi } from '../../../api/public/publicProductApi';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { useLiveRefresh } from '../../../api/useLiveRefresh';
import { getComboId, getComboPhotos } from '../components/CustomerComboCard';
import MenuCategoryGallery, { MenuCategoryDetail } from '../components/MenuCategoryGallery';
import MenuCategorySuggestions from '../components/MenuCategorySuggestions';
import MenuComboLoop from '../components/MenuComboLoop';
import { CatalogSuggestions } from '../components/CatalogSuggestions';
import { cacheCategoryCatalog, categoriesFor, getCachedCategoryCatalog, groupMenuProducts, MENU_CATEGORY_LIST_PATH, unwrapCatalogList } from '../components/catalogProducts';
import { getCatalogImage, getCategoryDetailImageKey, getCategoryImageKey, getDetailImageKey, getMenuAnchor, isCatalogClick, rememberMenuAnchor, transitionCatalogImage } from '../components/catalogMotion';
import '../components/customerExperience.css';

let cachedCatalog;
const sizeName = (size) => size?.sizeName ?? size?.name ?? '';
const normalizeSearch = (value) =>
  String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

export default function CustomerMenuPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const [catalog, setCatalog] = useState(() => {
    const cachedCategories = getCachedCategoryCatalog();
    return cachedCategories ? { ...cachedCatalog, ...cachedCategories } : cachedCatalog;
  });
  const [loading, setLoading] = useState(!catalog);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [stockRefresh, setStockRefresh] = useState(0);
  useLiveRefresh(() => setStockRefresh((value) => value + 1), { intervalMs: 20000 });
  const savedAnchor = getMenuAnchor(location.key);

  useEffect(() => {
    const { catalogTransition, catalogCompact } = document.documentElement.dataset;
    if (savedAnchor && catalogTransition !== 'category-back' && !catalogCompact) {
      const frame = requestAnimationFrame(() => {
        const rail = getCatalogImage(savedAnchor.imageKey)?.closest('[data-catalog-rail]');
        if (rail) rail.scrollLeft = savedAnchor.railScroll;
        window.scrollTo({ top: savedAnchor.scrollY, behavior: 'instant' });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [savedAnchor]);

  useEffect(() => {
    let alive = true;
    Promise.all([
      publicProductApi.getAllProducts(false),
      publicProductApi.getMenuCategories().catch(() => []),
      publicProductApi.getTopRatedProducts(5).catch(() => []),
      publicProductApi.getActiveCombos().catch(() => []),
    ]).then(([products, categories, popular, combos]) => {
      if (!alive) return;
      cachedCatalog = {
        products: unwrapCatalogList(products),
        categories: unwrapCatalogList(categories),
        popular: unwrapCatalogList(popular),
        combos: unwrapCatalogList(combos),
      };
      cacheCategoryCatalog(cachedCatalog);
      setCatalog(cachedCatalog);
      setError('');
    }).catch((err) => {
      if (alive) setError(getApiErrorMessage(err, 'Chưa tải được thực đơn.'));
    }).finally(() => {
      if (alive) setLoading(false);
    });
    return () => { alive = false; };
  }, [attempt, stockRefresh]);

  const popular = catalog?.popular ?? [];
  const combos = catalog?.combos ?? [];
  const search = params.get('q') || '';
  const category = params.get('category');
  const categoryGroups = useMemo(() => groupMenuProducts(catalog?.products ?? [], catalog?.categories), [catalog]);
  const searchText = normalizeSearch(search);
  const hasHighlights = popular.length > 0 || combos.length > 0;
  const showHighlights = hasHighlights && !searchText;
  const selectedGroup = categoryGroups.find((group) => group.id === category);
  const selectedGroupId = selectedGroup?.id;
  const waitingForCatalog = loading && !catalog;
  const visibleGroups = searchText ? categoryGroups.filter((group) =>
    normalizeSearch(group.name).includes(searchText) ||
    group.products.some((product) => normalizeSearch(product.name).includes(searchText))) : categoryGroups;

  useEffect(() => {
    if (selectedGroupId) document.getElementById('menu-category-title')?.focus({ preventScroll: true });
  }, [selectedGroupId]);

  useLayoutEffect(() => {
    if (waitingForCatalog || selectedGroupId || location.hash !== '#menu-products-title') return;
    const showCategories = () => {
      const heading = document.getElementById('menu-products-title');
      heading?.scrollIntoView({ block: 'start', behavior: 'instant' });
      heading?.focus({ preventScroll: true });
    };
    if (document.documentElement.dataset.catalogTransition?.endsWith('back')) {
      showCategories();
      return;
    }
    const frame = requestAnimationFrame(showCategories);
    return () => cancelAnimationFrame(frame);
  }, [waitingForCatalog, selectedGroupId, location.hash, location.key]);

  const updateSearch = (value) => {
    if (value === search) return;
    setParams(value ? { q: value } : {}, { replace: true });
  };

  const categoryUrl = (id) => `/menu?category=${encodeURIComponent(id)}`;
  const openCategory = (event, { id }) => {
    if (!isCatalogClick(event)) return;
    event.preventDefault();
    const imageKey = getCategoryImageKey(id);
    if (!selectedGroup) {
      rememberMenuAnchor(location.key, { imageKey, scrollY: window.scrollY });
    }
    transitionCatalogImage({
      source: getCatalogImage(imageKey), targetKey: getCategoryDetailImageKey(id), direction: 'category-open', compact: true,
      navigate: () => navigate(categoryUrl(id), { replace: Boolean(selectedGroup) }),
    });
  };

  const closeCategory = () => {
    transitionCatalogImage({
      source: getCatalogImage(getCategoryDetailImageKey(category)),
      targetKey: getCategoryImageKey(category), scrollY: null,
      direction: 'category-back', revealTarget: true, compact: true,
      navigate: () => navigate(MENU_CATEGORY_LIST_PATH, { replace: true, state: { returnedToTiles: true } }),
    });
  };

  const openProduct = (event, to, imageKey, item, size, isCombo = false) => {
    if (!isCatalogClick(event)) return;
    event.preventDefault();
    const source = getCatalogImage(imageKey);
    const anchor = {
      imageKey, scrollY: window.scrollY,
      railScroll: source?.closest('[data-catalog-rail]')?.scrollLeft ?? 0,
    };
    rememberMenuAnchor(location.key, anchor);
    const preview = {
      id: isCombo ? getComboId(item) : item.id,
      slug: item.slug,
      isCombo, name: item.name, imageUrl: isCombo ? getComboPhotos(item)[0] : size?.imageUrl || item.imageUrl,
      availableQuantity: item.availableQuantity,
      price: size?.price ?? item.price, size: sizeName(size),
      categories: categoriesFor(item), description: item.description,
    };
    transitionCatalogImage({
      source, targetKey: getDetailImageKey(preview.id, isCombo), direction: 'open', compact: true,
      navigate: () => navigate(to, { state: { preview } }),
    });
  };

  if (waitingForCatalog) return <CoffeePageLoading message="Đang tải thực đơn…" />;

  if (selectedGroup) {
    return <div className="coffee-customer-page coffee-category-page coffee-public-menu">
      <MenuCategoryDetail key={selectedGroup.id} group={selectedGroup} onBack={closeCategory} onOpenProduct={openProduct}>
        <MenuCategorySuggestions groups={categoryGroups} activeId={selectedGroup.id} categoryUrl={categoryUrl}
          onOpenCategory={openCategory} />
      </MenuCategoryDetail>
    </div>;
  }

  return (
    <div className="coffee-customer-page coffee-page-arrival coffee-public-menu">
      <div className="coffee-menu-content">
        <div className="coffee-customer-frame coffee-menu-content">
          <CatalogCover title="Thực đơn" search={search} onSearch={updateSearch} />
          {showHighlights && (
            <aside className="coffee-menu-rail" aria-label="Gợi ý trong thực đơn">
              {combos.length > 0 && <MenuComboLoop combos={combos} onOpen={openProduct} />}
              {popular.length > 0 && <CatalogSuggestions title="Được yêu thích" items={popular}
                imagePrefix="menu-popular" featured onOpen={openProduct} />}
            </aside>
          )}
        </div>
        <section className="coffee-menu-category-results" aria-labelledby="menu-products-title">
          <div className="coffee-customer-frame">
            <h2 id="menu-products-title" tabIndex={-1} className="coffee-customer-heading">
              {searchText ? 'Danh mục phù hợp' : 'Danh mục thực đơn'}
            </h2>

            {error && (
              <div className="coffee-customer-surface mb-4 flex flex-wrap items-center justify-between gap-3 p-4 text-sm" role="alert">
                <span>{error}</span>
                <button type="button" className="coffee-customer-pill" disabled={loading}
                  onClick={() => { setLoading(true); setAttempt((value) => value + 1); }}>Tải lại</button>
              </div>
            )}

            {!loading && !error && !visibleGroups.length && (
              <div className="coffee-customer-surface flex flex-col items-center gap-2 p-8 text-center">
                <Coffee size={24} className="text-[#87532e]" aria-hidden="true" />
                <p className="text-sm text-[#6d574a]">{searchText ? 'Chưa tìm thấy danh mục hoặc món phù hợp.' : 'Thực đơn chưa có danh mục.'}</p>
                {search && <button type="button" className="coffee-customer-pill mt-1"
                  onClick={() => updateSearch('')}>Xóa tìm kiếm</button>}
              </div>
            )}
          </div>
          {visibleGroups.length > 0 && <div className="coffee-customer-frame">
            <MenuCategoryGallery groups={visibleGroups} categoryUrl={categoryUrl}
              onOpenCategory={openCategory} assemble={!savedAnchor && !location.state?.returnedToTiles} />
          </div>}
        </section>
      </div>
    </div>
  );
}
