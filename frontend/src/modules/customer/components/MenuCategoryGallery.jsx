import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, Coffee } from 'lucide-react';
import MediaImage from '../../../components/MediaImage';
import { optimizedImageUrl } from '../../../components/imageDelivery';
import { getCategoryDetailImageKey, getCategoryImageKey } from './catalogMotion';
import { productDetailPath } from './catalogProducts';
import { availableQuantity, outOfStockLabel } from '../../../utils/catalogStock';
import './menuCategoryGallery.css';

function CategoryPhoto({ group, sizes, ...props }) {
  const fallback = group.products.find((product) => product.imageUrl)?.imageUrl;
  const source = group.imageUrl || fallback;
  const srcSet = sizes && optimizedImageUrl(source, 320) !== source
    ? [320, 640, 960].map((width) => `${optimizedImageUrl(source, width)} ${width}w`).join(', ')
    : undefined;
  return <MediaImage src={source} fallback={fallback} srcSet={srcSet} sizes={sizes} decoding="async"
    alt="" data-catalog-image={getCategoryImageKey(group.id)} {...props} />;
}

export function MenuCategoryDetail({ group, onBack, onOpenProduct, children }) {
  return (
    <section className="coffee-category-detail" aria-labelledby="menu-category-title">
      <header className="coffee-category-detail-intro">
        <button aria-label="Quay lại tất cả danh mục" type="button" className="coffee-customer-pill" onClick={onBack}>
          <ChevronLeft size={20} aria-hidden="true" />
        </button>
        <div className="coffee-category-detail-copy">
          <h1 id="menu-category-title" className="coffee-customer-title" tabIndex={-1}>{group.name}</h1>
          {group.description?.trim() && <p>{group.description}</p>}
        </div>
        <CategoryPhoto group={group} className="coffee-category-background" loading="eager" deliveryWidth={960}
          sizes="(max-width: 440px) 6rem, (max-width: 1380px) 22vw, 19rem"
          data-catalog-image={getCategoryDetailImageKey(group.id)} />
      </header>
      <div className="coffee-category-dishes">
        {group.products.length ? (
          <ul className="coffee-category-list" aria-label={`Món trong danh mục ${group.name}`}>
            {group.products.map((product) => {
              const to = productDetailPath(product);
              const imageKey = `menu-product-${group.id}-${product.id}`;
              const sizes = product.sizes ?? product.productSizes ?? product.variants ?? [];
              const size = sizes.find((option) => option.isAvailable !== false);
              return (
                <li key={product.id}>
                  <Link to={to} className="coffee-category-product"
                    onClick={(event) => onOpenProduct(event, to, imageKey, product, size)}>
                    <MediaImage src={size?.imageUrl || product.imageUrl} alt="" data-catalog-image={imageKey}
                      deliveryWidth={384} decoding="async" className="coffee-category-product-photo" />
                    <span>{product.name}</span>
                    {availableQuantity(product) === 0 && <small className="coffee-stock-label">{outOfStockLabel}</small>}
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="coffee-category-empty"><Coffee size={20} aria-hidden="true" /> Danh mục này chưa có món.</p>
        )}
      </div>
      {children}
    </section>
  );
}

export default function MenuCategoryGallery({ groups, categoryUrl, onOpenCategory, imageKey = getCategoryImageKey, assemble = true }) {
  const gallery = useRef(null);

  useEffect(() => {
    if (!assemble || !gallery.current || !window.IntersectionObserver ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('coffee-category-tile-revealed');
        observer.unobserve(entry.target);
      });
    }, { threshold: .16 });
    for (const tile of gallery.current.children) observer.observe(tile);
    return () => observer.disconnect();
  }, [assemble, groups]);

  return (
    <ul className="coffee-category-tiles" ref={gallery}>
      {groups.map((group, index) => {
        const photo = <CategoryPhoto group={group} deliveryWidth={960}
          sizes={group.isCombo ? '(max-width: 768px) 26vw, 14rem' : '(max-width: 768px) calc(100vw - 2rem), 640px'}
          loading={index < 2 ? 'eager' : 'lazy'} data-catalog-image={imageKey(group.id)}
          className={group.isCombo ? 'coffee-category-combo-photo' : 'coffee-category-tile-photo'} />;
        return (
          <li key={group.id} style={{ '--tile-index': index % 2 }}>
            <Link to={categoryUrl(group.id)} className="coffee-category-tile"
              data-kind={group.isCombo ? 'combo' : undefined} onClick={(event) => onOpenCategory(event, group)}>
              {group.isCombo ? <span className="coffee-category-combo-art" aria-hidden="true">{photo}</span> : photo}
              <span className="coffee-category-tile-copy">
                <strong>{group.name}</strong>
                {group.isCombo ? <span>Xem {group.products.length} combo</span>
                  : group.description?.trim() && <span title={group.description}>{group.description}</span>}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
