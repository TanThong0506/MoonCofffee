import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ChevronLeft, Share2 } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import LoadingState from '../../../components/LoadingState';
import { CoffeePageLoading } from '../../../components/CoffeePour';
import MediaImage from '../../../components/MediaImage';
import { RatingStars } from '../../../components/RatingStars';
import { getApiErrorMessage } from '../../../api/apiErrors';
import { publicProductApi } from '../../../api/public/publicProductApi';
import { publicMenuApi } from '../../../api/public/publicMenuApi';
import { catalogPrice, getComboId, getComboPhotos } from '../components/CustomerComboCard';
import { getCatalogImage, getCategoryDetailImageKey, getCategoryImageKey, getDetailImageKey, getMenuAnchor, isCatalogClick, isCompactCatalog, rememberMenuAnchor, subscribeToCompactCatalog, transitionCatalogImage } from '../components/catalogMotion';
import { CatalogSuggestions } from '../components/CatalogSuggestions';
import MenuCategorySuggestions from '../components/MenuCategorySuggestions';
import CustomerToppingList from '../components/CustomerToppingList';
import { availableQuantity, comboUnavailableLabel, outOfStockLabel } from '../../../utils/catalogStock';
import { cacheCategoryCatalog, categoriesFor, getCachedCategoryCatalog, groupMenuProducts, matchesProductReference, MENU_CATEGORY_LIST_PATH, productDetailPath, unwrapCatalog, unwrapCatalogList } from '../components/catalogProducts';
import '../components/customerExperience.css';

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
const reviewStars = [5, 4, 3, 2, 1];
const reviewPreviewLimit = 5;
const categoryUrl = (id) => `/menu?category=${encodeURIComponent(id)}`;

function feedbackDate(value) {
  if (!value) return '';
  const [year, month, day, hour = 0, minute = 0, second = 0] = Array.isArray(value) ? value : [];
  const date = year ? new Date(year, month - 1, day, hour, minute, second) : new Date(value);
  return Number.isNaN(date.getTime()) ? '' : dateFormat.format(date);
}

function RelatedProducts({ product, catalog, onOpen }) {
  const categoryIds = new Set(categoriesFor(product).map(({ id }) => String(id)));
  const alternatives = catalog.filter((item) =>
    item.isAvailable !== false && item.isVisible !== false && !item.isCombo && String(item.id) !== String(product.id));
  const sameCategory = alternatives.filter((item) =>
    categoriesFor(item).some(({ id }) => categoryIds.has(String(id))));

  return <CatalogSuggestions title={sameCategory.length ? 'Món cùng danh mục' : 'Món khác trong thực đơn'}
    items={sameCategory.length ? sameCategory : alternatives.slice(0, 3)} imagePrefix="detail-related"
    onOpen={onOpen} />;
}

function Reviews({ product }) {
  const [expanded, setExpanded] = useState(false);
  const [selectedStar, setSelectedStar] = useState(null);
  const [contentHeight, setContentHeight] = useState(null);
  const contentRef = useRef(null);
  const reducedMotion = useReducedMotion();
  const compact = useSyncExternalStore(subscribeToCompactCatalog, isCompactCatalog);
  const animateHeight = !compact && !reducedMotion;
  const feedbacks = product.feedbacks ?? [];
  const reviews = Number(product.totalReviews ?? feedbacks.length);
  const visibleFeedbacks = expanded
    ? selectedStar === null ? feedbacks : feedbacks.filter((feedback) => Number(feedback.rating) === selectedStar)
    : feedbacks.slice(0, reviewPreviewLimit);

  useEffect(() => {
    if (!animateHeight || typeof ResizeObserver === 'undefined') return;
    const content = contentRef.current;
    const observer = new ResizeObserver(() => setContentHeight(content.offsetHeight));
    observer.observe(content);
    return () => observer.disconnect();
  }, [animateHeight]);

  return (
    <section aria-labelledby="product-review-title" className="mt-12 border-t border-[#e5d7c6] pt-7 sm:mt-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 id="product-review-title" className="coffee-customer-heading">Đánh giá</h2>
          {reviews > 0 && <p className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#87532e]">
            <RatingStars value={product.averageRating} />
            {Number(product.averageRating ?? 0).toFixed(1)} · {reviews} lượt
          </p>}
          {feedbacks.length > 0 && (
            <div className="mt-3">
              <button type="button" className="coffee-customer-pill" aria-expanded={expanded} aria-controls="product-review-list"
                onClick={() => {
                  if (expanded) setSelectedStar(null);
                  setExpanded(!expanded);
                }}>{expanded ? 'Thu gọn' : 'Xem tất cả'}</button>
            </div>
          )}
        </div>
        {reviews > 0 && product.ratingCounts && (
          <div className="grid w-full max-w-xs gap-1" aria-label="Số lượt theo mức sao">
            {reviewStars.map((star) => {
              const count = Number(product.ratingCounts[star] || 0);
              return <div key={star} className="grid grid-cols-[auto_1fr_1.75rem] items-center gap-2 text-xs text-[#6d574a]">
                <RatingStars value={star} size={12} />
                <span className="h-1.5 overflow-hidden rounded-full bg-[#e9dbca]" aria-hidden="true">
                  <span className="block h-full rounded-full bg-[#a36c42]" style={{ width: `${Math.min(100, count * 100 / reviews)}%` }} />
                </span>
                <span className="text-right tabular-nums">{count}</span>
              </div>;
            })}
          </div>
        )}
      </div>
      <motion.div id="product-review-list" className="overflow-hidden" initial={false}
        animate={{ height: animateHeight ? contentHeight ?? 'auto' : 'auto' }}
        transition={{ duration: animateHeight ? .32 : 0, ease: 'easeOut' }}>
        <div ref={contentRef} className="flow-root">
          {expanded && (
            <div role="group" aria-label="Lọc theo số sao" className="mt-4 flex flex-wrap gap-2 p-1">
              {[null, ...reviewStars].map((star) => (
                <button key={star ?? 'all'} type="button" aria-pressed={selectedStar === star} onClick={() => setSelectedStar(star)}
                  aria-label={star === null ? undefined : `Lọc đánh giá ${star} sao`}
                  className={`coffee-customer-pill ${selectedStar === star ? 'coffee-customer-primary' : ''}`}>
                  {star === null ? 'Tất cả' : <RatingStars value={star} size={12} className={selectedStar === star ? 'text-current' : undefined} />}
                </button>
              ))}
            </div>
          )}
          {visibleFeedbacks.length > 0 ? (
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {visibleFeedbacks.map((feedback, index) => (
                <article key={feedback.id ?? index} className="coffee-customer-surface p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <p className="font-semibold">{feedback.customerName || 'Khách hàng ẩn danh'}</p>
                    <RatingStars value={feedback.rating} size={14} />
                  </div>
                  <p className="mt-1 text-xs text-[#6d574a]">
                    {[feedbackDate(feedback.createdAt), feedback.sizeName].filter(Boolean).join(' · ')}
                  </p>
                  {feedback.content && <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-[#6d574a]">{feedback.content}</p>}
                  {feedback.imageUrl && <MediaImage src={feedback.imageUrl} alt="Ảnh khách hàng đánh giá" deliveryWidth={384}
                    className="mt-3 size-24 rounded-xl object-cover" />}
                </article>
              ))}
            </div>
          ) : (
            <p className="mt-3 text-sm text-[#6d574a]" role="status">
              {selectedStar === null ? 'Chưa có đánh giá cho món này.' : `Chưa có đánh giá ${selectedStar} sao.`}
            </p>
          )}
        </div>
      </motion.div>
    </section>
  );
}

export default function CustomerProductDetailPage() {
  const { reference } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const isCombo = params.get('type') === 'combo';
  const requestKey = `${isCombo ? 'combo' : 'product'}-${reference}`;
  const productReturn = getMenuAnchor(location.key)?.productReturn;
  const routePreview = location.state?.preview ?? productReturn?.preview;
  const preview = routePreview?.isCombo === isCombo && matchesProductReference(routePreview, reference, isCombo) ? routePreview : null;
  const [result, setResult] = useState(() => productReturn?.result ?? null);
  const [catalog, setCatalog] = useState(() => getCachedCategoryCatalog() ?? { products: [], categories: [] });
  const [sizeChoice, setSizeChoice] = useState(null);
  const [shareMessage, setShareMessage] = useState('');
  const canonicalNavigation = useRef(null);
  const loaded = result?.key === requestKey || result?.canonicalKey === requestKey;
  const error = loaded ? result.error : '';
  const product = loaded ? result.data : preview;
  const imageKey = getDetailImageKey((isCombo ? getComboId(product ?? {}) : product?.id) ?? reference, isCombo);
  const previewId = preview?.id;
  const canonicalSlug = loaded ? product?.slug : null;

  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      publicProductApi.getAllProducts(false),
      publicProductApi.getMenuCategories(),
    ]).then(([products, categories]) => {
      if (!alive || (products.status === 'rejected' && categories.status === 'rejected')) return;
      const previous = getCachedCategoryCatalog();
      setCatalog(cacheCategoryCatalog({
        products: products.status === 'fulfilled' ? unwrapCatalogList(products.value) : previous?.products ?? [],
        categories: categories.status === 'fulfilled' ? unwrapCatalogList(categories.value) : previous?.categories ?? [],
      }));
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (canonicalNavigation.current === requestKey) {
      canonicalNavigation.current = null;
      return;
    }
    let alive = true;
    const request = isCombo ? publicProductApi.getActiveCombos() : publicProductApi.getProductByReference(previewId ?? reference);
    request.then(async (response) => {
      if (!alive) return;
      const match = isCombo
        ? unwrapCatalogList(response).find((combo) => matchesProductReference(combo, reference, true))
        : unwrapCatalog(response);
      if (!match?.name) {
        setResult({ key: requestKey, error: isCombo ? 'Combo này hiện không có trong thực đơn.' : 'Món này hiện không có trong thực đơn.' });
        return;
      }
      const toppings = isCombo || Array.isArray(match.toppings)
        ? match.toppings
        : unwrapCatalogList(await publicMenuApi.getAvailableToppingsByProduct(match.id).catch(() => []));
      if (!alive) return;
      setSizeChoice(null);
      setShareMessage('');
      setResult({
        key: requestKey,
        canonicalKey: match.slug ? `${isCombo ? 'combo' : 'product'}-${match.slug}` : null,
        data: { ...match, toppings },
      });
    }).catch((err) => {
      if (alive) setResult({ key: requestKey, error: getApiErrorMessage(err, 'Chưa tải được chi tiết.') });
    });
    return () => { alive = false; };
  }, [isCombo, previewId, reference, requestKey]);

  useEffect(() => {
    if (!canonicalSlug || canonicalSlug === reference) return;
    canonicalNavigation.current = `${isCombo ? 'combo' : 'product'}-${canonicalSlug}`;
    navigate({
      pathname: `/product/${encodeURIComponent(canonicalSlug)}`,
      search: location.search,
      hash: location.hash,
    }, { replace: true, state: location.state });
  }, [canonicalSlug, isCombo, location.hash, location.search, location.state, navigate, reference]);

  const goBack = () => {
    transitionCatalogImage({
      source: getCatalogImage(imageKey),
      targetKey: category ? getCategoryImageKey(category.id) : null,
      scrollY: null, revealTarget: Boolean(category),
      direction: 'back', compact: true,
      navigate: () => navigate(MENU_CATEGORY_LIST_PATH, { replace: true, state: { returnedToTiles: true } }),
    });
  };

  const openRelated = (event, to, thumbnailKey, item) => {
    if (!isCatalogClick(event)) return;
    event.preventDefault();
    const preview = {
      id: item.id, slug: item.slug, isCombo: false, name: item.name, imageUrl: item.imageUrl,
      availableQuantity: item.availableQuantity,
      price: item.price, categories: categoriesFor(item), description: item.description,
    };
    transitionCatalogImage({
      source: getCatalogImage(thumbnailKey),
      targetKey: getDetailImageKey(item.id),
      direction: 'related', compact: true,
      navigate: () => {
        setShareMessage('');
        navigate(to, { state: { preview } });
      },
    });
  };

  const openCategory = (event, { id }, sourceKey = getCategoryImageKey(id)) => {
    if (!isCatalogClick(event)) return;
    event.preventDefault();
    const anchor = { imageKey: sourceKey, scrollY: window.scrollY };
    rememberMenuAnchor(location.key, { ...anchor, productReturn: { result: loaded ? result : null, preview } });
    transitionCatalogImage({
      source: getCatalogImage(sourceKey), targetKey: getCategoryDetailImageKey(id), direction: 'category-open', compact: true,
      navigate: () => navigate(categoryUrl(id)),
    });
  };

  const share = async () => {
    try {
      const url = new URL(productDetailPath(product, isCombo), window.location.origin).href;
      if (navigator.share) {
        await navigator.share({ title: product.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareMessage('Đã sao chép liên kết.');
    } catch (err) {
      if (err.name !== 'AbortError') setShareMessage('Chưa thể chia sẻ liên kết.');
    }
  };

  const sizes = product?.sizes ?? [];
  const selectedSize = sizes.find((size) => size === sizeChoice)
    ?? sizes.find((size) => size.sizeName === preview?.size && size.isAvailable !== false)
    ?? sizes.find((size) => size.isAvailable !== false);
  const options = product?.toppings ?? [];
  const unit = Number(selectedSize?.price ?? product?.price ?? 0);
  const saving = Number(product?.originalPrice ?? 0) - unit;
  const [comboCover, comboSecondary] = isCombo && product ? getComboPhotos(product) : [];
  const photo = isCombo ? comboCover || product?.imageUrl : selectedSize?.imageUrl || product?.imageUrl;
  const productCategories = product && !isCombo ? categoriesFor(product).filter(({ id, name }) => id != null && name) : [];
  const category = productCategories[0];
  const productCategoryIds = new Set(productCategories.map(({ id }) => String(id)));
  const categoryGroups = useMemo(() => groupMenuProducts(catalog.products, catalog.categories), [catalog]);
  const categorySuggestions = categoryGroups.filter(({ id }) => !productCategoryIds.has(id));
  const backButton = <button type="button" onClick={goBack} className="coffee-customer-pill coffee-customer-icon-button"
    aria-label="Quay lại tất cả danh mục">
    <ChevronLeft size={20} aria-hidden="true" />
  </button>;

  if (!product && !error) return <CoffeePageLoading message="Đang tải chi tiết món…" />;

  return (
    <div className="coffee-customer-page coffee-product-page coffee-page-arrival">
      <div className="coffee-customer-frame">
        {!product ? (
          <>
            <div className="mb-5">{backButton}</div>
            <div className="coffee-customer-surface grid min-h-60 place-items-center p-6 text-center">
              <p role="alert" className="text-[#6d574a]">{error}</p>
            </div>
          </>
        ) : (
          <>
            <section className="coffee-product-hero" aria-labelledby="product-title">
              <MediaImage src={photo} alt="" aria-hidden="true" deliveryWidth={192} className="coffee-product-atmosphere" />
              <div className="coffee-product-toolbar">
                {backButton}
                <button type="button" onClick={share} className="coffee-customer-pill">
                  <Share2 size={15} aria-hidden="true" /> Chia sẻ
                </button>
              </div>
              {shareMessage && <p role="status" className="text-right text-sm text-[#fae5c9]">{shareMessage}</p>}
              <div className="coffee-detail-grid">
                <div className="coffee-detail-photo-stage">
                  <MediaImage data-catalog-image={imageKey} src={photo} alt={product.name} deliveryWidth={720}
                    loading="eager" decoding="async" className="coffee-detail-photo" />
                  {comboSecondary && <MediaImage src={comboSecondary} alt="" deliveryWidth={384} className="coffee-detail-secondary" />}
                  {(selectedSize?.sizeName || (!loaded && preview?.size)) &&
                    <span className="coffee-detail-size">
                      {selectedSize?.sizeName || preview.size}
                    </span>}
                </div>

                <div className="min-w-0 space-y-5">
                  <div>
                    {isCombo ? <p className="coffee-detail-category mb-3">Combo ưu đãi</p> : category &&
                      <Link to={categoryUrl(category.id)} className="coffee-detail-category mb-3"
                        onClick={(event) => { if (isCompactCatalog()) openCategory(event, category, imageKey); }}>
                        {category.name} <ArrowUpRight size={13} aria-hidden="true" />
                      </Link>}
                    <h1 id="product-title" className="coffee-customer-title coffee-product-title">{product.name}</h1>
                    {(availableQuantity(product) === 0 || (isCombo && product.isAvailable === false)) && (
                      <small className="coffee-stock-label mt-3">{isCombo ? comboUnavailableLabel : outOfStockLabel}</small>
                    )}
                    {!isCombo && Number(product.totalReviews) > 0 && <a href="#product-review-title"
                      className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#f1d3a4] underline-offset-3 hover:underline">
                      <RatingStars value={product.averageRating} className="text-current" />
                      {Number(product.averageRating || 0).toFixed(1)} · {product.totalReviews} đánh giá
                    </a>}
                    {product.description && <p className="mt-3 max-w-prose whitespace-pre-wrap text-sm leading-relaxed text-[#f1dece] sm:text-base">{product.description}</p>}
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-serif text-2xl font-semibold tracking-tight text-[#f6dbab] sm:text-[2rem]">{catalogPrice(unit)}</span>
                    {isCombo && saving > 0 && <>
                      <del className="text-sm text-[#ead1be]">{catalogPrice(product.originalPrice)}</del>
                      <span className="coffee-customer-pill min-h-7! bg-[#f3e9db]! px-2.5! py-0! text-xs!">Tiết kiệm {catalogPrice(saving)}</span>
                    </>}
                  </div>

                  {!loaded ? (
                    <LoadingState variant="inline" tone="dark" message={isCombo ? 'Đang tải chi tiết combo…' : 'Đang tải chi tiết món…'} />
                  ) : isCombo ? (
                    <section className="coffee-customer-surface overflow-hidden" aria-labelledby="combo-items-title">
                      <h2 id="combo-items-title" className="border-b border-[#e5d7c6] px-4 py-3.5 font-semibold sm:px-5">Món trong combo</h2>
                      <ul className="divide-y divide-[#ece0d3] px-4 sm:px-5">
                        {(product.comboItems ?? []).map((item, index) => (
                          <li key={item.id ?? index} className="flex min-w-0 items-center gap-3 py-3">
                            <MediaImage src={item.imageUrl} alt="" deliveryWidth={192} className="size-12 shrink-0 rounded-lg object-cover" />
                            <div className="min-w-0 flex-1">
                              <p className="break-words text-sm font-semibold">{item.productName}</p>
                              {item.sizeName && <p className="text-xs text-[#6d574a]">{item.sizeName}</p>}
                            </div>
                            <span className="text-sm text-[#6d574a]">× {item.quantity ?? 1}</span>
                          </li>
                        ))}
                      </ul>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e5d7c6] px-4 py-3 sm:px-5">
                        {product.allowVoucher && <p className="text-xs text-[#6d574a]">Có thể áp voucher đủ điều kiện</p>}
                        <Link to="/order" className="coffee-customer-pill coffee-customer-primary ml-auto">Gọi món tại quán <ArrowUpRight size={15} /></Link>
                      </div>
                    </section>
                  ) : (sizes.length > 0 || options.length > 0) && (
                    <section className="coffee-detail-addons" aria-label="Tùy chọn món">
                      {sizes.length > 0 && <div>
                        <h2>Kích cỡ</h2>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {sizes.map((size, index) => (
                            <button key={size.id ?? index} type="button" disabled={size.isAvailable === false}
                              className="coffee-customer-pill coffee-detail-size-option disabled:opacity-45 disabled:line-through"
                              aria-pressed={size === selectedSize} onClick={() => setSizeChoice(size)}>
                              {size.sizeName} · {catalogPrice(size.price)}
                            </button>
                          ))}
                        </div>
                      </div>}
                      {options.length > 0 && <div>
                        <h2>Topping dùng kèm</h2>
                        <CustomerToppingList key={requestKey} toppings={options} />
                      </div>}
                    </section>
                  )}
                </div>
              </div>
            </section>
            {!isCombo && <RelatedProducts product={product} catalog={catalog.products} onOpen={openRelated} />}
            {loaded && !isCombo && <Reviews key={requestKey} product={product} />}
            <MenuCategorySuggestions groups={categorySuggestions} categoryUrl={categoryUrl} onOpenCategory={openCategory}
              assemble={!getMenuAnchor(location.key)} />
          </>
        )}
      </div>
    </div>
  );
}
