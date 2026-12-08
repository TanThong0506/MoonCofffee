import { useId, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './catalogBook.css';

const pageQuery = '(min-width: 48rem)';
const menuPageSize = 5;
const subscribe = (listener) => {
  const media = window.matchMedia(pageQuery);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
};
const isSpread = () => window.matchMedia(pageQuery).matches;

export default function CatalogBook({ items, renderItem, label = 'Thực đơn', page, onPageChange, opening, className = '' }) {
  const id = useId();
  const book = useRef(null);
  const spread = useSyncExternalStore(subscribe, isSpread, () => false);
  const [localPage, setLocalPage] = useState(1);
  const [turn, setTurn] = useState(null);
  const leaves = spread ? 2 : 1;
  const totalLeaves = Math.ceil(items.length / menuPageSize);
  const total = Math.max(1, Math.ceil(totalLeaves / leaves));
  const current = Math.min(total, Math.max(1, page ?? localPage));
  const firstLeaf = (current - 1) * leaves;

  const move = (next) => {
    if (next < 1 || next > total) return;
    setTurn({ page: next, direction: next > current ? 'next' : 'previous' });
    if (onPageChange) onPageChange(next);
    else {
      setLocalPage(next);
      book.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  };

  if (!items.length) return null;

  return (
    <div ref={book} className={`coffee-book ${className}`} aria-label={label} role="region">
      {opening && <div className="coffee-book-opening-cover" aria-hidden="true" onAnimationEnd={opening}>Thực đơn</div>}
      <div id={id} className="coffee-book-spread" data-spread={spread} data-turn={turn?.page === current ? turn.direction : undefined} key={`${current}:${leaves}`}>
        {Array.from({ length: leaves }, (_, offset) => {
          const leaf = firstLeaf + offset;
          const first = leaf * menuPageSize;
          const products = items.slice(first, first + menuPageSize);
          return (
            <section className="coffee-book-leaf" key={leaf} aria-label={products.length ? `Trang ${leaf + 1}` : undefined} aria-hidden={!products.length || undefined}>
              <div className="coffee-book-items">
                {products.map((item, index) => renderItem(item, first + index))}
              </div>
              {products.length > 0 && <span className="coffee-book-number" aria-hidden="true">{leaf + 1}</span>}
            </section>
          );
        })}
      </div>
      {total > 1 && (
        <nav className="coffee-book-navigation" aria-label="Lật trang thực đơn">
          <button type="button" disabled={current === 1} aria-controls={id} onClick={() => move(current - 1)} className="coffee-customer-pill"><ChevronLeft size={17} aria-hidden="true" /> Trang trước</button>
          <p role="status">Trang {firstLeaf + 1}{spread && firstLeaf + 2 <= totalLeaves ? `–${firstLeaf + 2}` : ''} / {totalLeaves}</p>
          <button type="button" disabled={current === total} aria-controls={id} onClick={() => move(current + 1)} className="coffee-customer-pill">Trang sau <ChevronRight size={17} aria-hidden="true" /></button>
        </nav>
      )}
    </div>
  );
}
