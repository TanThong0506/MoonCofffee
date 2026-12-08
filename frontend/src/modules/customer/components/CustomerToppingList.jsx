import { useId, useRef, useState } from 'react';
import { ChevronDown, Leaf, Minus, Plus, Search } from 'lucide-react';
import MediaImage from '../../../components/MediaImage';
import QuantityInput from '../../../components/QuantityInput';
import { formatVND } from '../../../utils/money';
import './customerToppings.css';

const previewSize = 4;
const searchThreshold = 8;
const searchText = (value) => String(value ?? '').toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();

export default function CustomerToppingList({
  toppings, quantities, onQuantityChange, disabled = false,
}) {
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const listId = useId();
  const viewport = useRef(null);
  const canSearch = Boolean(onQuantityChange) && toppings.length > searchThreshold;
  const canExpand = !onQuantityChange && toppings.length > previewSize;
  const keyword = canSearch ? searchText(query) : '';
  const visible = keyword
    ? toppings.filter(({ name }) => searchText(name).includes(keyword))
    : canExpand && !expanded ? toppings.slice(0, previewSize) : toppings;
  const scrollable = visible.length > 5;

  return (
    <div className="coffee-topping-browser">
      {canSearch && (
        <label className="coffee-topping-search">
          <Search size={17} aria-hidden="true" />
          <input type="search" value={query} aria-label="Tìm topping" placeholder="Tìm topping"
            onChange={(event) => {
              setQuery(event.target.value);
              if (viewport.current) viewport.current.scrollTop = 0;
            }} />
        </label>
      )}
      <div ref={viewport} className={scrollable ? 'coffee-topping-scroll' : undefined}
        role={scrollable ? 'region' : undefined} tabIndex={scrollable ? 0 : undefined}
        aria-label={scrollable ? 'Danh sách topping' : undefined}>
        <ul id={listId} className="coffee-topping-list" data-filtered={Boolean(keyword)}>
          {visible.map((topping, index) => {
            const quantity = quantities?.[topping.id] ?? 0;
            const available = topping.isAvailable !== false;
            return (
              <li key={topping.id} className="coffee-topping-row"
                data-selected={quantity > 0} data-unavailable={!available}
                style={{ '--topping-delay': Math.min(index, 7) * 42 + 'ms' }}>
                <span className="coffee-topping-photo">
                  {topping.imageUrl
                    ? <MediaImage src={topping.imageUrl} alt="" deliveryWidth={144} decoding="async" />
                    : <Leaf size={18} aria-hidden="true" />}
                </span>
                <div className="coffee-topping-copy">
                  <span className="coffee-topping-name">{topping.name}</span>
                  {!available && <small>Tạm hết</small>}
                  {onQuantityChange && <span className="coffee-topping-price">+{formatVND(topping.price)}</span>}
                </div>
                {onQuantityChange ? (
                  <div className="coffee-topping-stepper">
                    <button type="button" aria-label={'Bớt ' + topping.name} disabled={disabled || !available || quantity === 0}
                      onClick={() => onQuantityChange(topping.id, quantity - 1)}><Minus size={15} aria-hidden="true" /></button>
                    <QuantityInput className="coffee-topping-quantity" label={'Số lượng ' + topping.name} min={0}
                      disabled={disabled || !available} value={quantity} onChange={(value) => onQuantityChange(topping.id, value)} />
                    <button type="button" aria-label={'Thêm ' + topping.name} disabled={disabled || !available || quantity >= 2147483647}
                      onClick={() => onQuantityChange(topping.id, quantity + 1)}><Plus size={15} aria-hidden="true" /></button>
                  </div>
                ) : <span className="coffee-topping-price">+{formatVND(topping.price)}</span>}
              </li>
            );
          })}
        </ul>
        {keyword && visible.length === 0 && (
          <p role="status" className="coffee-topping-empty">Không tìm thấy topping phù hợp.</p>
        )}
      </div>
      {canExpand && (
        <button type="button" className="coffee-topping-expand" aria-controls={listId} aria-expanded={expanded}
          onClick={() => {
            if (viewport.current) viewport.current.scrollTop = 0;
            setExpanded(!expanded);
          }}>
          {expanded ? 'Thu gọn' : `Xem tất cả ${toppings.length} topping`}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
