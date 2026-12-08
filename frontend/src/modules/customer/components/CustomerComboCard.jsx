import { formatVND as formatMoneyVnd } from '../../../utils/money';
import { availableQuantity, comboUnavailableLabel } from '../../../utils/catalogStock';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import MediaImage from '../../../components/MediaImage';
import './customerExperience.css';

export const catalogPrice = (value) =>
  formatMoneyVnd(Number(value ?? 0));

export function getComboId(combo) {
  return combo.comboId ?? combo.id;
}

export function getComboPhotos(combo) {
  const items = Array.isArray(combo.comboItems) ? combo.comboItems : [];
  const products = items.map((item) => item.imageUrl?.trim()).filter(Boolean);
  return products.length ? [...new Set(products)].slice(0, 2) : [combo.imageUrl].filter(Boolean);
}

export default function CustomerComboCard({ combo, imageKey, to, onClick, disabled = false, tabIndex, maxPreviewItems }) {
  const saving = Number(combo.originalPrice) - Number(combo.price);
  const items = Array.isArray(combo.comboItems) ? combo.comboItems : [];
  const previewItems = items.slice(0, maxPreviewItems);
  const remainingItems = items.length - previewItems.length;
  const summary = previewItems.map((item) => `${item.quantity ?? 1} × ${item.productName || 'Món'}`).join(' · ');
  const [cover, second] = getComboPhotos(combo);
  const cardProps = {
    className: 'coffee-combo-card group',
    onClick,
    tabIndex,
  };
  const content = (
    <>
      <div className="min-w-0">
        {saving > 0 && (
          <span className="mb-2 inline-block rounded-full bg-[#fcf1db] px-2.5 py-1 text-[11px] font-semibold text-[#4d2e1d]">
            Tiết kiệm {catalogPrice(saving)}
          </span>
        )}
        <span className="coffee-combo-name block break-words font-serif text-xl font-semibold leading-tight">{combo.name}</span>
        {(availableQuantity(combo) === 0 || combo.isAvailable === false) && <small className="coffee-stock-label">{comboUnavailableLabel}</small>}
        {(summary || combo.description) && (
          <span className="mt-1 block line-clamp-2 text-xs leading-relaxed text-[#f3dfcb]">{summary || combo.description}</span>
        )}
        {remainingItems > 0 && <span className="mt-0.5 block text-xs font-semibold text-[#f5d9b0]">+{remainingItems} món khác</span>}
        <span className="mt-2 flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
          {catalogPrice(combo.price)}
          {saving > 0 && <del className="text-xs font-normal text-[#e7cbb1]">{catalogPrice(combo.originalPrice)}</del>}
        </span>
      </div>
      <span className="coffee-combo-art" data-paired={Boolean(second)}>
        {second && <MediaImage src={second} alt="" deliveryWidth={384} className="coffee-combo-secondary" />}
        <MediaImage data-catalog-image={imageKey} src={cover} alt="" deliveryWidth={720} className="coffee-combo-photo" />
        <span className="coffee-combo-arrow"><ArrowUpRight size={15} aria-hidden="true" /></span>
      </span>
    </>
  );

  return to ? (
    <Link {...cardProps} to={to}>{content}</Link>
  ) : (
    <button {...cardProps} type="button" disabled={disabled}>{content}</button>
  );
}
