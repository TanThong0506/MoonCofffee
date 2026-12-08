import { Search, X } from 'lucide-react';
import cover from '../../../assets/menu/menu-coffee-hero.webp';

export default function CatalogCover({ title, location, search, onSearch, image = cover }) {
  return (
    <header className="coffee-menu-intro">
      <img src={image} alt="" fetchPriority="high" className="coffee-menu-intro-photo" />
      <div className="coffee-menu-intro-content">
        <h1 className="coffee-customer-title">{title}</h1>
        {location && <p className="text-sm font-semibold text-[#795434]">{location}</p>}
        {onSearch && <div className="coffee-menu-search">
          <Search size={19} aria-hidden="true" className="coffee-menu-search-icon" />
          <input type="search" aria-label="Tìm món" placeholder="Tìm món bạn thích" value={search}
            onChange={(event) => onSearch(event.target.value)} />
          {search && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => onSearch('')}><X size={17} aria-hidden="true" /></button>}
        </div>}
      </div>
    </header>
  );
}
