import { STORE_NAME } from '../../../config/storeBrand';
import { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_IMAGE as DEFAULT_PRODUCT_IMAGE } from '../../../components/imageDelivery';
import cafeFallback from '../../../assets/about/coffee-and-chill.webp';
import { getCatalogImage, getDetailImageKey, getMenuAnchor, isCatalogClick, rememberMenuAnchor, transitionCatalogImage } from '../components/catalogMotion';
import { productDetailPath } from '../components/catalogProducts';
import { publicProductApi } from '../../../api/public/publicProductApi';
import News3DFlipBook from './News3DFlipBook';
import { newsCoverKey, newsId, newsPreview, newsThumbnailKey } from '../components/newsPresentation';

const homeImageKey = (section, id) => 'home-' + section + '-' + id;

const CoffeeSprig = ({ className, style }) => (
  <svg viewBox="0 0 180 190" fill="none" aria-hidden="true" className={className} style={style}>
    <path d="M24 166C66 132 105 91 150 26" stroke="#75502f" strokeWidth="5" strokeLinecap="round" />
    <path d="M50 143C22 139 11 119 14 96C37 98 54 113 56 135M72 122C50 111 45 91 54 70C74 81 83 99 77 117M97 95C79 78 80 58 94 40C111 56 115 76 102 92M42 149C33 169 15 176 0 169C8 151 24 143 42 149M68 126C70 148 58 164 38 167C36 146 47 131 68 126M91 101C101 120 96 139 78 149C70 130 75 112 91 101M117 65C120 43 136 31 157 34C154 55 140 69 119 69" fill="#73834d" stroke="#59683a" strokeWidth="2" strokeLinejoin="round" />
    <path d="M20 101L50 130M58 76L74 111M98 47L101 84M5 166L34 153M43 161L62 133M83 143L94 109M151 39L124 62" stroke="#c6c88c" strokeWidth="2" strokeLinecap="round" />
    <circle cx="128" cy="82" r="9" fill="#9b4932" /><circle cx="140" cy="91" r="8" fill="#b65a39" /><circle cx="119" cy="96" r="7" fill="#87412e" />
  </svg>
);

const extractArray = (res) => {
  if (!res) return [];
  if (Array.isArray(res)) return res;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res.data?.data)) return res.data.data;
  if (Array.isArray(res.data?.content)) return res.data.content;
  if (Array.isArray(res.content)) return res.content;
  return [];
};

const pickRandomItems = (list, count = 5) => {
  if (!Array.isArray(list) || list.length === 0) return [];
  const shuffled = [...list];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, count);
};

// COMPONENT GỐC ĐƯỢC GIỮ NGUYÊN 100% (KHÔNG THÊM BẤT KỲ STYLE CHẾ NÀO)
const TopDown60TableCarousel = ({ section, title, subtitle, products, align = 'left', isLoading, selectedId, onSelect, onOpen }) => {

  if (isLoading) {
    return (
      <section className="py-16 font-sans text-center">
        <p className="text-[var(--color-muted)] font-bold text-sm tracking-widest uppercase animate-pulse">
          ☕ Đang chuẩn bị không gian thưởng thức...
        </p>
      </section>
    );
  }

  if (!products || products.length === 0) {
    return (
      <section className="py-16 font-sans text-center">
        <p className="text-[var(--color-muted)] font-medium">Chưa có sản phẩm trong danh mục này.</p>
      </section>
    );
  }

  const total = products.length;
  const activeIndex = Math.max(0, products.findIndex((item) => item.id === selectedId));
  const activeProduct = products[activeIndex] || {};
  const isLeft = align === 'left';

  const getSlotStyle = (index) => {
    let diff = (index - activeIndex + total) % total;
    if (diff > total / 2) diff -= total;

    switch (diff) {
      case 0:
        return {
          transform: 'translate3d(0, -20px, 0) scale(1.2)',
          zIndex: 40,
          opacity: 1,
          filter: 'drop-shadow(0 15px 25px rgba(43, 29, 22, 0.3))'
        };
      case 1:
        return {
          transform: 'translate3d(170px, -35px, 0) scale(0.72)',
          zIndex: 30,
          opacity: 0.85,
          filter: 'drop-shadow(0 10px 15px rgba(43, 29, 22, 0.15))'
        };
      case -1:
        return {
          transform: 'translate3d(-170px, -35px, 0) scale(0.72)',
          zIndex: 30,
          opacity: 0.85,
          filter: 'drop-shadow(0 10px 15px rgba(43, 29, 22, 0.15))'
        };
      case 2:
        return {
          transform: 'translate3d(100px, -70px, 0) scale(0.5)',
          zIndex: 20,
          opacity: 0.5,
          filter: 'drop-shadow(0 6px 10px rgba(43, 29, 22, 0.08))'
        };
      case -2:
        return {
          transform: 'translate3d(-100px, -70px, 0) scale(0.5)',
          zIndex: 20,
          opacity: 0.5,
          filter: 'drop-shadow(0 6px 10px rgba(43, 29, 22, 0.08))'
        };
      default:
        return {
          transform: 'translate3d(0, -90px, 0) scale(0.3)',
          zIndex: 10,
          opacity: 0
        };
    }
  };

  return (
    <section data-home-showcase={section} className="pt-8 sm:pt-12 pb-10 font-sans relative overflow-hidden">

      <div className={`mb-4 sm:mb-8 relative z-10 ${isLeft ? 'text-left' : 'lg:text-right text-left'}`}>
        <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-[0.35em] text-[var(--color-accent-hover)] block mb-1">
          {subtitle}
        </span>
        <h2 className="text-2xl sm:text-5xl font-extrabold text-[var(--color-heading)] tracking-tight leading-tight">
          {title}
        </h2>
      </div>

      <div className={`grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-center relative z-10 ${isLeft ? '' : 'lg:flex-row-reverse'}`}>

        <div className={`lg:col-span-7 relative flex items-center justify-center h-[260px] min-[400px]:h-[300px] sm:h-[380px] lg:h-[440px] overflow-visible ${isLeft ? 'order-1 lg:order-2' : 'order-1 lg:order-1'}`}>
          <div className="w-[580px] h-[360px] relative flex items-center justify-center shrink-0 scale-[0.58] min-[400px]:scale-[0.68] min-[500px]:scale-[0.82] sm:scale-90 lg:scale-100 transition-transform duration-300 pointer-events-auto">
            
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] flex justify-center mt-6 z-10 pointer-events-none">
              <div 
                className="w-full h-[16rem] rounded-[50%] bg-gradient-to-b from-[#EFE5D5] via-[#DBC9AD] to-[#C4B090] shadow-[0_30px_50px_rgba(43,29,22,0.22)] border-b-[32px] border-[#AC9777] flex items-center justify-center p-3 relative"
                style={{ transform: 'perspective(1200px) rotateX(55deg)' }}
              >
                <div className="w-[95%] h-[95%] rounded-[50%] border border-[var(--color-primary)]/15 flex items-center justify-center">
                  <div className="w-[78%] h-[78%] rounded-[50%] border border-[var(--color-primary)]/10"></div>
                </div>
              </div>
            </div>

            <div className="relative z-20 w-full h-full flex items-center justify-center">
              {products.map((item, idx) => {
                const style = getSlotStyle(idx);
                const isCurrentActive = idx === activeIndex;

                return (
                  <button
                    type="button"
                    key={item.id || idx}
                    aria-label={(isCurrentActive ? 'Xem chi tiết ' : 'Đưa vào giữa bàn ') + item.name}
                    onClick={(event) => isCurrentActive ? onOpen(event, section, item) : onSelect(item.id)}
                    style={style}
                    className="absolute cursor-pointer motion-safe:transition-[transform,opacity] duration-540 ease-[cubic-bezier(.3,.08,.23,1)] flex flex-col items-center"
                  >
                    <span className="relative group">
                      <MediaImage
                        src={item.imageUrl || DEFAULT_PRODUCT_IMAGE}
                        data-catalog-image={homeImageKey(section, item.id)}
                        loading={isCurrentActive ? 'eager' : 'lazy'}
                        deliveryWidth={480}
                        alt={item.name}
                        className={`w-48 h-48 object-cover rounded-full motion-safe:transition-opacity duration-230 ${
                          isCurrentActive 
                            ? 'shadow-[0_15px_30px_rgba(43,29,22,0.35)]' 
                            : 'opacity-85 hover:opacity-100 shadow-md'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className={`lg:col-span-5 ${isLeft ? 'order-2 lg:order-1' : 'order-2 lg:order-2'}`}>
          <div className="py-2 space-y-3 sm:space-y-4 text-left">
            {activeProduct?.categories?.[0] && (
              <span className="inline-block px-3 py-1 bg-[var(--color-surface-secondary)] text-[var(--color-primary)] text-xs font-bold uppercase tracking-widest rounded-md border border-[var(--color-border)]">
                {activeProduct.categories[0].name}
              </span>
            )}

            <h3 className="text-2xl sm:text-4xl font-extrabold text-[var(--color-heading)] leading-tight">
              {activeProduct?.name || "Sản Phẩm Cà Phê"}
            </h3>

            <p className="text-xl sm:text-3xl font-extrabold text-[var(--color-accent-hover)] font-sans">
              {activeProduct?.price ? activeProduct.price.toLocaleString('vi-VN') : "0"} ₫
            </p>

            <p className="text-[var(--color-text)] text-xs sm:text-sm leading-relaxed line-clamp-3 font-sans font-normal">
              {activeProduct?.description || "Hương vị nguyên bản được lựa chọn kỹ lưỡng từ những hạt cà phê hảo hạng nhất."}
            </p>

            <div className="pt-2 flex items-center gap-4">
              <button type="button" onClick={(event) => onOpen(event, section, activeProduct)}
                className="btn-accent shadow-md hover:shadow-lg active:scale-95 flex items-center gap-2.5 rounded-full uppercase tracking-wider text-xs font-bold px-6 py-3">
                <span>Thưởng Thức Ngay</span>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </button>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
};

const CustomerHomePage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const saved = getMenuAnchor(location.key);
  const [bestSellers, setBestSellers] = useState(saved?.homeCatalog?.bestSellers ?? []);
  const [latestProducts, setLatestProducts] = useState(saved?.homeCatalog?.latestProducts ?? []);
  const [recommendedProducts, setRecommendedProducts] = useState(saved?.homeCatalog?.recommendedProducts ?? []);
  const [isLoading, setIsLoading] = useState(!saved?.homeCatalog);
  const [selected, setSelected] = useState(saved?.homeSelection ?? {});

  useEffect(() => {
    if (isLoading || (!saved && location.hash !== '#bang-tin')) return;
    const frame = requestAnimationFrame(() => {
      if (saved) window.scrollTo({ top: saved.scrollY, behavior: 'instant' });
      else document.getElementById('bang-tin')?.scrollIntoView({ block: 'start' });
    });
    return () => cancelAnimationFrame(frame);
  }, [isLoading, saved, location.hash]);

  useEffect(() => {
    if (saved?.homeCatalog) return;
    let active = true;
    const fetchHomeData = async () => {
      setIsLoading(true);
      try {
        const [bestRes, latestRes, topRatedRes] = await Promise.all([
          publicProductApi.getBestSellers(5).catch(() => null),
          publicProductApi.getLatestProducts().catch(() => null),
          typeof publicProductApi.getTopRatedProducts === 'function'
            ? publicProductApi.getTopRatedProducts(5).catch(() => null)
            : Promise.resolve(null)
        ]);

        let bestList = extractArray(bestRes);
        let latestList = extractArray(latestRes).slice(0, 5);
        let topRatedList = extractArray(topRatedRes).slice(0, 5);

        if (topRatedList.length === 0 || bestList.length === 0 || latestList.length === 0) {
          const allRes = await publicProductApi.getAllProducts().catch(() => null);
          const allList = extractArray(allRes);

          if (bestList.length === 0) bestList = pickRandomItems(allList, 5);
          if (latestList.length === 0) latestList = pickRandomItems(allList, 5);
          if (topRatedList.length === 0) topRatedList = pickRandomItems(allList, 5);
        }

        if (!active) return;
        setBestSellers(bestList);
        setLatestProducts(latestList);
        setRecommendedProducts(topRatedList);
      } catch (error) {
        console.error("Lỗi gọi API sản phẩm:", error);
      } finally {
        if (active) setIsLoading(false);
      }
    };
    fetchHomeData();
    return () => { active = false; };
  }, [saved]);

  const saveHome = (imageKey, journalPage) => {
    const anchor = { imageKey, scrollY: window.scrollY, homeSelection: selected };
    rememberMenuAnchor(location.key, {
      ...anchor,
      homeCatalog: { bestSellers, latestProducts, recommendedProducts },
      journalPage,
    });
  };

  const openProduct = (event, section, product) => {
    if (product?.id == null || !isCatalogClick(event)) return;
    event.preventDefault();
    const imageKey = homeImageKey(section, product.id);
    saveHome(imageKey);
    transitionCatalogImage({
      source: getCatalogImage(imageKey), targetKey: getDetailImageKey(product.id), direction: 'open',
      navigate: () => navigate(productDetailPath(product), {
        state: { preview: { ...product, isCombo: false } },
      }),
    });
  };

  const openArticle = (article, page, source) => {
    const id = newsId(article);
    const homeImageKey = newsThumbnailKey(id);
    saveHome(homeImageKey, page);
    const state = { homeKey: location.key, homeIndex: window.history.state?.idx, homeImageKey, preview: newsPreview(article) };
    transitionCatalogImage({ source, targetKey: newsCoverKey(id), direction: state.preview.imageUrls.length ? 'news-open' : 'news-text-open',
      navigate: () => navigate('/news/' + id, { state }) });
  };

  const selectProduct = (section, id) => setSelected((value) => ({ ...value, [section]: id }));

  const handleScrollToBestSellers = () => {
    const element = document.getElementById('best-sellers-section');
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    // Đã trả lại đúng class và màu nền gốc của dự án
    <div className="bg-[var(--color-background)] min-h-screen text-[var(--color-text)] font-sans relative overflow-x-hidden">
      
      <style>{`
        @keyframes coffeeBeanDrop {
          0% { top: -24px; transform: translateX(0) rotate(-28deg); opacity: 0; }
          12% { opacity: 0.62; }
          88% { opacity: 0.48; }
          100% { top: calc(100% + 24px); transform: translateX(24px) rotate(230deg); opacity: 0; }
        }
        @keyframes coffeeSprigDrift {
          0% { top: -190px; transform: translateX(0) rotate(-16deg); opacity: 0; }
          14% { opacity: 0.2; }
          86% { opacity: 0.16; }
          100% { top: calc(100% + 190px); transform: translateX(18px) rotate(24deg); opacity: 0; }
        }
        .coffee-falling-bean {
          display: block; width: 11px; height: 18px; border-radius: 60% 40% 60% 40%;
          background: linear-gradient(135deg, #a66b3f, #4a2a1d 68%);
          box-shadow: inset 2px 1px 2px rgba(245, 216, 174, .45), 0 2px 5px rgba(43, 29, 22, .16);
        }
        .coffee-falling-bean::after {
          content: ''; position: absolute; top: 16%; bottom: 16%; left: 50%; width: 1px;
          background: rgba(238, 205, 161, .85); transform: rotate(18deg);
        }
        .coffee-falling-bean-small { width: 8px; height: 13px; }
        @media (prefers-reduced-motion: reduce) {
          [data-home-decorations] { display: none; }
        }
      `}</style>

      {/* HERO BANNER - GIỮ NGUYÊN GỐC */}
      <section className="relative w-full h-screen min-h-screen flex items-center justify-center text-center overflow-hidden">
        <MediaImage src="https://images.unsplash.com/photo-1554118811-1e0d58224f24?q=80&w=1920&auto=format&fit=crop"
          fallback={cafeFallback} alt="" loading="eager" fetchPriority="high" deliveryWidth={1920}
          className="absolute inset-0 w-full h-full object-cover object-center" />
        <div className="absolute inset-0 bg-stone-950/65" />
        <div className="relative z-10 max-w-4xl mx-auto px-6 space-y-5 text-white">
          <p className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.4em] text-[var(--color-accent)] drop-shadow-md">
            Cà phê tại Đà Nẵng
          </p>
          <h1 className="text-5xl sm:text-7xl font-serif font-bold tracking-tight text-white drop-shadow-xl leading-tight">
            {STORE_NAME}
          </h1>
          <p className="text-stone-200 text-base sm:text-lg max-w-xl mx-auto drop-shadow font-light leading-relaxed">
            Thưởng thức hương vị cà phê thủ công tinh tế trong không gian hiện đại và sang trọng.
          </p>
          <div className="pt-4">
            <button
              onClick={handleScrollToBestSellers}
              className="btn-accent font-bold rounded-full text-sm uppercase tracking-wider transition-all duration-300 shadow-xl active:scale-95 px-8 py-3.5"
            >
              Khám Phá Menu
            </button>
          </div>
        </div>
      </section>

      {/* WRAPPER BAO BỌC 3 TẦNG ĐỂ RẢI ANIMATION MÀ KHÔNG ĐỔI MÀU NỀN */}
      <div className="relative w-full">
        
        {/* LỚP HOẠT ẢNH TRANG TRÍ (Mây, Lá, Chồn, Cá) NẰM KÍN ĐẰNG SAU (z-0) */}
        {/* Opacity rất thấp để không tranh giành spotlight với sản phẩm */}
        <div data-home-decorations aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          <CoffeeSprig className="absolute left-[8%] top-0 w-20 sm:w-28" style={{ animation: 'coffeeSprigDrift 72s linear infinite' }} />
          <CoffeeSprig className="absolute right-[12%] top-0 w-16 sm:w-24 opacity-80" style={{ animation: 'coffeeSprigDrift 86s linear infinite -37s' }} />
          <span className="coffee-falling-bean absolute left-[22%] top-0" style={{ animation: 'coffeeBeanDrop 38s linear infinite -7s' }} />
          <span className="coffee-falling-bean coffee-falling-bean-small absolute left-[43%] top-0" style={{ animation: 'coffeeBeanDrop 47s linear infinite -23s' }} />
          <span className="coffee-falling-bean absolute left-[68%] top-0" style={{ animation: 'coffeeBeanDrop 43s linear infinite -31s' }} />
          <span className="coffee-falling-bean coffee-falling-bean-small absolute left-[86%] top-0" style={{ animation: 'coffeeBeanDrop 52s linear infinite -42s' }} />
        </div>

        {/* ======================================= */}
        {/* NỘI DUNG 3 CAROUSEL GỐC CỦA CẬU (z-10)  */}
        {/* ======================================= */}
        
        <div id="best-sellers-section" className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 pt-20 sm:pt-28 scroll-mt-28">
          <TopDown60TableCarousel 
            title="Tuyệt Nhất Hương Vị" 
            subtitle="BEST SELLERS" 
            products={bestSellers} 
            section="popular"
            selectedId={selected.popular}
            onSelect={(id) => selectProduct('popular', id)}
            onOpen={openProduct}
            isLoading={isLoading}
            align="left" 
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-12 border-t border-[var(--color-border)] my-4" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-4">
          <TopDown60TableCarousel 
            title="Sáng Tạo Mới Nhất" 
            subtitle="MÓN MỚI TRÌNH LÀNG" 
            products={latestProducts} 
            section="latest"
            selectedId={selected.latest}
            onSelect={(id) => selectProduct('latest', id)}
            onOpen={openProduct}
            isLoading={isLoading}
            align="right" 
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-12 border-t border-[var(--color-border)] my-4" />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-4">
          <TopDown60TableCarousel 
            title="Nên Thử" 
            subtitle="ĐƯỢC YÊU THÍCH NHẤT" 
            products={recommendedProducts} 
            section="rated"
            selectedId={selected.rated}
            onSelect={(id) => selectProduct('rated', id)}
            onOpen={openProduct}
            isLoading={isLoading}
            align="left" 
          />
        </div>

        <div className="relative z-10 max-w-7xl mx-auto px-6 lg:px-12 border-t border-[var(--color-border)] my-4" />
      </div>

      {/* FLIPBOOK SECTION GỐC */}
      <div id="bang-tin" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 pb-20 flex justify-center">
        <News3DFlipBook onOpenArticle={openArticle} initialPage={saved?.journalPage} />
      </div>

    </div>
  );
};

export default CustomerHomePage;
