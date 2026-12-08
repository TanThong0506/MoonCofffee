import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import CustomerComboCard, { getComboId } from './CustomerComboCard';
import { productDetailPath } from './catalogProducts';
import { isCompactCatalog, subscribeToCompactCatalog } from './catalogMotion';

const viewportId = 'menu-combo-rail';
const motionPreference = '(prefers-reduced-motion: reduce)';
const pixelsPerSecond = 37;
const compactInterval = 4600;

const wrap = (position, width) => width ? width + (((position - width) % width) + width) % width : position;

export default function MenuComboLoop({ combos, onOpen }) {
  const viewportRef = useRef(null);
  const loopLength = useRef(0);
  const scrollLimit = useRef(0);
  const stride = useRef(0);
  const hover = useRef(false);
  const touch = useRef(false);
  const holdUntil = useRef(0);
  const lastScroll = useRef(0);
  const settle = useRef(0);
  const [paused, setPaused] = useState(false);
  const compact = useSyncExternalStore(subscribeToCompactCatalog, isCompactCatalog);
  const looping = combos.length > 1;

  useLayoutEffect(() => {
    if (!looping) return;
    const viewport = viewportRef.current;
    const [first, middle] = viewport.firstElementChild.children;
    loopLength.current = 0;
    const measure = () => {
      const width = middle.getBoundingClientRect().left - first.getBoundingClientRect().left;
      const [card, nextCard] = middle.children;
      stride.current = nextCard.getBoundingClientRect().left - card.getBoundingClientRect().left;
      scrollLimit.current = viewport.scrollWidth - viewport.clientWidth;
      if (width <= 0 || Math.abs(width - loopLength.current) < 1) return;
      loopLength.current = width;
      viewport.scrollLeft = width;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(middle);
    return () => observer.disconnect();
  }, [combos.length, looping]);

  useEffect(() => () => clearTimeout(settle.current), [compact, looping]);

  useEffect(() => {
    if (!looping || paused) return;
    const viewport = viewportRef.current;
    const preference = window.matchMedia(motionPreference);
    let frame = 0;
    let timer = 0;
    let previous;
    let remainder = 0;
    let visible = typeof IntersectionObserver === 'undefined';
    const pixel = 1 / (window.devicePixelRatio || 1);
    const isInteracting = (now) => hover.current || touch.current || viewport.contains(document.activeElement)
      || now < holdUntil.current || document.documentElement.dataset.catalogTransition;

    const advance = () => {
      const now = performance.now();
      if (!stride.current || isInteracting(now) || now - lastScroll.current < 250) return;
      const position = viewport.scrollLeft;
      const centered = wrap(position, loopLength.current);
      if (Math.abs(position - centered) > 1) viewport.scrollLeft = centered;
      viewport.scrollBy({ left: stride.current, behavior: 'smooth' });
    };

    const tick = (now) => {
      const elapsed = previous == null ? 0 : Math.min(45, now - previous);
      previous = now;
      if (loopLength.current && !isInteracting(now)) {
        remainder += elapsed * pixelsPerSecond / 1000;
        const step = Math.floor(remainder / pixel) * pixel;
        if (step) {
          remainder -= step;
          viewport.scrollLeft = wrap(viewport.scrollLeft + step, loopLength.current);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      clearInterval(timer);
      frame = 0;
      timer = 0;
      previous = undefined;
      remainder = 0;
    };
    const sync = () => {
      if (visible && document.visibilityState === 'visible' && !preference.matches) {
        if (compact) {
          if (!timer) timer = setInterval(advance, compactInterval);
        } else if (!frame) {
          frame = requestAnimationFrame(tick);
        }
      } else {
        stop();
      }
    };
    const observer = !visible ? new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }) : null;
    observer?.observe(viewport);
    document.addEventListener('visibilitychange', sync);
    preference.addEventListener('change', sync);
    sync();
    return () => {
      stop();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', sync);
      preference.removeEventListener('change', sync);
    };
  }, [compact, looping, paused]);

  const hold = () => { holdUntil.current = performance.now() + 1600; };

  const move = (direction) => {
    const viewport = viewportRef.current;
    hold();
    viewport.scrollLeft = wrap(viewport.scrollLeft, loopLength.current);
    viewport.scrollBy({
      left: stride.current * direction,
      behavior: window.matchMedia(motionPreference).matches ? 'instant' : 'smooth',
    });
  };

  const cards = (copy) => combos.map((combo) => {
    const id = getComboId(combo);
    const imageKey = `menu-combo-${copy}-${id}`;
    const to = productDetailPath(combo, true);
    return <li key={id}><CustomerComboCard combo={combo} imageKey={imageKey} to={to}
      maxPreviewItems={2}
      tabIndex={copy === 1 ? undefined : -1}
      onClick={(event) => onOpen(event, to, imageKey, combo, null, true)} /></li>;
  });

  return (
    <section id="menu-combos" aria-labelledby="menu-combo-title" className="coffee-menu-shelf coffee-menu-promotions">
      <div className="coffee-discovery-header">
        <h2 id="menu-combo-title" className="coffee-customer-heading">Combo ưu đãi</h2>
        {looping && <div className="coffee-menu-shelf-controls">
          <button type="button" onClick={() => move(-1)}
            aria-label="Combo trước" aria-controls={viewportId}><ChevronLeft size={18} aria-hidden="true" /></button>
          <button type="button" className="coffee-menu-autoplay"
            onClick={() => setPaused((current) => !current)}
            title={paused ? 'Tiếp tục trượt combo' : 'Tạm dừng trượt combo'}
            aria-label={paused ? 'Tiếp tục trượt combo' : 'Tạm dừng trượt combo'}
            aria-controls={viewportId}>{paused ? <Play size={15} aria-hidden="true" /> : <Pause size={15} aria-hidden="true" />}</button>
          <button type="button" onClick={() => move(1)}
            aria-label="Combo tiếp theo" aria-controls={viewportId}><ChevronRight size={18} aria-hidden="true" /></button>
        </div>}
      </div>
      {looping ? (
        <div id={viewportId} data-catalog-rail ref={viewportRef} className="coffee-combo-loop"
          onPointerEnter={(event) => { if (event.pointerType !== 'touch') hover.current = true; }}
          onPointerLeave={() => { hover.current = false; }}
          onTouchStart={() => { touch.current = true; }}
          onTouchEnd={() => { touch.current = false; hold(); }}
          onTouchCancel={() => { touch.current = false; hold(); }}
          onWheel={hold}
          onScroll={(event) => {
            const viewport = event.currentTarget;
            const recenter = () => {
              const position = viewport.scrollLeft;
              const nearEdge = position < 2 || position >= scrollLimit.current - 2;
              if (nearEdge && loopLength.current && !touch.current && !viewport.contains(document.activeElement)) {
                viewport.scrollLeft = wrap(position, loopLength.current);
              }
            };
            if (compact) {
              lastScroll.current = performance.now();
              clearTimeout(settle.current);
              if (viewport.scrollLeft < 2 || viewport.scrollLeft >= scrollLimit.current - 2) {
                settle.current = setTimeout(recenter, 180);
              }
            } else {
              recenter();
            }
          }}>
          <div className="coffee-combo-track">
            {[0, 1, 2].map((copy) => <ul key={copy} className="coffee-combo-group" aria-hidden={copy !== 1 || undefined}>
              {cards(copy)}
            </ul>)}
          </div>
        </div>
      ) : (
        <ul id={viewportId} data-catalog-rail className="coffee-catalog-rail">{cards(1)}</ul>
      )}
    </section>
  );
}
