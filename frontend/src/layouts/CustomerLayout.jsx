import { STORE_NAME } from '../config/storeBrand';
import BrandMark from '../components/BrandMark';
import { CoffeePageLoading } from '../components/CoffeePour';
import '../modules/customer/components/customerExperience.css';
import MediaImage from '../components/MediaImage';
import { DEFAULT_AVATAR as LOCAL_AVATAR } from '../components/imageDelivery';
import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { userApi } from '../api/userApi';
import { QR_TABLE_STORAGE_KEY } from '../modules/customer/pages/order/dine-in/dineInConstants';
import CustomerAuthDialog from '../modules/auth/CustomerAuthDialog';
import CustomerNotice from '../modules/customer/components/CustomerNotice';
import CustomerChat from '../modules/customer/components/CustomerChat';
import { CustomerAuthContext } from '../modules/auth/customerAuthContext';
import { authCardPoint } from '../modules/auth/customerAuthMotion';
import { readSessionToken } from '../modules/auth/authSession';
import NotFoundForbiddenPage from '../pages/NotFoundForbiddenPage';
import { readStompMessage } from '../api/stompClient';
import { useOrderWebSocket } from '../modules/customer/pages/order/hooks/useOrderWebSocket';
import { useCheckedInTables } from '../modules/customer/pages/order/hooks/useCheckedInTables';
import { MOBILE_APP_DOWNLOADS } from '../config/mobileAppDownloads';

const CustomerLayout = () => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();
  const isHome = location.pathname === '/';
  const navigate = useNavigate();
  const [authRequest, setAuthRequest] = useState(null);
  const [portalError, setPortalError] = useState(null);
  const [sessionNotice, setSessionNotice] = useState(null);
  const menuButton = useRef(null);
  const accountTarget = useRef(null);
  const getAccountTarget = useCallback(() => authCardPoint(accountTarget.current), []);
  const authTrigger = useRef(null);
  const linkMode = new URLSearchParams(location.search).get('auth');
  const initialAuthMode = authRequest?.mode ?? (['login', 'register'].includes(linkMode) ? linkMode : null);

  const openAuth = (mode = 'login', trigger = document.activeElement, source = trigger) => {
    authTrigger.current = trigger;
    const origin = authCardPoint(source === document.body ? null : source) ?? getAccountTarget();
    setIsMenuOpen(false);
    setAuthRequest({ mode, origin });
  };

  const finishAuth = (destination) => {
    setAuthRequest(null);
    if (destination) {
      navigate(destination, { replace: Boolean(linkMode) });
    } else {
      if (linkMode) {
        const params = new URLSearchParams(location.search);
        params.delete('auth');
        navigate({ pathname: location.pathname, search: params.toString(), hash: location.hash }, { replace: true });
      }
      const trigger = authTrigger.current;
      if (trigger?.isConnected && trigger.getClientRects().length) trigger.focus({ preventScroll: true });
      else menuButton.current?.focus({ preventScroll: true });
    }
    authTrigger.current = null;
  };

  const handleAuthenticated = () => {
    const returnTo = location.state?.returnTo;
    setSessionNotice({ title: 'Đăng nhập thành công', message: 'Chào mừng bạn đã quay trở lại!' });
    finishAuth(linkMode && typeof returnTo === 'string' && /^\/(orders|profile)(?:[?#]|$)/.test(returnTo) ? returnTo : null);
  };

  useEffect(() => {
    const { customerLoggedOut, customerSignedIn, ...state } = location.state ?? {};
    if (!customerLoggedOut && !customerSignedIn) return;
    setSessionNotice(customerLoggedOut
      ? { title: 'Đăng xuất thành công', message: 'Bạn đã đăng xuất khỏi tài khoản. Hẹn gặp lại bạn!' }
      : { title: 'Đăng nhập thành công', message: 'Chào mừng bạn đã quay trở lại!' });
    navigate(`${location.pathname}${location.search}${location.hash}`, { replace: true, state });
  }, [location, navigate]);

  const [user, setUser] = useState(null);
  const customerId = user?.id;
  const checkedInTables = useCheckedInTables(customerId);
  useOrderWebSocket({
    topic: customerId && readSessionToken() ? `/topic/user/${customerId}` : null,
    onConnectionChange: (connected) => { if (connected) void checkedInTables.refresh(); },
    onMessage: (frame) => {
      const event = readStompMessage(frame);
      if (event?.type === 'BOOKING_REMINDER' && event.message) {
        const reminderKey = `reminded_booking_${event.bookingId}`;
        if (!sessionStorage.getItem(reminderKey)) {
          sessionStorage.setItem(reminderKey, '1');
          setSessionNotice({ title: event.title || 'Nhắc lịch đặt bàn', message: event.message, type: 'info' });
        }
      }
      if (event?.message && ['BOOKING_APPROVED', 'BOOKING_PAID_APPROVED', 'BOOKING_PAYMENT_REVIEW'].includes(event.type)) {
        setSessionNotice({
          title: event.type === 'BOOKING_PAYMENT_REVIEW' ? 'Lịch đặt cần đối soát' : 'Đã xác nhận đặt bàn',
          message: event.message,
          type: event.type === 'BOOKING_PAYMENT_REVIEW' ? 'error' : 'success',
        });
      }
      if (event?.type === 'BOOKING_CHECKED_IN' || event?.type === 'BOOKING_TABLE_CHANGED') {
        void checkedInTables.refresh();
      }
      if (event?.type === 'BOOKING_CHECKED_IN') {
        setSessionNotice({ title: 'Đã nhận bàn', message: `Mở mục Gọi món để vào ${event.tableName || 'bàn của bạn'}.`, type: 'success' });
      }
    },
  });
  const [savedQrTableId, setSavedQrTableId] = useState(() =>
    typeof window !== 'undefined'
      ? localStorage.getItem(QR_TABLE_STORAGE_KEY)
      : null
  );

  // 🛠️ HÀM BÓC TÁCH DỮ LIỆU THÔNG MINH
  const extractUserData = useCallback((rawObj) => {
    if (!rawObj || typeof rawObj !== 'object') return { name: '', avatar: '' };

    let target = rawObj;
    if (target.data && typeof target.data === 'object') target = target.data;
    if (target.result && typeof target.result === 'object') target = target.result;
    if (target.user && typeof target.user === 'object') target = target.user;
    if (target.staff && typeof target.staff === 'object') target = target.staff;
    if (target.employee && typeof target.employee === 'object') target = target.employee;

    const name = target.fullName || target.name || target.employeeName || target.staffName || target.username || target.email || target.phone || '';
    const avatar = target.avatar || target.avatarUrl || '';
    return { name, avatar, id: target.id ?? target.userId ?? null };
  }, []);

  // Đồng bộ thông tin người dùng từ LocalStorage và API
  const fetchProfile = useCallback(async () => {
    const token = readSessionToken();
    const rawUserStr = localStorage.getItem('user_info') || localStorage.getItem('user') || localStorage.getItem('userInfo');
    
    let currentName = '';
    let currentAvatar = '';
    let currentId = null;

    if (rawUserStr) {
      try {
        const parsed = JSON.parse(rawUserStr);
        const extracted = extractUserData(parsed);
        currentName = extracted.name;
        currentAvatar = extracted.avatar;
        currentId = extracted.id;
      } catch (e) {
        console.error("Lỗi đọc user_info từ localStorage:", e);
      }
    }

    if (currentName) {
      setUser({
        name: currentName.toUpperCase(),
        avatar: currentAvatar || LOCAL_AVATAR,
        id: token ? currentId : null,
      });
    }

    if (token) {
      try {
        const res = await userApi.getProfile();
        if (token !== readSessionToken()) return;
        const extracted = extractUserData(res?.data || res);
        
        const apiName = extracted.name || currentName;
        const apiAvatar = extracted.avatar || currentAvatar;

        if (apiName) {
          setUser({
            name: apiName.toUpperCase(),
            avatar: apiAvatar || LOCAL_AVATAR,
            id: extracted.id ?? currentId,
          });
        }
      } catch (err) {
        console.warn("getProfile API chưa lấy dữ liệu mới, giữ nguyên dữ liệu từ LocalStorage.");
      }
    } else if (!currentName) {
      setUser(null);
    }
  }, [extractUserData]);

  // Đồng bộ mã bàn QR đã quét mỗi khi đổi trang hoặc storage thay đổi
  const syncSavedQrTable = useCallback(() => {
    try {
      setSavedQrTableId(localStorage.getItem(QR_TABLE_STORAGE_KEY));
    } catch {
      setSavedQrTableId(null);
    }
  }, []);

  useLayoutEffect(() => {
    if (!document.documentElement.dataset.catalogTransition) {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [location.pathname]);

  useEffect(() => {
    syncSavedQrTable();
    setIsMenuOpen(false);
  }, [location.pathname, syncSavedQrTable]);

  useEffect(() => {
    const handleSyncAll = () => {
      fetchProfile();
      syncSavedQrTable();
    };

    handleSyncAll();
    window.addEventListener('authChange', handleSyncAll);
    window.addEventListener('profileUpdated', handleSyncAll);
    window.addEventListener('storage', handleSyncAll);
    return () => {
      window.removeEventListener('authChange', handleSyncAll);
      window.removeEventListener('profileUpdated', handleSyncAll);
      window.removeEventListener('storage', handleSyncAll);
    };
  }, [fetchProfile, syncSavedQrTable]);

  const [onlyTable] = checkedInTables.tables;
  let orderLink = savedQrTableId
    ? { id: 'order', name: `Gọi món (Bàn #${savedQrTableId})`, path: `/order/table/${savedQrTableId}` }
    : { id: 'order', name: 'Gọi món', path: '/order' };
  if (checkedInTables.tables.length > 1) {
    orderLink = { id: 'order', name: `Gọi món (${checkedInTables.tables.length} bàn)`, path: '/order/checked-in' };
  } else if (onlyTable) {
    orderLink = { id: 'order', name: `Gọi món (${onlyTable.tableName})`, path: `/order/checked-in/${onlyTable.bookingId}` };
  }

  const getMenuItems = () => {
    const baseLinks = [
      { id: 'home', name: 'Trang chủ', path: '/' },
      { id: 'menu', name: 'Thực đơn', path: '/menu' },
      orderLink,
      { id: 'booking', name: 'Đặt bàn', path: '/booking' },
      { id: 'about', name: 'Về chúng tôi', path: '/about' },
    ];

    if (user) {
      return [
        ...baseLinks,
        { id: 'orders', name: 'Lịch sử đơn hàng', path: '/orders' },
        { id: 'profile', name: user.name, path: '/profile' }
      ];
    } else {
      return [
        ...baseLinks,
        { id: 'login', name: 'Đăng nhập' }
      ];
    }
  };

  const menuItems = getMenuItems();
  const totalItems = menuItems.length;

  const activeItemObj =
    menuItems.find(i => i.path === location.pathname) ||
    (location.pathname.startsWith('/product/') ? menuItems.find(i => i.path === '/menu') : null) ||
    (location.pathname.startsWith('/order') ? menuItems.find(i => i.id === 'order') : null);
  const activeId = activeItemObj ? activeItemObj.id : 'home';

  // 🎯 TỎA VÒNG CUNG CÂN ĐỐI
  const getArcPosition = (index) => {
    const radius = 255; 
    const startAngle = 0; 
    const endAngle = -88;  

    const angle = startAngle + (endAngle - startAngle) * (index / Math.max(1, totalItems - 1));
    return { angle, radius };
  };

  if (portalError?.locationKey === location.key) {
    return <NotFoundForbiddenPage title="404 – Sai cổng đăng nhập" message={portalError.message} />;
  }

  return (
    <div className={`customer-public-layout min-h-screen flex flex-col bg-[#FAF6EE] font-sans selection:bg-amber-600 selection:text-white relative overflow-x-hidden text-stone-900${isHome ? '' : ' coffee-customer-interior'}`}>
      {/* Overlay đóng menu */}
      {isMenuOpen && (
        <div 
          className="fixed inset-0 z-40 pointer-events-auto bg-black/40 animate-fadeIn"
          onClick={() => setIsMenuOpen(false)}
        />
      )}

      {/* LOGO CHÍNH GÓC TRÁI (z-50) */}
      <Link 
        to="/" 
        className="coffee-nav-logo fixed top-6 left-6 md:top-8 md:left-10 z-50 group flex items-center bg-[#1A120C]/95 border border-[#C6A15B]/30 p-1.5 rounded-full shadow-[0_12px_30px_rgba(0,0,0,0.35)] motion-safe:transition-[width] duration-300 ease-out w-[52px] hover:w-[246px] overflow-hidden hover:border-[#C6A15B]/80"
        title={STORE_NAME}
        aria-label={STORE_NAME + " · Trang chủ"}
      >
        <BrandMark className="size-[38px] shrink-0 motion-safe:group-hover:rotate-[360deg] motion-safe:transition-transform duration-500 ease-in-out" />
        <span className="ml-3.5 text-sm tracking-[0.15em] font-serif font-bold uppercase text-[#FFFEFB] whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity duration-300 delay-100">
          {STORE_NAME}
        </span>
      </Link>

      {/* 🟢 CỤM NÚT MENU / AVATAR GÓC PHẢI (z-50) */}
      <div className="coffee-nav-account fixed top-6 right-6 md:top-8 md:right-10 z-50">
        <div className="relative w-0 h-0">
          
          {/* NÚT AVATAR - BẤM VÀO CHUYỂN TRỰC TIẾP SANG PROFILE */}
          <div
            ref={accountTarget}
            onClick={() => {
              if (user) {
                setIsMenuOpen(false);
                navigate('/profile');
              } else {
                setIsMenuOpen(!isMenuOpen);
              }
            }}
            onPointerEnter={(event) => { if (event.pointerType === 'mouse') setIsMenuOpen(true); }}
            className="absolute top-0 right-0 translate-x-1/2 -translate-y-1/2 cursor-pointer z-50 transition-transform duration-300 hover:scale-110 active:scale-95"
          >
            {user ? (
              <div 
                title={`${user.name} - Bấm để xem trang cá nhân`}
                className={`w-12 h-12 rounded-full border-2 border-[#C6A15B] shadow-2xl overflow-hidden bg-[#2B1D16] motion-safe:transition-transform duration-250 relative ${
                  isMenuOpen ? 'ring-4 ring-[#C6A15B]/60 scale-110 border-white' : 'hover:border-[#E3CC9A]'
                }`}
              >
                <MediaImage fallback={LOCAL_AVATAR} deliveryWidth={192} src={user.avatar} alt={user.name} className="w-full h-full object-cover" />
              </div>
            ) : (
              <button 
                ref={menuButton}
                type="button"
                aria-label="Menu"
                className="w-12 h-12 rounded-2xl bg-[#2B1D16]/95 border border-[#C6A15B]/50 flex flex-col items-center justify-center gap-1.5 shadow-2xl hover:border-[#C6A15B] transition-colors duration-200"
              >
                <span className={`w-5 h-[2px] bg-[#C6A15B] motion-safe:transition-transform duration-220 ${isMenuOpen ? 'rotate-45 translate-y-[3.5px]' : ''}`} />
                <span className={`w-5 h-[2px] bg-[#C6A15B] motion-safe:transition-transform duration-220 ${isMenuOpen ? '-rotate-45 -translate-y-[3.5px]' : ''}`} />
              </button>
            )}
          </div>

          {/* 🎯 CÁC MỤC MENU CÁNH QUẠT BUNG XOÈ */}
          {menuItems.map((item, index) => {
            const isActive = item.id === activeId;
            const { angle, radius } = getArcPosition(index);

            const closedAngle = 0;
            const closedRadius = isHome ? 75 : 60;

            const currentAngle = isMenuOpen ? angle : (isActive ? closedAngle : angle);
            const currentRadius = isMenuOpen ? radius : (isActive ? closedRadius : 0);
            const currentOpacity = isMenuOpen ? 1 : (isActive ? 1 : 0);
            const pointerEvents = isMenuOpen ? 'auto' : (isActive ? 'auto' : 'none');

            return (
              <div 
                key={item.id}
                className="absolute right-0 z-40 flex items-center justify-start motion-safe:transition-[transform,opacity] duration-330 ease-[cubic-bezier(.25,.65,.25,1)]"
                style={{
                  top: '-24px', 
                  height: '48px', 
                  transformOrigin: 'right center', 
                  transform: `rotate(${currentAngle}deg) translateX(-${currentRadius}px)`, 
                  opacity: currentOpacity,
                  pointerEvents: pointerEvents,
                  transitionDelay: isMenuOpen ? `${index * 16}ms` : '0ms'
                }}
              >
                <div 
                  onClick={(e) => {
                    if (!isMenuOpen) {
                      e.preventDefault();
                      setIsMenuOpen(true);
                    } else {
                      setIsMenuOpen(false);
                    }
                  }} 
                  className="group relative cursor-pointer py-1 pl-1 flex items-center justify-start"
                >
                  {item.path && isMenuOpen && (
                    <Link
                      to={item.path}
                      aria-label={item.name}
                      className="block w-full h-full absolute inset-0 z-20"
                    />
                  )}
                  {item.id === 'login' && isMenuOpen && <button type="button" aria-haspopup="dialog"
                    aria-label={item.name} className="absolute inset-0 z-20" onClick={(event) => {
                      event.stopPropagation();
                      openAuth('login', menuButton.current, event.currentTarget);
                    }} />}
                  
                  <span data-current={isActive && !isMenuOpen ? 'true' : undefined}
                    className={`coffee-nav-label relative z-10 inline-block font-bold uppercase tracking-[0.15em] text-[11px] sm:text-xs whitespace-nowrap transition-colors duration-300 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] pb-0.5 ${
                    isActive 
                        ? 'text-[#C6A15B] font-extrabold' 
                        : 'text-[#E3CC9A] group-hover:text-[#C6A15B]'
                  }`}>
                    {item.name}

                    <span className={`absolute bottom-0 right-0 w-full h-[2px] bg-[#C6A15B] transition-transform duration-300 origin-right ease-out ${isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'}`} />
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* NỘI DUNG CHÍNH (z-10) */}
      <main lang={isHome ? undefined : 'vi'}
        className={`flex-1 w-full relative z-10${isHome ? '' : ' coffee-customer-theme'}`}>
        <CustomerAuthContext.Provider value={openAuth}>
          <React.Suspense fallback={<CoffeePageLoading />}>
            <Outlet context={{ checkedInTables }} />
          </React.Suspense>
        </CustomerAuthContext.Provider>
      </main>
      <CustomerChat hidden={Boolean(initialAuthMode || isMenuOpen)} onLogin={(trigger) => openAuth('login', trigger)} />
      {sessionNotice && <CustomerNotice type="success" {...sessionNotice} noticeKey={sessionNotice} floating onClose={() => setSessionNotice(null)} />}
      {initialAuthMode && <CustomerAuthDialog key={initialAuthMode} initialMode={initialAuthMode} origin={authRequest?.origin}
        getAccountTarget={getAccountTarget}
        onDismiss={() => finishAuth()} onAuthenticated={handleAuthenticated}
        onPortalMismatch={(message) => {
          setAuthRequest(null);
          setPortalError({ locationKey: location.key, message });
        }} />}

      {/* 🛡️ FOOTER NẰM CHÌM HẲN XUỐNG DƯỚI CÙNG (z-0) - KHÔNG BAO GIỜ CHE KHUẤT POPUP/MODAL */}
      <footer className="bg-[#2B1D16] text-[#FAF6EE] relative z-0 border-t border-[#3D281C] font-sans">
        <div className={`${isHome ? 'max-w-7xl mx-auto px-6 lg:px-12' : 'coffee-customer-frame'} py-12 lg:py-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10`}>
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <BrandMark className="size-8 shrink-0" />
              <span className="text-xl font-serif font-bold tracking-tight text-white">
                {STORE_NAME}
              </span>
            </div>
            <p className="text-xs text-[#E3CC9A]/80 leading-relaxed font-light">
              Thưởng thức hương vị cà phê thủ công đỉnh cao trong không gian nghệ thuật ấm cúng.
            </p>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-[0.25em] text-[#C6A15B]">Khám phá</h4>
            <ul className="space-y-2 text-xs text-[#FAF6EE]/80">
              <li><Link to="/" className="hover:text-[#C6A15B] transition-colors">Trang chủ</Link></li>
              <li><Link to="/menu" className="hover:text-[#C6A15B] transition-colors">Thực đơn đặc sắc</Link></li>
              <li>
                <Link
                  to={orderLink.path}
                  className="hover:text-[#C6A15B] transition-colors"
                >
                  {orderLink.path === '/order' ? 'Gọi món mang về tại quán' : orderLink.name}
                </Link>
              </li>
              <li><Link to="/booking" className="hover:text-[#C6A15B] transition-colors">Đặt bàn thưởng thức</Link></li>
              <li><Link to="/about" className="hover:text-[#C6A15B] transition-colors">Về chúng tôi</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-[0.25em] text-[#C6A15B]">Thời gian & Liên hệ</h4>
            <div className="space-y-2 text-xs text-[#FAF6EE]/80">
              <p>⏰ <span className="font-semibold text-white">07:00 - 22:30</span> (Thứ 2 - Chủ Nhật)</p>
              <p>📍 Đường Nguyễn Văn Linh, Q. Thanh Khê, Đà Nẵng</p>
              <p>📞 Hotline: <span className="text-[#C6A15B] font-bold">1900 6868</span></p>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-[0.25em] text-[#C6A15B]">Smart Experience</h4>
            <p className="text-xs text-[#E3CC9A]/80 leading-relaxed">
              Ứng dụng công nghệ trải nghiệm cà phê thông minh hàng đầu.
            </p>
            {isHome && <a
              href={MOBILE_APP_DOWNLOADS.customer}
              className="inline-flex text-xs font-semibold text-[#C6A15B] underline underline-offset-4 transition-colors hover:text-white"
              aria-label="Tải ứng dụng MoonCoffee cho Android"
            >
              Tải app để nhận nhiều tiện lợi
            </a>}
          </div>
        </div>

        <div className="border-t border-[#3D281C] py-5 px-6 text-center text-[11px] text-[#FAF6EE]/60">
          <p>© 2026 <strong className="text-[#C6A15B] font-semibold">{STORE_NAME}</strong>. All rights reserved.</p>
        </div>
      </footer>

    </div>
  );
};

export default CustomerLayout;
