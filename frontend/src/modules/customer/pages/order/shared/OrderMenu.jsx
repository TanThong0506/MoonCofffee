import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import LoadingState from '../../../../../components/LoadingState';
import MediaImage from '../../../../../components/MediaImage';
import { publicProductApi } from '../../../../../api/public/publicProductApi';
import { getApiErrorMessage } from '../../../../../api/apiErrors';
import { useLiveRefresh } from '../../../../../api/useLiveRefresh';
import { catalogPrice, getComboId } from '../../../components/CustomerComboCard';
import { groupMenuProducts, unwrapCatalogList } from '../../../components/catalogProducts';
import { getCatalogImage, getMenuAnchor, isCatalogClick, rememberMenuAnchor, transitionCatalogImage } from '../../../components/catalogMotion';
import MenuCategorySuggestions from '../../../components/MenuCategorySuggestions';
import MenuCategoryGallery from '../../../components/MenuCategoryGallery';
import { availableQuantity, comboUnavailableLabel, outOfStockLabel } from '../../../../../utils/catalogStock';
import './orderCatalog.css';

const comboCategoryId = 'combos';
const normalizeSearch = (value) =>
  String(value ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

function getCatalogScrollContainer(ref) {
  const pane = ref?.current;
  return pane && getComputedStyle(pane).overflowY === 'auto' ? pane : null;
}

export function buildOrderCatalog(products, categories, combos) {
  const dishes = products.filter((product) => product.isVisible !== false && !product.isCombo);
  const bundles = combos.filter((combo) => combo.isVisible !== false);
  const groups = groupMenuProducts(dishes, categories);
  if (bundles.length) {
    groups.unshift({
      id: comboCategoryId,
      name: 'Combo ưu đãi',
      imageUrl: bundles.find((bundle) => bundle.imageUrl?.trim())?.imageUrl,
      products: bundles,
      isCombo: true,
    });
  }
  return groups;
}

function useOrderCatalog(attempt, includeCombos) {
  const [catalog, setCatalog] = useState({ groups: [], attempt: -1, error: '' });
  const [stockRefresh, setStockRefresh] = useState(0);
  useLiveRefresh(() => setStockRefresh((value) => value + 1), { intervalMs: 20000 });

  useEffect(() => {
    let active = true;
    Promise.allSettled([
      publicProductApi.getAllProducts(false),
      publicProductApi.getMenuCategories(),
      includeCombos ? publicProductApi.getActiveCombos() : Promise.resolve([]),
    ]).then(([products, categories, combos]) => {
      if (!active) return;
      const groups = buildOrderCatalog(unwrapCatalogList(products.value), unwrapCatalogList(categories.value), unwrapCatalogList(combos.value));
      const failed = [products, combos].find((result) => result.status === 'rejected');
      setCatalog((previous) => ({
        groups: failed && previous.attempt === attempt ? previous.groups : groups,
        attempt,
        error: failed ? getApiErrorMessage(failed.reason, 'Chưa tải đủ thực đơn. Vui lòng thử lại.') : '',
      }));
    });

    return () => { active = false; };
  }, [attempt, includeCombos, stockRefresh]);

  return { ...catalog, loading: catalog.attempt !== attempt };
}

const photoKey = (id) => 'order-category-' + id;
const detailPhotoKey = (id) => photoKey(id) + '-detail';

function CategoryPhoto({ group, className, loading }) {
  return <MediaImage src={group.imageUrl} fallback={group.products.find((product) => product.imageUrl)?.imageUrl}
    alt="" deliveryWidth={960} className={className} loading={loading} data-catalog-image={detailPhotoKey(group.id)} />;
}

function OrderCatalogItem({ item, disabled, onSelectProduct, onSelectCombo, canSelectCombo, index, showCategory, productOpensDialog }) {
  const { product, group } = item;
  const sizes = product.sizes ?? product.productSizes ?? product.variants ?? [];
  const sizeIndex = sizes.findIndex((size) => size.isAvailable !== false);
  const size = sizes[sizeIndex];
  const noStock = availableQuantity(product) === 0;
  const soldOut = noStock || product.isAvailable === false || (group.isCombo
    ? canSelectCombo?.(product) === false : sizes.length > 0 && sizeIndex < 0);
  const photo = group.isCombo ? product.imageUrl : size?.imageUrl || product.imageUrl;

  return (
    <li style={{ '--order-index': Math.min(index, 7) }}>
      <button type="button" className="coffee-order-item" disabled={disabled || soldOut}
        aria-haspopup={!group.isCombo && productOpensDialog ? 'dialog' : undefined}
        onClick={() => group.isCombo ? onSelectCombo(product) : onSelectProduct(product, Math.max(0, sizeIndex))}>
        <MediaImage src={photo} fallback={product.imageUrl} alt="" deliveryWidth={240} className="coffee-order-item-photo" />
        <span className="coffee-order-item-copy">
          <span className="coffee-order-item-line">
            <strong>{product.name}</strong>
            <span className="coffee-order-item-leader" aria-hidden="true" />
            <span className="coffee-order-item-price">{catalogPrice(group.isCombo ? product.price : size?.price ?? product.price)}</span>
          </span>
          {showCategory && <small>{group.name}</small>}
          {soldOut && <small>{group.isCombo ? comboUnavailableLabel : noStock ? outOfStockLabel : 'Hết món'}</small>}
        </span>
      </button>
    </li>
  );
}

function retractDishes(dishList) {
  const rows = [...dishList.querySelectorAll('.coffee-order-items > li')].filter((row) => {
    const { top, bottom } = row.getBoundingClientRect();
    return bottom > 0 && top < window.innerHeight;
  });
  const visible = rows.length ? rows.reverse().slice(0, 8) : [dishList];

  return visible.map((row, index) => {
    const { opacity, transform } = getComputedStyle(row);
    return row.animate([
      { opacity, transform },
      { opacity: 0, transform: 'translate(.45rem, -1rem) scale(.98)' },
    ], {
      duration: 170, delay: Math.min(index, 4) * 16,
      easing: 'cubic-bezier(.32,.08,.72,.56)', fill: 'both',
    });
  });
}

export default function OrderMenu(props) {
  const [attempt, setAttempt] = useState(0);
  const catalog = useOrderCatalog(attempt, Boolean(props.onSelectCombo));
  return <OrderCatalog {...props} {...catalog} onRetry={() => setAttempt((value) => value + 1)} />;
}

export function OrderCatalog({
  groups, loading, error, onRetry, search, onClearSearch, disabled, onSelectProduct, onSelectCombo,
  canSelectCombo, productOpensDialog, suggestionsTitle, scrollContainerRef,
}) {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const section = useRef(null);
  const title = useRef(null);
  const items = useRef(null);
  const closingAnimations = useRef(null);
  const category = params.get('category');
  const group = groups.find((entry) => entry.id === category);
  const keyword = normalizeSearch(search);

  const visibleItems = [];
  const seen = new Set();
  if (group || keyword) {
    for (const entry of group ? [group] : groups) {
      const matchesCategory = normalizeSearch(entry.name).includes(keyword);
      for (const product of entry.products) {
        const key = entry.isCombo ? 'combo-' + getComboId(product) : 'product-' + product.id;
        if (seen.has(key) || (!matchesCategory && !normalizeSearch(product.name).includes(keyword))) continue;
        seen.add(key);
        visibleItems.push({ key, product, group: entry });
      }
    }
  }

  const categoryUrl = (id) => {
    const query = new URLSearchParams(params);
    if (id) query.set('category', id);
    else query.delete('category');
    const searchString = query.toString();
    return { pathname: location.pathname, search: searchString ? '?' + searchString : '', hash: location.hash };
  };

  const menuTop = () => Math.max(0, window.scrollY + (section.current?.getBoundingClientRect().top ?? 0) - 80);

  const openCategory = (event, entry) => {
    if (!isCatalogClick(event)) return;
    event.preventDefault();
    if (closingAnimations.current) return;
    const imageKey = photoKey(entry.id);
    const scrollContainer = getCatalogScrollContainer(scrollContainerRef);
    let state = { ...location.state, categoryPhotoEntered: true };
    if (!group) {
      const scrollY = scrollContainer?.scrollTop ?? window.scrollY;
      const anchor = { scrollY, withinPane: Boolean(scrollContainer) };
      rememberMenuAnchor(location.key, { ...anchor, imageKey });
      state = { ...state, returnToOrder: anchor };
    }
    transitionCatalogImage({
      source: getCatalogImage(imageKey), targetKey: detailPhotoKey(entry.id),
      direction: entry.isCombo ? 'order-combo-open' : 'order-category-open',
      scrollY: scrollContainer ? 0 : menuTop(), scrollContainer,
      navigate: () => {
        if (group) onClearSearch?.();
        navigate(categoryUrl(entry.id), { replace: Boolean(group), state });
      },
    });
  };

  const closeCategory = async () => {
    if (closingAnimations.current) return;
    const returnToOrder = location.state?.returnToOrder;
    const scrollContainer = getCatalogScrollContainer(scrollContainerRef);
    const restorePosition = returnToOrder && Boolean(returnToOrder.withinPane) === Boolean(scrollContainer);
    const imageKey = photoKey(group.id);
    const source = getCatalogImage(detailPhotoKey(group.id));
    const dishList = items.current;
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && dishList?.animate) {
      dishList.inert = true;
      const animations = retractDishes(dishList);
      closingAnimations.current = animations;
      try {
        await Promise.all(animations.map((animation) => animation.finished));
      } catch {
        animations.forEach((animation) => animation.cancel());
        if (closingAnimations.current === animations) closingAnimations.current = null;
        dishList.inert = false;
        return;
      }
      dishList.style.visibility = 'hidden';
    }
    transitionCatalogImage({
      source, targetKey: imageKey,
      direction: group.isCombo ? 'order-combo-back' : 'order-category-back',
      scrollY: restorePosition ? returnToOrder.scrollY : scrollContainer ? 0 : menuTop(),
      scrollContainer, revealTarget: true,
      navigate: () => {
        onClearSearch?.();
        navigate(categoryUrl(null), {
          replace: true,
          state: { ...location.state, returnToOrder: null, categoryPhotoEntered: false, returnedToTiles: true },
        });
      },
    });
  };

  useEffect(() => () => {
    closingAnimations.current?.forEach((animation) => animation.cancel());
    closingAnimations.current = null;
  }, [group?.id]);

  useEffect(() => {
    const scrollContainer = getCatalogScrollContainer(scrollContainerRef);
    if (group?.id) {
      title.current?.focus({ preventScroll: true });
      if (!location.state?.returnToOrder) {
        if (scrollContainer) scrollContainer.scrollTo({ top: 0, behavior: 'instant' });
        else section.current?.scrollIntoView();
      }
      return;
    }
    const anchor = getMenuAnchor(location.key);
    if (!anchor) return;
    if (Boolean(anchor.withinPane) === Boolean(scrollContainer)
        && !document.documentElement.dataset.catalogTransition?.endsWith('-back')) {
      (scrollContainer ?? window).scrollTo({ top: anchor.scrollY, behavior: 'instant' });
    }
    getCatalogImage(anchor.imageKey)?.closest('a')?.focus({ preventScroll: true });
  }, [group?.id, location.key, location.state?.returnToOrder, scrollContainerRef]);

  return (
    <section ref={section} className="coffee-order-catalog" data-view={group ? 'category' : keyword ? 'products' : 'categories'}
      aria-labelledby="order-menu-title" aria-busy={loading}>
      {group ? (
        <header className="coffee-order-category-heading" data-photo-entry={!location.state?.categoryPhotoEntered}>
          <div className="coffee-order-category-copy">
            <button type="button" className="coffee-order-back" aria-label="Quay lại tất cả danh mục" onClick={closeCategory}>
              <ChevronLeft size={25} aria-hidden="true" />
            </button>
            <h2 ref={title} id="order-menu-title" tabIndex={-1} className="coffee-customer-heading">{group.name}</h2>
            {group.description?.trim() && <p>{group.description}</p>}
          </div>
          <CategoryPhoto group={group} className="coffee-order-category-preview" loading="eager" />
        </header>
      ) : <h2 id="order-menu-title" className="coffee-customer-heading">{keyword ? 'Kết quả tìm món' : 'Danh mục thực đơn'}</h2>}

      {error && <div className="coffee-order-catalog-error" role="alert">
        <span>{error}</span>
        <button type="button" className="coffee-customer-pill" disabled={loading}
          onClick={onRetry}>Thử lại</button>
      </div>}
      {loading ? <LoadingState message="Đang tải thực đơn…" /> : group || keyword ? (
        <div ref={items} className="coffee-order-dishes" key={group?.id ?? 'search'}>
          {visibleItems.length ? (
            <ul className="coffee-order-items">
              {visibleItems.map((item, index) => (
                <OrderCatalogItem key={item.key} item={item} index={index} canSelectCombo={canSelectCombo}
                  showCategory={!group} disabled={disabled} onSelectProduct={onSelectProduct} onSelectCombo={onSelectCombo}
                  productOpensDialog={productOpensDialog} />
              ))}
            </ul>
          ) : <p className="coffee-order-empty">{keyword ? 'Không tìm thấy món phù hợp.' : 'Danh mục này chưa có món.'}</p>}
        </div>
      ) : groups.length ? (
        <MenuCategoryGallery groups={groups} categoryUrl={categoryUrl} onOpenCategory={openCategory}
          imageKey={photoKey} assemble={!getMenuAnchor(location.key) && !location.state?.returnedToTiles} />
      ) : !error && <p className="coffee-order-empty">Thực đơn chưa có danh mục.</p>}
      {keyword && <button type="button" onClick={onClearSearch} className="coffee-customer-pill">Xóa kết quả tìm kiếm</button>}
      {group && !loading && <MenuCategorySuggestions groups={groups} activeId={group.id} categoryUrl={categoryUrl}
        imageKey={photoKey} onOpenCategory={openCategory} heading="h3" title={suggestionsTitle} />}
    </section>
  );
}
