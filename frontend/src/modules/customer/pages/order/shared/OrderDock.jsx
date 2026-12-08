import { useId } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Bell, CheckCheck, ShoppingBag, X } from 'lucide-react';

export default function OrderDock({ order, cartLabel, notificationLabel, notificationTitle, emptyMessage }) {
  const {
    notifDropdownRef, isNotifOpen, notifications, unreadCount, bellRinging, setNotifications, handleToggleNotif,
    circleCartRef, isCartOpen, setIsCartOpen, cartBump, totalCartItemsCount,
  } = order;
  const panelId = useId();
  const reducedMotion = useReducedMotion();
  const panelIdle = { opacity: 0, y: reducedMotion ? 0 : 12, scale: reducedMotion ? 1 : .97 };
  const bumpCart = cartBump && !reducedMotion;

  return (
    <div ref={notifDropdownRef} className="coffee-order-dock" onKeyDown={(event) => {
      if (event.key === 'Escape' && isNotifOpen) {
        handleToggleNotif();
        event.currentTarget.querySelector('[aria-controls]')?.focus();
      }
    }}>
      <motion.button type="button"
        animate={{ rotate: bellRinging && !reducedMotion ? [0, -18, 18, -14, 14, -6, 6, 0] : 0 }}
        transition={{ duration: .7 }}
        onClick={() => {
          if (!isNotifOpen) setIsCartOpen(false);
          handleToggleNotif();
        }}
        aria-label={notificationLabel} aria-expanded={isNotifOpen} aria-controls={isNotifOpen ? panelId : undefined}
        className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#E0C9AD] bg-[#FFFAF1] text-[#3D291D] shadow-lg hover:border-[#B78E68]">
        <Bell size={21} aria-hidden="true" />
        {unreadCount > 0 && (
          <span aria-hidden="true" className="absolute -right-1 -top-1 min-w-5 rounded-full border-2 border-[#FAF6EE] bg-[#C6A15B] px-1 text-[10px] font-black text-[#1C140E]">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </motion.button>
      <span className="sr-only" role="status">{unreadCount ? unreadCount + ' thông báo đơn hàng mới' : ''}</span>

      <motion.button type="button" ref={circleCartRef} aria-label={cartLabel} aria-expanded={isCartOpen}
        whileHover={reducedMotion ? undefined : { scale: 1.07 }} whileTap={reducedMotion ? undefined : { scale: .92 }}
        animate={bumpCart ? { scale: [1, 1.32, .88, 1.12, 1], rotate: [0, -14, 12, -6, 0] } : { scale: 1, rotate: 0 }}
        transition={{ duration: .48 }}
        onClick={() => {
          if (isNotifOpen) handleToggleNotif();
          setIsCartOpen((previous) => !previous);
        }}
        className="relative flex h-16 w-16 items-center justify-center rounded-full border-2 border-[#C6A15B]/50 bg-[#1C140E] text-[#C6A15B] shadow-[0_14px_30px_-6px_rgba(28,20,14,0.48)]">
        {bumpCart && <motion.span aria-hidden="true" initial={{ scale: .9, opacity: .85 }}
          animate={{ scale: 1.75, opacity: 0 }} transition={{ duration: .5 }}
          className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#C6A15B]" />}
        {isCartOpen ? <X size={24} aria-hidden="true" /> : <ShoppingBag size={24} aria-hidden="true" />}
        {totalCartItemsCount > 0 && (
          <motion.span key={totalCartItemsCount} initial={{ scale: reducedMotion ? 1 : .5 }} animate={{ scale: 1 }}
            className="absolute -right-1 -top-1 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-[#FAF6EE] bg-[#C6A15B] px-1.5 text-xs font-black text-[#1C140E]">
            {totalCartItemsCount}
          </motion.span>
        )}
      </motion.button>

      <AnimatePresence>
        {isNotifOpen && (
          <motion.section id={panelId} aria-label={notificationTitle} className="coffee-order-notifications"
            initial={panelIdle} animate={{ opacity: 1, y: 0, scale: 1 }} exit={panelIdle} transition={{ duration: .18 }}>
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EADFCF] bg-[#F5E8D5] px-4 py-3">
              <h2 className="text-sm font-bold">{notificationTitle}</h2>
              {notifications.length > 0 && (
                <button type="button" onClick={() => setNotifications([])}
                  className="flex items-center gap-1 text-xs font-bold text-[#6D574A] hover:text-red-700">
                  <CheckCheck size={14} aria-hidden="true" /> Xóa hết
                </button>
              )}
            </header>
            {notifications.length ? (
              <ul className="max-h-[min(20rem,55dvh)] divide-y divide-[#F3ECE1] overflow-y-auto">
                {notifications.map((notification) => (
                  <li key={notification.id} className="px-4 py-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-1">
                      <strong>{notification.title}</strong>
                      <span className="text-xs text-[#6D574A]">{notification.time}</span>
                    </div>
                    <p className="mt-0.5 break-words text-[#5A4333]">{notification.message}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-5 text-center text-sm">
                <p className="font-bold">Chưa có thông báo mới</p>
                <p className="mt-1 text-xs text-[#6D574A]">{emptyMessage}</p>
              </div>
            )}
          </motion.section>
        )}
      </AnimatePresence>
    </div>
  );
}
