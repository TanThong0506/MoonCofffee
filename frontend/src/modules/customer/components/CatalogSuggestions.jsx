import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { productDetailPath } from './catalogProducts';
import { ArrowUpRight, ChevronLeft, ChevronRight } from 'lucide-react';
import MediaImage from '../../../components/MediaImage';
import { RatingStars } from '../../../components/RatingStars';
import { catalogPrice } from './CustomerComboCard';
import { availableQuantity, outOfStockLabel } from '../../../utils/catalogStock';

export function CatalogSuggestions({ title, items, imagePrefix, onOpen, featured = false }) {
  const railRef = useRef(null);
  const [edges, setEdges] = useState({ left: false, right: false });
  const railId = `${imagePrefix}-rail`;
  const itemLabel = featured ? 'Món yêu thích' : 'Món';

  useEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    let maxScroll = 0;
    let previous;
    const updateEdges = () => {
      const position = rail.scrollLeft;
      const left = position > 2;
      const right = position < maxScroll - 2;
      if (previous?.left === left && previous.right === right) return;
      previous = { left, right };
      setEdges(previous);
    };
    const measureEdges = () => {
      maxScroll = rail.scrollWidth - rail.clientWidth;
      updateEdges();
    };
    measureEdges();
    rail.addEventListener('scroll', updateEdges, { passive: true });
    const observer = new ResizeObserver(measureEdges);
    observer.observe(rail);
    return () => {
      rail.removeEventListener('scroll', updateEdges);
      observer.disconnect();
    };
  }, [items.length]);

  const move = (direction) => {
    const rail = railRef.current;
    const [first, second] = rail.children;
    if (!second) return;
    const stride = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    rail.scrollBy({ left: stride * direction, behavior: reducedMotion ? 'instant' : 'smooth' });
  };

  if (!items.length) return null;

  return (
    <section className={featured ? 'coffee-menu-shelf coffee-menu-favorites' : 'coffee-discovery'} aria-labelledby={`${imagePrefix}-title`}>
      <div className="coffee-discovery-header">
        <h2 id={`${imagePrefix}-title`} className="coffee-customer-heading">{title}</h2>
        {(edges.left || edges.right) && (
          <div className="coffee-menu-shelf-controls">
            <button type="button" onClick={() => move(-1)} disabled={!edges.left} aria-label={itemLabel + ' trước'} aria-controls={railId}>
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <button type="button" onClick={() => move(1)} disabled={!edges.right} aria-label={itemLabel + ' tiếp theo'} aria-controls={railId}>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <ul id={railId} ref={railRef} data-catalog-rail className="coffee-catalog-rail">
        {items.map((item) => {
          const imageKey = `${imagePrefix}-${item.id}`;
          const to = productDetailPath(item);
          const rating = Number(item.averageRating ?? 0);
          return (
            <li key={item.id}>
              <Link to={to} className="coffee-discovery-card"
                onClick={onOpen && ((event) => onOpen(event, to, imageKey, item))}>
                <MediaImage data-catalog-image={imageKey} src={item.imageUrl} alt="" deliveryWidth={320} decoding="async" />
                <div className="min-w-0">
                  <p className="line-clamp-2 font-serif text-base leading-snug sm:text-lg">{item.name}</p>
                  {availableQuantity(item) === 0 && <small className="coffee-stock-label">{outOfStockLabel}</small>}
                  {rating > 0 ? <p className="mt-1 flex flex-wrap items-center gap-x-1 text-xs font-semibold text-[#87532e]">
                    <RatingStars value={rating} size={12} /> {rating.toFixed(1)}
                    <span className="text-[#6d574a]">· {item.totalReviews ?? 0} đánh giá</span>
                  </p> : item.price != null && <p className="mt-1 text-xs font-semibold text-[#87532e]">{catalogPrice(item.price)}</p>}
                  {featured && rating > 0 && item.price != null && <p className="coffee-menu-favorite-price">{catalogPrice(item.price)}</p>}
                  {items.length === 1 && item.description && <p className="mt-1 hidden text-sm text-[#6d574a] sm:line-clamp-1">{item.description}</p>}
                </div>
                <ArrowUpRight size={17} aria-hidden="true" className="coffee-discovery-arrow" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
