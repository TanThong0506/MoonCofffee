import ActionNotice from '../../../../components/ActionNotice';
import LoadingState from '../../../../components/LoadingState';
import MediaImage from '../../../../components/MediaImage';
import BaristaWorkQueue from './BaristaWorkQueue';
import StaffActivityHeader from '../../../../components/StaffActivityHeader';
import StaffActivityTabs from '../shared/StaffActivityTabs';
import StaffActivityNotifications from '../shared/StaffActivityNotifications';
import {
  Ban, ChevronLeft,
  Coffee, Layers, Package, Power, RefreshCw, Search, Sparkles, Wifi, WifiOff, X,
} from 'lucide-react';
import { PRESET_REASONS } from './baristaUtils';

export default function BaristaActivityView({ state, canPrepare, canViewMenu, canToggleMenu }) {
  const {
    activeBills, loading, queueError, actionLoadingId, wsConnected, activeTab, setActiveTab,
    menuSubTab, setMenuSubTab, productsList, toppingsList, combosList, menuLoading, menuSearch,
    setMenuSearch, menuStatusFilter, setMenuStatusFilter, togglingMenuKey, notifications,
    setNotifications, showNotificationMenu, setShowNotificationMenu, notifMenuRef, cancelModal,
    cancelReason, setCancelReason, customReason, setCustomReason, toast, fetchQueue, fetchMenuItems,
    handleCancelSubmit, closeCancelModal, handleToggleMenuItem, filteredMenuItems, unreadCount,
  } = state;
  const menuOpen = canViewMenu && activeTab === 'MENU_CONTROL';

  return (
    <div className="min-h-dvh bg-[#f8f2e8] flex flex-col font-sans pb-8">
      <StaffActivityHeader title="Pha chế" rightAction={
        <StaffActivityNotifications menuRef={notifMenuRef} open={showNotificationMenu}
          onOpenChange={setShowNotificationMenu} notifications={notifications} unreadCount={unreadCount}
          onClear={() => setNotifications([])}
          onRead={(id) => setNotifications((entries) => entries.filter((entry) => entry.id !== id))} />
      } />
      <StaffActivityTabs active={menuOpen ? 'MENU_CONTROL' : 'QUEUE'} onSelect={setActiveTab} tabs={[
        { id: 'QUEUE', title: 'Bill cần pha chế', icon: Coffee, count: activeBills.length },
        ...(canViewMenu ? [{ id: 'MENU_CONTROL', title: 'Món, topping & combo', icon: Package }] : []),
      ]} />

      {/* TOAST THÔNG BÁO */}
      {toast.show && <ActionNotice {...toast} noticeKey={toast} floating />}

      {/* MODAL XÁC NHẬN HỦY MÓN / COMBO */}
      {canPrepare && cancelModal.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-200">
            <div className="p-4 bg-rose-50 border-b border-rose-100 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-rose-500 text-white rounded-xl shadow-xs">
                  <Ban size={20} />
                </div>
                <div>
                  <h3 className="font-black text-rose-800 text-lg">
                    {cancelModal.isCombo
                      ? 'Xác Nhận Hủy Combo'
                      : 'Xác Nhận Hủy Món'}
                  </h3>
                  {cancelModal.orderId && (
                    <p className="text-xs font-bold text-rose-600">
                      Bill #{cancelModal.orderId}
                    </p>
                  )}
                </div>
              </div>
              <button
                onClick={closeCancelModal}
                className="p-2 text-rose-400 hover:text-rose-600 hover:bg-rose-100 rounded-xl transition cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-100 text-sm">
                <span className="text-slate-500 font-medium">
                  Bạn đang hủy:{' '}
                </span>
                <strong className="text-slate-800 font-black">
                  {cancelModal.productName}
                </strong>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-extrabold text-slate-700">
                  Lý do hủy:
                </label>
                <div className="space-y-2">
                  {PRESET_REASONS.map((reason) => (
                    <label
                      key={reason}
                      className="flex items-center gap-2.5 p-3 rounded-xl border cursor-pointer transition hover:bg-slate-50 has-[:checked]:border-rose-400 has-[:checked]:bg-rose-50/50"
                    >
                      <input
                        type="radio"
                        name="cancelReason"
                        value={reason}
                        checked={cancelReason === reason}
                        onChange={(e) => setCancelReason(e.target.value)}
                        className="w-4 h-4 text-rose-600 accent-rose-600 cursor-pointer"
                      />
                      <span className="text-sm font-bold text-slate-700">
                        {reason}
                      </span>
                    </label>
                  ))}
                </div>

                {cancelReason === 'Khác' && (
                  <input
                    type="text"
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    placeholder="Nhập lý do chi tiết..."
                    className="w-full mt-2 p-3 bg-white border border-slate-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-rose-500 focus:border-rose-500 outline-none transition"
                    autoFocus
                  />
                )}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex gap-3">
              <button aria-label="Quay lại đơn pha chế"
                onClick={closeCancelModal}
                className="inline-grid min-w-11 place-items-center px-2 py-2.5 bg-white border border-slate-300 text-slate-600 rounded-xl text-sm font-extrabold hover:bg-slate-100 transition cursor-pointer"
              >
                <ChevronLeft size={20} aria-hidden="true" />
              </button>
              <button
                onClick={handleCancelSubmit}
                disabled={
                  actionLoadingId ===
                  `cancel-${cancelModal.source}-${cancelModal.itemId}`
                }
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl text-sm font-extrabold shadow-sm transition active:scale-95 cursor-pointer flex justify-center items-center gap-2"
              >
                {actionLoadingId ===
                `cancel-${cancelModal.source}-${cancelModal.itemId}` ? (
                  <RefreshCw size={16} className="animate-spin" />
                ) : (
                  <Ban size={16} />
                )}
                Đồng ý Hủy
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-3 pt-4 sm:px-5">
        <h2 className="min-w-0 text-lg font-bold text-slate-800">
          {menuOpen ? 'Món, topping & combo' : `Bill cần pha chế (${activeBills.length})`}
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold border ${
              wsConnected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                : 'bg-amber-50 border-amber-200 text-amber-700'
            }`}
          >
            {wsConnected ? <Wifi size={13} /> : <WifiOff size={13} />}
            <span>{wsConnected ? 'Trực tuyến' : 'Đang đồng bộ'}</span>
          </span>

          <button
            onClick={() => {
              fetchQueue(false);
              if (menuOpen) fetchMenuItems(false);
            }}
            className="px-4 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 rounded-2xl text-xs font-bold flex items-center gap-2 shadow-xs transition active:scale-95 cursor-pointer"
          >
            <RefreshCw
              size={15}
              className={
                loading || menuLoading ? 'animate-spin text-amber-500' : ''
              }
            />{' '}
            Tải lại
          </button>

        </div>
      </div>

      {/* BANNER CẢNH BÁO NẾU CHƯA CHẤM CÔNG HOẶC LỖI TẢI DỮ LIỆU */}
      {queueError && (
        <div className="mx-auto mt-4 w-full max-w-7xl px-3 sm:px-5">
          <ActionNotice type="error" message={queueError} transient={false}>
            <button type="button" className="underline" onClick={() => {
              fetchQueue(false);
              if (menuOpen) fetchMenuItems(false);
            }}>Thử lại</button>
          </ActionNotice>
        </div>
      )}

      <main className="mx-auto mt-4 w-full max-w-7xl flex-1 px-3 sm:px-5">
        {!menuOpen && <BaristaWorkQueue state={state} canPrepare={canPrepare} />}
        {menuOpen && (
          <div className="space-y-4">
            {/* Thanh điều khiển lọc & tìm kiếm */}
            <div className="bg-white p-4 rounded-3xl border border-slate-200 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              {/* Chọn Món, Topping hoặc Combo */}
              <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-2xl w-fit">
                <button
                  onClick={() => setMenuSubTab('PRODUCTS')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                    menuSubTab === 'PRODUCTS'
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Coffee size={14} />
                  <span>Món nước ({productsList.length})</span>
                </button>
                <button
                  onClick={() => setMenuSubTab('TOPPINGS')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                    menuSubTab === 'TOPPINGS'
                      ? 'bg-purple-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Sparkles size={14} />
                  <span>Topping ({toppingsList.length})</span>
                </button>
                <button
                  onClick={() => setMenuSubTab('COMBOS')}
                  className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition cursor-pointer flex items-center gap-1.5 ${
                    menuSubTab === 'COMBOS'
                      ? 'bg-violet-700 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Package size={14} />
                  <span>Combo ({combosList.length})</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 flex-1 lg:justify-end">
                {/* Lọc trạng thái bật/tắt */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => setMenuStatusFilter('ALL')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      menuStatusFilter === 'ALL'
                        ? 'bg-slate-800 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    Tất cả
                  </button>
                  <button
                    onClick={() => setMenuStatusFilter('ACTIVE')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      menuStatusFilter === 'ACTIVE'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    Đang bật
                  </button>
                  <button
                    onClick={() => setMenuStatusFilter('INACTIVE')}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                      menuStatusFilter === 'INACTIVE'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
                    }`}
                  >
                    Đã tắt / Hết
                  </button>
                </div>

                {/* Ô tìm kiếm */}
                <div className="relative w-full sm:w-64">
                  <Search
                    size={15}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    value={menuSearch}
                    onChange={(e) => setMenuSearch(e.target.value)}
                    placeholder={
                      menuSubTab === 'PRODUCTS'
                        ? 'Tìm tên món, danh mục...'
                        : menuSubTab === 'TOPPINGS'
                        ? 'Tìm tên topping...'
                        : 'Tìm tên combo, món trong combo...'
                    }
                    className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:bg-white focus:ring-2 focus:ring-slate-900 outline-none transition"
                  />
                </div>
              </div>
            </div>

            {/* Danh sách Món / Topping / Combo (Không hiển thị giá) */}
            {menuLoading && filteredMenuItems.length === 0 ? (
              <LoadingState tone="barista" variant="rows" message="Đang tải danh sách…" className="p-4 sm:p-5" />
            ) : filteredMenuItems.length === 0 ? (
              <div className="py-20 bg-white rounded-3xl border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 gap-2">
                <Layers size={42} className="opacity-20" />
                <p className="text-sm font-extrabold text-slate-600">
                  Không tìm thấy mục nào phù hợp
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredMenuItems.map((m) => {
                  const toggleKey = `${m.itemType}-${m.id}`;
                  const isBusy = togglingMenuKey === toggleKey;
                  const isActive = Boolean(m.isAvailable);
                  const isComboCard = m.itemType === 'COMBO';

                  return (
                    <div
                      key={toggleKey}
                      className={`bg-white rounded-3xl p-4 border transition-all flex items-start justify-between gap-3 shadow-2xs ${
                        isActive
                          ? 'border-slate-200 hover:border-emerald-300'
                          : 'border-rose-200 bg-rose-50/30 opacity-85'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {m.imageUrl ? (
                          <MediaImage
                            src={m.imageUrl}
                            alt={m.name}
                            className={`w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0 ${
                              !isActive ? 'grayscale' : ''
                            }`}
                          />
                        ) : (
                          <div
                            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                              m.itemType === 'TOPPING'
                                ? 'bg-purple-100 text-purple-700'
                                : isComboCard
                                ? 'bg-violet-100 text-violet-700'
                                : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {m.itemType === 'TOPPING' ? (
                              <Sparkles size={22} />
                            ) : isComboCard ? (
                              <Package size={22} />
                            ) : (
                              <Coffee size={22} />
                            )}
                          </div>
                        )}

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {isComboCard && (
                              <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-violet-100 text-violet-800 shrink-0">
                                COMBO
                              </span>
                            )}
                            <h3 className="font-black text-slate-800 text-sm truncate">
                              {m.name}
                            </h3>
                          </div>

                          {m.categoryName && (
                            <p className="text-[11px] font-bold text-slate-500 truncate mt-0.5">
                              {m.categoryName}
                            </p>
                          )}

                          {m.sizes && m.itemType === 'PRODUCT' && (
                            <p className="text-[11px] font-semibold text-slate-400 truncate mt-0.5">
                              Size: {m.sizes}
                            </p>
                          )}

                          {/* Hiển thị danh sách món con trong Combo */}
                          {isComboCard &&
                            Array.isArray(m.comboItems) &&
                            m.comboItems.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1">
                                {m.comboItems.map((sub, idx) => (
                                  <span
                                    key={`menu-combo-sub-${m.id}-${
                                      sub.comboItemId || idx
                                    }`}
                                    className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-violet-50 text-violet-900 border border-violet-200/80"
                                  >
                                    {sub.productName}
                                    {sub.sizeName &&
                                    sub.sizeName !== 'Tiêu chuẩn'
                                      ? ` (${sub.sizeName})`
                                      : ''}{' '}
                                    x{sub.unitQuantity || sub.quantity || 1}
                                  </span>
                                ))}
                              </div>
                            )}

                          <span
                            className={`inline-block mt-2 text-[10px] font-black px-2 py-0.5 rounded-full uppercase ${
                              isActive
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {isActive
                              ? 'Đang hoạt động'
                              : isComboCard
                              ? 'Tạm ngừng Combo'
                              : 'Tạm tắt / Hết hàng'}
                          </span>
                        </div>
                      </div>

                      {canToggleMenu && <button
                        onClick={() => handleToggleMenuItem(m)}
                        disabled={isBusy}
                        className={`px-3.5 py-2.5 rounded-2xl text-xs font-extrabold flex items-center gap-1.5 shrink-0 transition active:scale-95 cursor-pointer shadow-xs ${
                          isActive
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
                        }`}
                        title={
                          isActive
                            ? 'Bấm để TẮT'
                            : 'Bấm để BẬT hoạt động lại'
                        }
                      >
                        {isBusy ? (
                          <RefreshCw size={14} className="animate-spin" />
                        ) : (
                          <Power size={14} />
                        )}
                        <span>{isActive ? 'Đang bật' : 'Đã tắt'}</span>
                      </button>}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
