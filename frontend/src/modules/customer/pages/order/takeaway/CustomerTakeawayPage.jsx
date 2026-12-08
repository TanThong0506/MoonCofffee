import CustomerNotice from '../../../components/CustomerNotice';
import takeawayPhoto from '../../../../../assets/about/takeaway.webp';
import { useOrderBellSound } from '../hooks/useOrderBellSound';
import CatalogCover from '../../../components/CatalogCover';
import OrderMenu from '../shared/OrderMenu';
import CartFlightLayer from '../shared/CartFlightLayer';
import { useTakeawayOrder } from './useTakeawayOrder';
import { AnimatePresence } from 'framer-motion';
import { StickyNote, UserCheck, ShieldCheck, Crown, LogIn, Sparkles, UserPlus } from 'lucide-react';
import OrderDock from '../shared/OrderDock';
import OrderStoreGate from '../shared/OrderStoreGate';
import { TakeawayCheckout } from './TakeawayCheckout';
import { TakeawayComboModal } from './TakeawayComboModal';
import { TakeawayProductModal } from './TakeawayProductModal';
import React from 'react';

export const CustomerTakeawayPage = () => (
  <OrderStoreGate title="Gọi món mang về">
    <TakeawayOrderContent />
  </OrderStoreGate>
);

function TakeawayOrderContent() {
  const order = useTakeawayOrder();
  const {
    userProfile,
    staffAccount,
    loadingProfile,
    handleGoAuth,
    isCartOpen,
    setIsCartOpen,
    currentOrder,
    orders,
    setSelectedOrderId,
    localCart,
    selectedComboModal,
    setSelectedComboModal,
    selectedProductModal,
    setSelectedProductModal,
    searchTerm,
    setSearchTerm,
    flyingItems,
    isSubmittingOrder,
    bellRinging,
    toast,
    showToast,
    syncOrder,
    updateTrackedOrder,
    handleAddToCart,
    handleFlyComplete,
    handleUpdateLocalQty,
    handleRemoveFromLocalCart,
    handleSubmitTakeawayOrder,
    handleAppendTakeawayOrder,
    hideTrackedOrder,
  } = order;
  useOrderBellSound(bellRinging);

  return (
    <div className="coffee-customer-page coffee-order-page relative" data-order-dock="takeaway">
      <CartFlightLayer items={flyingItems} onComplete={handleFlyComplete} />

      {toast && <CustomerNotice {...toast} noticeKey={toast} floating />}

      <div className="coffee-customer-frame space-y-6">
        <CatalogCover title="Gọi món mang về" image={takeawayPhoto} search={searchTerm} onSearch={setSearchTerm} />

        <div className="coffee-order-context space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex-1 min-w-0">
              <aside className="relative flex items-start gap-3 overflow-hidden rounded-xl border border-[#e3c796] bg-[#fff0ce] p-3.5 pr-8 text-[#4b3020] after:absolute after:right-0 after:top-0 after:size-5 after:bg-[linear-gradient(225deg,#f7f1e7_50%,#e3c796_51%)]">
                <StickyNote size={20} className="mt-0.5 shrink-0 text-[#87532e]" aria-hidden="true" />
                <div className="min-w-0">
                  <h2 className="text-sm font-bold">Đợi món mang về</h2>
                  <p className="mt-0.5 text-sm leading-relaxed">
                    Bạn vui lòng đến bên cạnh quầy thu ngân để đợi món.
                  </p>
                </div>
              </aside>
            </div>

            <div className="coffee-order-context-actions flex flex-wrap items-center justify-end gap-2 shrink-0">
              {orders.length > 0 && (
                <button type="button" onClick={() => setIsCartOpen(true)} className="coffee-customer-pill">
                  Đơn đã gửi ({orders.length})
                </button>
              )}
            </div>
          </div>

          <div className="pt-3.5 border-t border-[#EADFCF]">
            {userProfile ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#FBF6EE] border border-[#E5DBCB] rounded-2xl px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-[#1C140E]">
                    <UserCheck size={15} className="text-emerald-600" />
                    {userProfile.fullName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-[#7A6250]">
                    <ShieldCheck size={13} className="text-[#8C6239]" />
                    Thông tin liên hệ được bảo mật
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#3D291D] text-[#C6A15B] text-[10px] font-extrabold uppercase tracking-wider">
                    <Crown size={12} /> Hạng {userProfile.rankName}
                  </span>
                </div>
              </div>
            ) : staffAccount ? (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-[#2B1D16] text-[#FAF6EE] border border-[#C6A15B]/40 rounded-2xl px-4 py-2.5">
                <div className="flex items-start sm:items-center gap-2.5 text-xs text-[#E3CC9A]/90">
                  <ShieldCheck size={16} className="text-[#C6A15B] shrink-0 mt-0.5 sm:mt-0" />
                  <span>
                    <strong className="text-[#C6A15B]">
                      Chế độ hỗ trợ ({staffAccount.fullName}):
                    </strong>{' '}
                    Đơn mang về sẽ tạo dưới dạng <strong className="text-white">Khách vãng lai</strong>.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleGoAuth('login')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#C6A15B] text-[#1C140E] text-[11px] font-extrabold shrink-0 hover:bg-[#E3CC9A] transition"
                >
                  <LogIn size={13} /> Đổi sang tài khoản Khách
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#1C140E] text-[#FAF6EE] rounded-2xl px-4 py-3">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="p-2 rounded-xl bg-[#C6A15B]/15 text-[#C6A15B] shrink-0">
                    <Sparkles size={17} />
                  </div>
                  <p className="text-xs text-[#E3CC9A]/90 leading-relaxed">
                    <strong className="text-white">
                      {loadingProfile ? 'Đang kiểm tra tài khoản...' : 'Bạn đang dùng chế độ Khách:'}
                    </strong>{' '}
                    Đăng nhập hoặc Đăng ký để{' '}
                    <span className="text-[#C6A15B] font-bold">lưu hóa đơn mang về vào lịch sử</span>.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleGoAuth('login')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#C6A15B] hover:bg-[#E3CC9A] text-[#1C140E] text-xs font-extrabold transition"
                  >
                    <LogIn size={14} /> Đăng nhập
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGoAuth('register')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#C6A15B]/60 hover:bg-white/10 text-[#E3CC9A] text-xs font-bold transition"
                  >
                    <UserPlus size={14} /> Đăng ký
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <OrderMenu search={searchTerm} onClearSearch={() => setSearchTerm('')}
          onSelectCombo={setSelectedComboModal}
          onSelectProduct={(product, initialSizeIdx) => setSelectedProductModal({ product, initialSizeIdx })} />
      </div>

      <TakeawayCheckout
        key={currentOrder?.id ?? 'draft'}
        isOpen={isCartOpen}
        setIsCartOpen={setIsCartOpen}
        userProfile={userProfile}
        staffAccount={staffAccount}
        onGoAuth={handleGoAuth}
        localCart={localCart}
        currentOrder={currentOrder}
        orders={orders}
        onSelectOrder={setSelectedOrderId}
        showToast={showToast}
        syncOrder={syncOrder}
        updateTrackedOrder={updateTrackedOrder}
        hideTrackedOrder={hideTrackedOrder}
        onUpdateLocalQty={handleUpdateLocalQty}
        onRemoveLocal={handleRemoveFromLocalCart}
        onSubmitOrder={handleSubmitTakeawayOrder}
        onAppendOrder={handleAppendTakeawayOrder}
        isSubmittingOrder={isSubmittingOrder}
      />

      <OrderDock order={order} cartLabel="Mở giỏ hàng mang về" notificationLabel="Thông báo đơn mang về"
        notificationTitle="Thông báo đơn mang về" emptyMessage="Trạng thái đơn mang về sẽ hiện ở đây." />

      <AnimatePresence>
        {selectedComboModal && (
          <TakeawayComboModal
            combo={selectedComboModal}
            onClose={() => setSelectedComboModal(null)}
            onAddToCart={handleAddToCart}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedProductModal && (
          <TakeawayProductModal
            product={selectedProductModal.product}
            initialSizeIdx={selectedProductModal.initialSizeIdx}
            onClose={() => setSelectedProductModal(null)}
            onAddToCart={handleAddToCart}
          />
        )}
      </AnimatePresence>

    </div>
  );
}
