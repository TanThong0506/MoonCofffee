import { STORE_NAME } from '../../../config/storeBrand';
import React, { useState, useEffect, forwardRef, useRef, useCallback } from 'react';
import HTMLFlipBook from 'react-pageflip';
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from 'framer-motion';
import '../components/customerAreaDeck.css';
import { publicNewsApi } from '../../../api/public/publicNewsApi';
import { publicAreasApi } from '../../../api/public/publicAreasApi';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_IMAGE } from '../../../components/imageDelivery';
import { newsId, newsPhotos, newsThumbnailKey } from '../components/newsPresentation';

let cachedNews;
let cachedAreas;

const readEntries = (response) => {
  const data = response?.result ?? response?.data?.data ?? response?.data ?? response;
  const entries = data?.content ?? data;
  return Array.isArray(entries) ? entries : [];
};

// --- COMPONENT TIN TỨC ---
const NewsItem = ({ news, onClick }) => {
  const itemRef = useRef(null);
  const [cover] = newsPhotos(news);
  const imageKey = newsThumbnailKey(newsId(news));

  useEffect(() => {
    const el = itemRef.current;
    if (!el) return;

    const stopPropagation = (e) => e.stopPropagation();
    el.addEventListener('mousedown', stopPropagation);
    el.addEventListener('touchstart', stopPropagation);

    return () => {
      el.removeEventListener('mousedown', stopPropagation);
      el.removeEventListener('touchstart', stopPropagation);
    };
  }, []);

  const handleClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (newsId(news) != null) onClick(news, cover ? e.currentTarget.querySelector('img') : e.currentTarget);
  };

  return (
    <button type="button"
      ref={itemRef}
      onClick={handleClick}
      data-catalog-image={cover ? undefined : imageKey}
      className="group cursor-pointer flex items-center gap-3.5 py-3 border-b border-dotted border-[#BFA88E] last:border-b-0 hover:bg-[#DFCBB5]/50 transition-colors rounded-sm px-2 -mx-2 relative z-50 shrink-0 text-left"
    >
      <span className="w-16 h-16 sm:w-18 sm:h-18 rounded-sm shadow-sm overflow-hidden bg-[#F5EBE0] border border-[#CBB399] shrink-0 pointer-events-none p-0.5">
        <MediaImage
          src={cover || DEFAULT_IMAGE}
          deliveryWidth={240}
          alt=""
          data-catalog-image={cover ? imageKey : undefined}
          className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700" 
        />
      </span>
      <span className="flex-1 min-w-0 space-y-1 pointer-events-none">
        <span className="block text-[11px] sm:text-xs font-bold text-[#8C6228] tracking-widest uppercase font-sans">
          {news.createdAt ? new Date(news.createdAt).toLocaleDateString('vi-VN') : "Tin mới"}
        </span>
        <span className="text-xs sm:text-sm font-bold text-[#231610] group-hover:text-[#8C6228] transition-colors leading-snug line-clamp-2 font-sans">
          {news.title}
        </span>
      </span>
    </button>
  );
};

// --- BÌA TRƯỚC SÁCH ---
const Cover = forwardRef((props, ref) => {
  return (
    <div className="demoPage page-cover bg-[#2B1D16] text-[#FFFEFB] flex flex-col relative noise-texture-dark h-full w-full overflow-hidden" ref={ref} data-density="hard">
      <div className="absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-black/70 via-black/30 to-transparent z-10 pointer-events-none" />
      <div className="absolute inset-y-0 left-8 w-[1px] bg-white/10 z-10 pointer-events-none" />
      <div className="absolute top-0 right-6 sm:right-8 w-8 sm:w-10 h-28 sm:h-32 bg-[#C6A15B] shadow-[2px_4px_10px_rgba(0,0,0,0.4)] z-0 bookmark-cut pointer-events-none" />
      
      <div className="flex-1 m-4 sm:m-8 ml-8 sm:ml-12 border-2 border-[#C6A15B]/40 flex flex-col items-center justify-center p-5 sm:p-6 text-center relative z-20 bg-[#3D281C] rounded-sm shadow-2xl pointer-events-none">
        <div className="absolute top-3 left-3 w-4 h-4 border-t-2 border-l-2 border-[#E3CC9A]/60" />
        <div className="absolute top-3 right-3 w-4 h-4 border-t-2 border-r-2 border-[#E3CC9A]/60" />
        <div className="absolute bottom-3 left-3 w-4 h-4 border-b-2 border-l-2 border-[#E3CC9A]/60" />
        <div className="absolute bottom-3 right-3 w-4 h-4 border-b-2 border-r-2 border-[#E3CC9A]/60" />
        
        <h1 className="text-4xl sm:text-5xl font-serif font-bold text-[#FFFEFB] mb-4 sm:mb-6 leading-tight drop-shadow-lg tracking-tight">
          Cà phê <br/> & Thư giãn
        </h1>
        <div className="w-16 sm:w-20 h-[1px] bg-[#E3CC9A]/60 mb-4 sm:mb-6" />
        <span className="text-xs tracking-[0.3em] uppercase text-[#E3CC9A] font-bold font-sans">
          BẢNG TIN HÀNG NGÀY
        </span>
      </div>
    </div>
  );
});

// --- TRANG SÁCH GIẤY ---
const Page = forwardRef((props, ref) => {
  const isLeftPage = props.number % 2 !== 0;
  return (
    <div className="demoPage bg-[#EFE3CD] text-[#231610] flex flex-col relative noise-texture-light h-full w-full overflow-hidden" ref={ref} data-density="soft">
      <div className="absolute inset-0 shadow-[inset_0_0_45px_rgba(105,75,48,0.22)] pointer-events-none z-0" />
      <div className={`absolute inset-y-0 w-10 sm:w-14 pointer-events-none z-10 ${isLeftPage ? 'right-0 bg-gradient-to-l from-black/15 via-black/5 to-transparent' : 'left-0 bg-gradient-to-r from-black/15 via-black/5 to-transparent'}`} />
      
      <div className="flex-1 p-5 sm:p-7 flex flex-col h-full z-20 relative overflow-hidden">
        <div className="pb-2.5 sm:pb-3 border-b border-dotted border-[#BFA88E] mb-3 text-center relative pointer-events-none shrink-0">
          <h2 className="text-xl sm:text-2xl font-bold font-sans text-[#231610] tracking-tight">Bảng tin hôm nay</h2>
          <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#7A5F45] mt-0.5 block font-sans">TRANG {props.number}</span>
        </div>
        
        <div className="flex-1 flex flex-col justify-start gap-1.5 overflow-hidden min-h-0">
          {props.children}
        </div>
        
        <div className="pt-2 border-t border-dotted border-[#BFA88E] mt-auto text-center pointer-events-none shrink-0">
          <span className="text-[10px] sm:text-[11px] text-[#7A5F45] italic font-sans">{STORE_NAME}</span>
        </div>
      </div>
    </div>
  );
});

// --- BÌA SAU SÁCH ---
const BackCover = forwardRef((props, ref) => {
  return (
    <div className="demoPage page-cover bg-[#2B1D16] text-[#FFFEFB] relative flex flex-col noise-texture-dark h-full w-full overflow-hidden" ref={ref} data-density="hard">
      <div className="absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-black/70 via-black/30 to-transparent z-10 pointer-events-none" />
      <div className="absolute inset-y-0 right-8 w-[1px] bg-white/10 z-10 pointer-events-none" />
      
      <div className="flex-1 m-5 sm:m-8 mr-8 sm:mr-12 border-2 border-[#C6A15B]/40 flex flex-col items-center justify-center p-5 sm:p-6 text-center relative z-20 bg-[#3D281C] rounded-sm shadow-2xl pointer-events-none">
        <div className="mb-3 sm:mb-4 text-[#E3CC9A] text-4xl sm:text-5xl">☕</div>
        <h3 className="text-xl sm:text-2xl font-bold font-sans text-[#FFFEFB] mb-2 tracking-tight">
          Hết tin rồi nhé!
        </h3>
        <p className="text-[#E3CC9A]/90 text-xs sm:text-sm leading-relaxed tracking-wide font-sans font-normal">
          Cảm ơn bạn đã đón đọc Bảng tin {STORE_NAME}. <br/> Hẹn gặp lại bạn ở bài viết sau!
        </p>
      </div>
    </div>
  );
});

// --- BỘ THẺ KHÔNG GIAN ---
function AreaDeckCard({ area, offset, direction, reducedMotion, onSelect }) {
  const present = useIsPresent();
  const centered = offset === 0;
  const name = area.name || area.areaName;
  const outside = (side) => ({ x: side < 0 ? '-68%' : '68%', scale: .68, opacity: 0 });

  return (
    <motion.div className="coffee-area-deck-slide" custom={direction}
      variants={{ enter: outside, leave: (side) => outside(-side) }}
      initial={reducedMotion ? false : 'enter'} exit="leave"
      animate={{ x: `${offset * 31}%`, scale: centered ? 1 : .72, opacity: centered ? 1 : .48 }}
      transition={{ duration: reducedMotion ? 0 : .44, ease: [.3, .08, .23, 1] }}
      style={{ zIndex: present && centered ? 2 : 1 }}>
      <button type="button" className="coffee-area-deck-card" data-current={centered}
        aria-pressed={centered} aria-label={(centered ? 'Đang xem ' : 'Xem ') + name}
        disabled={!present} aria-hidden={!present || undefined} onClick={onSelect}>
        <MediaImage src={area.imageUrl || DEFAULT_IMAGE} alt="" deliveryWidth={1000} />
        <span className="coffee-area-deck-copy">
          <strong>{name}</strong>
          {area.description?.trim() && <span>{area.description}</span>}
        </span>
      </button>
    </motion.div>
  );
}

const AreaCardDeck = ({ areas }) => {
  const [slide, setSlide] = useState({ position: 0, direction: 1 });
  const reducedMotion = useReducedMotion();
  const count = areas.length;
  const offsets = count > 2 ? [-1, 0, 1] : count === 2 ? [0, 1] : [0];

  const move = (offset) => {
    if (offset === 0 || count < 2) return;
    const direction = count === 2 ? 1 : offset;
    setSlide(({ position }) => ({ position: position + direction, direction }));
  };

  return (
    <div className="coffee-area-deck" data-single={count === 1} onKeyDown={(event) => {
      if (count < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
      event.preventDefault();
      move(event.key === 'ArrowLeft' ? -1 : 1);
    }}>
      <AnimatePresence initial={false} custom={slide.direction}>
        {offsets.map((offset) => {
          const position = slide.position + offset;
          const area = areas[((position % count) + count) % count];
          return <AreaDeckCard key={position + '-' + area.id} area={area} offset={offset} direction={slide.direction}
            reducedMotion={reducedMotion} onSelect={() => move(offset)} />;
        })}
      </AnimatePresence>
    </div>
  );
};

// --- COMPONENT CHÍNH ---
const News3DFlipBook = ({ onOpenArticle, initialPage = 0 }) => {
  const bookRef = useRef(null);
  const sectionRef = useRef(null);
  const autoFlipTimer = useRef(null);
  const reducedMotion = useReducedMotion();
  
  const [screenWidth, setScreenWidth] = useState(() => window.innerWidth || 1200);

  const [newsList, setNewsList] = useState(cachedNews ?? []);
  const [areasList, setAreasList] = useState(cachedAreas ?? []);
  const [isLoadingNews, setIsLoadingNews] = useState(cachedNews === undefined);
  const [isLoadingAreas, setIsLoadingAreas] = useState(cachedAreas === undefined);

  const [isBookReady, setIsBookReady] = useState(false);
  const [showBook, setShowBook] = useState(() => initialPage > 0 || typeof IntersectionObserver === 'undefined');
  const [hasAutoOpened, setHasAutoOpened] = useState(initialPage > 0);
  const [currentPage, setCurrentPage] = useState(initialPage);

  const itemsPerPage = 4;

  useEffect(() => {
    let resizeTimer;
    const handleResize = () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => setScreenWidth(window.innerWidth || 1200), 100);
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      window.clearTimeout(resizeTimer);
      window.clearTimeout(autoFlipTimer.current);
    };
  }, []);

  const isMobile = screenWidth < 768;

  const getBookDimensions = () => {
    const currentW = Math.max(screenWidth, 320);
    if (isMobile) {
      const calculatedWidth = Math.max(280, Math.min(currentW - 20, 440));
      return { 
        width: calculatedWidth, 
        height: Math.max(400, Math.round(calculatedWidth * 1.45)) 
      };
    }
    return { width: 460, height: 620 };
  };

  const dimensions = getBookDimensions();

  useEffect(() => {
    const section = sectionRef.current;
    if (showBook || !section) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        observer.disconnect();
        setShowBook(true);
      }
    }, { rootMargin: '320px' });
    observer.observe(section);
    return () => observer.disconnect();
  }, [showBook]);

  // 1. FETCH API TIN TỨC PUBLIC
  useEffect(() => {
    let isMounted = true;
    const fetchNews = async () => {
      try {
        const response = await publicNewsApi.getAll();
        if (isMounted) {
          cachedNews = readEntries(response);
          setNewsList(cachedNews);
        }
      } catch (err) {
        console.error("Lỗi kết nối API tin tức:", err);
        if (isMounted) setNewsList(cachedNews ?? []);
      } finally {
        if (isMounted) setIsLoadingNews(false);
      }
    };
    fetchNews();
    return () => { isMounted = false; };
  }, []);

  // 2. FETCH API KHÔNG GIÁN QUÁN (PUBLIC AREAS)
  useEffect(() => {
    let isMounted = true;
    const fetchAreas = async () => {
      try {
        const response = await publicAreasApi.getAllAreas();
        if (isMounted) {
          cachedAreas = readEntries(response);
          setAreasList(cachedAreas);
        }
      } catch (err) {
        console.error("Lỗi kết nối API khu vực:", err);
        if (isMounted) setAreasList(cachedAreas ?? []);
      } finally {
        if (isMounted) setIsLoadingAreas(false);
      }
    };
    fetchAreas();
    return () => { isMounted = false; };
  }, []);

  const triggerFlip = useCallback(() => {
    if (!hasAutoOpened && bookRef.current) {
      const pageFlipInstance = bookRef.current.pageFlip();
      if (pageFlipInstance) {
        setHasAutoOpened(true);
        autoFlipTimer.current = window.setTimeout(() => {
          try {
            if (pageFlipInstance.getCurrentPageIndex() === 0) {
              pageFlipInstance.flipNext();
            }
          } catch (e) {
            console.log("Flip error:", e);
          }
        }, 300);
      }
    }
  }, [hasAutoOpened]);

  useEffect(() => {
    if (reducedMotion || !isBookReady || hasAutoOpened) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && isBookReady && !hasAutoOpened) {
          triggerFlip();
        }
      },
      { threshold: 0.25 }
    );

    if (sectionRef.current) observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [isBookReady, hasAutoOpened, reducedMotion, triggerFlip]);

  const onBookInit = useCallback(() => {
    setIsBookReady(true);
  }, []);

  const handlePageFlip = useCallback((e) => {
    if (e && typeof e.data === 'number') {
      setCurrentPage(e.data);
    }
  }, []);

  const pages = [];
  for (let i = 0; i < newsList.length; i += itemsPerPage) {
    pages.push(newsList.slice(i, i + itemsPerPage));
  }
  
  if (pages.length === 0) {
    pages.push([]); 
  } else if (pages.length % 2 !== 0) {
    pages.push([]); 
  }

  const totalPages = pages.length + 2;

  const getTranslateClass = () => {
    if (isMobile) return 'translate-x-0';
    if (currentPage === 0) {
      return '-translate-x-[25%]';
    }
    if (currentPage >= totalPages - 1) {
      return 'translate-x-[25%]';
    }
    return 'translate-x-0';
  };

  return (
    <div className="w-full flex flex-col items-center space-y-16 sm:space-y-20 py-6">
      
      {/* ================= PHẦN 1: BẢNG TIN FLIPBOOK 3D ================= */}
      <section ref={sectionRef} className="notranslate bg-transparent font-sans w-full flex flex-col items-center justify-center relative p-0 m-0 min-h-[580px] sm:min-h-[680px] overflow-hidden">
        <style>{`
          .noise-texture-light {
            background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.05'/%3E%3C/svg%3E");
          }
          .noise-texture-dark {
            background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noiseFilter'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noiseFilter)' opacity='0.06'/%3E%3C/svg%3E");
          }
          .bookmark-cut { clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 80%, 0 100%); }
        `}</style>

        <div className="mb-4 sm:mb-6 text-center z-20">
          <span className="text-[11px] sm:text-xs uppercase tracking-[0.25em] text-[#2B1D16] font-bold bg-[#EFE3CD] px-5 py-2 rounded-full border border-[#CBB399] shadow-sm font-sans">
            ✧ Kéo góc trang để lật bảng tin ✧
          </span>
        </div>

        <div className="w-full flex justify-center items-center relative z-10 px-1 sm:px-0">
          <div className={`motion-safe:transition-transform duration-500 ease-in-out ${getTranslateClass()}`}
            style={{ minHeight: dimensions.height }}>
            {showBook && !isLoadingNews && (
              <HTMLFlipBook 
                key={`flipbook-${newsList.length}-${dimensions.width}-${dimensions.height}`}
                startPage={Math.min(currentPage, totalPages - 1)}
                width={dimensions.width}
                height={dimensions.height} 
                size="fixed"
                maxShadowOpacity={0.35}
                showCover={true}
                mobileScrollSupport={true} 
                usePortrait={isMobile} 
                drawShadow={true}          
                className="mx-auto drop-shadow-[0_20px_50px_rgba(43,29,22,0.3)]" 
                style={{ margin: '0 auto', background: 'transparent' }} 
                ref={bookRef}
                flippingTime={800} 
                showPageCorners={true}
                onInit={onBookInit}
                onFlip={handlePageFlip}
              >
                <Cover />

                {pages.map((pageItems, pageIndex) => (
                  <Page key={`page-${pageIndex}`} number={pageIndex + 1}>
                    {pageItems.length > 0 ? (
                      pageItems.map((news, idx) => (
                        <NewsItem key={news.id || news.newsId || idx} news={news}
                          onClick={(article, source) => onOpenArticle(article, pageIndex + 1, source)} />
                      ))
                    ) : (
                      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center border-2 border-dashed border-[#CBB399] rounded-lg my-2 bg-[#E2D2BC]/40 font-sans">
                        <span className="text-3xl mb-3 text-[#A87A38]">☕</span>
                        <h3 className="text-lg font-bold text-[#231610] mb-1 font-sans">
                          Hôm nay chưa có tin mới
                        </h3>
                        <p className="text-xs text-[#7A5F45] max-w-[200px] leading-relaxed font-sans">
                          Đón chờ những câu chuyện cảm hứng tiếp theo từ {STORE_NAME}.
                        </p>
                      </div>
                    )}
                  </Page>
                ))}

                <BackCover />
              </HTMLFlipBook>
            )}
          </div>
        </div>
      </section>

      {/* ĐƯỜNG NỐI ÁNH KIM */}
      <div className="w-full max-w-[920px] flex items-center justify-center gap-4 px-6 opacity-60">
        <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent via-[#C6A15B] to-transparent" />
        <span className="text-[#C6A15B] text-lg font-serif">☕</span>
        <div className="flex-1 h-[1px] bg-gradient-to-r from-transparent via-[#C6A15B] to-transparent" />
      </div>

      {/* ================= PHẦN 2: KHÔNG GIAN ================= */}
      <section aria-labelledby="coffee-area-deck-title" className="w-full max-w-[1120px] font-sans flex flex-col items-center">
        <h2 id="coffee-area-deck-title" className="coffee-area-deck-title">Không gian quán</h2>

        {isLoadingAreas ? (
          <div className="text-center py-10 text-[#8C6228] text-xs uppercase tracking-widest font-bold animate-pulse font-sans">
            Đang tải dữ liệu không gian...
          </div>
        ) : areasList.length === 0 ? (
          <div className="text-center py-10 text-[#7A5F45] text-xs italic font-sans border-2 border-dashed border-[#CBB399] rounded-lg bg-[#EFE3CD]/40 max-w-md mx-auto">
            Chưa có thông tin không gian khu vực.
          </div>
        ) : (
          <AreaCardDeck areas={areasList} />
        )}
      </section>

    </div>
  );
};

export default News3DFlipBook;
