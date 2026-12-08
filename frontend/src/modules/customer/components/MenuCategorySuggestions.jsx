import { useId } from 'react';
import MenuCategoryGallery from './MenuCategoryGallery';
import './menuCategorySuggestions.css';

export default function MenuCategorySuggestions({ groups, activeId, categoryUrl, onOpenCategory, imageKey, assemble,
  heading: Heading = 'h2', title = 'Có lẽ bạn sẽ thích' }) {
  const titleId = useId();
  const suggestions = groups.filter((group) => group.id !== activeId);
  if (!suggestions.length) return null;

  return (
    <section className="coffee-category-suggestions" aria-labelledby={titleId}>
      <Heading id={titleId} className="coffee-customer-heading coffee-category-suggestions-title">
        {title}
      </Heading>
      <MenuCategoryGallery groups={suggestions} categoryUrl={categoryUrl}
        onOpenCategory={onOpenCategory} imageKey={imageKey} assemble={assemble} />
    </section>
  );
}
