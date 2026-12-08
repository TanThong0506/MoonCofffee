import React, { useState, useEffect, useCallback, useRef } from 'react';
import { baristaApi as bartenderApi } from '../../../../api/staff/staffModulesApi';
import { RefreshCw, CheckCircle2, User, Sparkles, Receipt, Package, CheckSquare, Square } from 'lucide-react';
import { createStaffStompClient } from '../shared/staffSocket';
import { extractArrayData, extractErrorMessage, resolveItemStatusBadge, PRESET_REASONS } from './baristaUtils';

export function useBaristaActivity() {
  const [baristaId, setBaristaId] = useState(null);
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [queueError, setQueueError] = useState('');
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);

  // STATE TAB VÀ FILTER
  const [activeTab, setActiveTab] = useState('QUEUE');
  const [showFullBillMap, setShowFullBillMap] = useState({});

  // STATE QUẢN LÝ BẬT / TẮT MÓN, TOPPING & COMBO
  const [menuSubTab, setMenuSubTab] = useState('PRODUCTS'); // PRODUCTS | TOPPINGS | COMBOS
  const [productsList, setProductsList] = useState([]);
  const [toppingsList, setToppingsList] = useState([]);
  const [combosList, setCombosList] = useState([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');
  const [menuStatusFilter, setMenuStatusFilter] = useState('ALL'); // ALL | ACTIVE | INACTIVE
  const [togglingMenuKey, setTogglingMenuKey] = useState(null);

  // STATE THÔNG BÁO SOCKET
  const [notifications, setNotifications] = useState([]);
  const [showNotificationMenu, setShowNotificationMenu] = useState(false);
  const notifMenuRef = useRef(null);

  // STATE MODAL HỦY MÓN / COMBO
  const [cancelModal, setCancelModal] = useState({
    show: false,
    itemId: null,
    source: null,
    productName: '',
    orderId: null,
    isCombo: false,
  });
  const [cancelReason, setCancelReason] = useState(PRESET_REASONS[0]);
  const [customReason, setCustomReason] = useState('');

  // TOAST STATE
  const [toast, setToast] = useState({
    show: false,
    message: '',
    type: 'info',
  });

  const showToast = useCallback((message, type = 'info') => {
    setToast({ show: true, message, type });
  }, []);

  useEffect(() => {
    const handleOutside = (e) => {
      if (notifMenuRef.current && !notifMenuRef.current.contains(e.target)) {
        setShowNotificationMenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // 1. LẤY BARISTA ID TỪ LOCAL STORAGE
  useEffect(() => {
    const getStoredId = () => {
      try {
        const storedUser =
          localStorage.getItem('user_info') || localStorage.getItem('user');
        if (!storedUser) return null;
        const parsed = JSON.parse(storedUser);
        return (
          parsed?.id ||
          parsed?.userId ||
          parsed?.staffId ||
          parsed?.user?.id ||
          parsed?.user?.userId
        );
      } catch {
        return null;
      }
    };

    const id = getStoredId();
    setBaristaId(id);
    if (!id) { setLoading(false); setQueueError('Không tìm thấy phiên nhân viên. Vui lòng đăng nhập lại.'); }
  }, []);

  // 2A. GỌI API LẤY DANH SÁCH BILL (MÓN LẺ + COMBO + MÓN CON TRONG COMBO, SIZE, TOPPING, ĐẶT TRƯỚC)
  const fetchQueue = useCallback(
    async (isSilent = false) => {
      if (!baristaId) return;
      try {
        if (!isSilent) setLoading(true);
        const res = await bartenderApi.getPendingBills(baristaId);
        const rawBills = extractArrayData(res);
        setQueueError('');

        const normalizedBills = rawBills.filter(bill=>['ORDER_TABLE','ORDER_DETAIL'].includes(bill.source) && Number(bill.orderId || bill.id)>0 && (bill.orderType !== 'TAKEAWAY' || bill.paymentStatus==='PAID')).map((bill) => {
          const source = bill.source;
          const orderId = bill.orderId || bill.id;
          const orderType = bill.orderType || 'DINE_IN';
          const isPreOrder = Boolean(bill.isPreOrder || bill.bookingId);
          const groupKey = `${source}-${orderId}`;

          const rawItems = Array.isArray(bill.items) ? bill.items : [];
          const normalizedItems = rawItems.filter(it=>Number(it.itemId || it.id)>0).map((it) => {
            const toppings = Array.isArray(it.toppings) ? it.toppings : [];
            const hasTopping =
              typeof it.hasTopping === 'boolean'
                ? it.hasTopping
                : toppings.length > 0;
            const toppingSummary =
              it.toppingSummary ||
              (hasTopping
                ? toppings
                    .map(
                      (t) =>
                        `${t.toppingName}${
                          t.quantity > 1 ? ` (x${t.quantity})` : ''
                        }`
                    )
                    .join(', ')
                : 'Không topping');

            const isCombo = Boolean(it.isCombo || it.comboId);
            const comboItems = Array.isArray(it.comboItems)
              ? it.comboItems.map((sub) => ({
                  comboItemId: sub.comboItemId || sub.id,
                  productId: sub.productId || null,
                  productName: sub.productName || 'Món trong combo',
                  sizeName: sub.sizeName || 'Tiêu chuẩn',
                  unitQuantity: sub.unitQuantity || 1,
                  quantity: sub.quantity || 1,
                  imageUrl: sub.imageUrl || null,
                  isCompleted: Boolean(sub.isCompleted),
                  status: String(sub.status || 'PENDING').toUpperCase(),
                }))
              : [];

            return {
              id: it.itemId || it.id,
              source: it.source || source,
              orderId,
              productId: it.productId || null,
              comboId: it.comboId || null,
              isCombo,
              comboItems,
              productName: it.productName || (isCombo ? 'Combo' : 'Món nước'),
              sizeName:
                it.sizeName || (isCombo ? 'Combo trọn gói' : 'Tiêu chuẩn'),
              quantity: it.quantity || 1,
              hasTopping,
              toppingSummary,
              toppings,
              note: it.note || '',
              status: String(it.status || 'PENDING').toUpperCase(),
              baristaName: it.baristaName || null,
              orderTime: it.orderTime || bill.orderTime,
            };
          });

          return {
            groupKey,
            orderId,
            source,
            orderType,
            orderTypeLabel: bill.orderTypeLabel || 'Tại bàn',
            paymentStatus: bill.paymentStatus || 'UNPAID',
            isPreOrder,
            bookingId: bill.bookingId || null,
            bookingTime: bill.bookingTime || null,
            bookingStatus: bill.bookingStatus || null,
            customerName: bill.customerName || null,
            tableId: bill.tableId || null,
            tableName: bill.tableName || 'Tại bàn',
            areaName: bill.areaName || 'Khu vực chung',
            orderTime: bill.orderTime,
            totalItemsCount: bill.totalItemsCount ?? normalizedItems.length,
            pendingCount:
              bill.pendingCount ??
              normalizedItems.filter((i) => i.status === 'PENDING').length,
            preparingCount:
              bill.preparingCount ??
              normalizedItems.filter((i) => i.status === 'PREPARING').length,
            completedCount:
              bill.completedCount ??
              normalizedItems.filter((i) => i.status === 'COMPLETED').length,
            items: normalizedItems,
          };
        });

        setBills(normalizedBills);
      } catch (err) {
        const errMsg = extractErrorMessage(
          err,
          'Không thể tải danh sách bill hàng đợi pha chế!'
        );
        setQueueError(errMsg);
        if (!isSilent) {
          showToast(errMsg, 'error');
        }
      } finally {
        if (!isSilent) setLoading(false);
      }
    },
    [baristaId, showToast]
  );

  // 2B. GỌI API LẤY DANH SÁCH MÓN, TOPPING & COMBO ĐỂ BẬT / TẮT HOẠT ĐỘNG
  const fetchMenuItems = useCallback(
    async (isSilent = false) => {
      if (!baristaId) return;
      try {
        if (!isSilent) setMenuLoading(true);
        const [prodRes, topRes, comboRes] = await Promise.all([
          bartenderApi.getAllProducts(baristaId),
          bartenderApi.getAllToppings(baristaId),
          bartenderApi.getAllCombos(baristaId),
        ]);
        setProductsList(extractArrayData(prodRes));
        setToppingsList(extractArrayData(topRes));
        setCombosList(extractArrayData(comboRes));
      } catch (err) {
        if (!isSilent) {
          showToast(
            extractErrorMessage(
              err,
              'Không thể tải danh sách món, topping và combo!'
            ),
            'error'
          );
        }
      } finally {
        if (!isSilent) setMenuLoading(false);
      }
    },
    [baristaId, showToast]
  );

  useEffect(() => {
    if (!baristaId) return;
    fetchQueue();
    fetchMenuItems(true);

    const interval = setInterval(() => fetchQueue(true), 15000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchQueue(true);
        if (activeTab === 'MENU_CONTROL') {
          fetchMenuItems(true);
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [baristaId, fetchQueue, fetchMenuItems, activeTab]);

  // 3. WEBSOCKET REAL-TIME (ĐỒNG BỘ PHA CHẾ / THU NGÂN / PHỤC VỤ / KHÁCH HÀNG)
  useEffect(() => {
    if (!baristaId) return;
    let stompClient = null;

    try {
      stompClient = createStaffStompClient({
        onConnect: () => {
          setWsConnected(true);

          stompClient.subscribe('/topic/bartender', (message) => {
            if (message?.body) {
              try {
                const data = JSON.parse(message.body);
                if (data.type === 'MENU_AVAILABILITY_CHANGED') {
                  fetchMenuItems(true);
                  return;
                }
                if (
                  data.message &&
                  data.type !== 'ITEM_SERVED' &&
                  data.type !== 'COMBO_SUB_ITEM_UPDATED'
                ) {
                  const newNotif = {
                    id: Date.now() + Math.random(),
                    type: data.type || 'INFO',
                    message: data.message,
                    time: new Date().toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  };
                  setNotifications((prev) => [newNotif, ...prev].slice(0, 30));
                  showToast(newNotif.message, 'info');
                }
              } catch {
                // Bỏ qua
              }
              fetchQueue(true);
            }
          });

          stompClient.subscribe('/topic/menu-updates', (message) => {
            if (message?.body) {
              fetchMenuItems(true);
            }
          });

          stompClient.subscribe('/topic/cashiers', (message) => {
            if (message?.body) fetchQueue(true);
          });

          stompClient.subscribe('/topic/waiters', (message) => {
            if (message?.body) fetchQueue(true);
          });
        },
        onDisconnect: () => setWsConnected(false),
        onStompError: () => setWsConnected(false),
        onWebSocketError: () => setWsConnected(false),
      });
      stompClient.activate();
    } catch {
      setWsConnected(false);
    }

    return () => {
      setWsConnected(false);
      if (stompClient) {
        try {
          stompClient.deactivate();
        } catch {
          // Bỏ qua
        }
      }
    };
  }, [baristaId, fetchQueue, fetchMenuItems, showToast]);

  const toggleShowFullBill = (groupKey) => {
    setShowFullBillMap((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  // 4. BẮT ĐẦU PHA CHẾ MÓN LẺ / COMBO TRONG BILL
  const handleStartItem = async (item) => {
    if (!item?.id) return;
    try {
      setActionLoadingId(`item-${item.source}-${item.id}`);
      await bartenderApi.startItem(item.id, baristaId, item.source);
      showToast(
        `Đã nhận làm ${item.isCombo ? 'combo' : 'món'} "${item.productName}"!`,
        'success'
      );
      await fetchQueue(true);
    } catch (err) {
      showToast(
        extractErrorMessage(err, 'Không thể bắt đầu làm món này!'),
        'error'
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  // 5. NHẬN CẢ BILL
  const handleConfirmOrder = async (bill) => {
    if (!bill?.orderId) return;
    try {
      setActionLoadingId(`order-${bill.groupKey}`);
      await bartenderApi.confirmOrder(bill.orderId, baristaId, bill.source);
      showToast(`Đã nhận các món chờ pha của Bill #${bill.orderId}!`, 'success');
      await fetchQueue(true);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Không thể nhận cả bill!'), 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  // 6A. HOÀN THÀNH MÓN LẺ / CẢ COMBO TRONG BILL
  const handleCompleteItem = async (item) => {
    if (!item?.id) return;
    try {
      setActionLoadingId(`item-${item.source}-${item.id}`);
      await bartenderApi.completeItem(item.id, baristaId, item.source);
      showToast(
        `Đã hoàn thành ${item.isCombo ? 'combo' : 'món'} "${
          item.productName
        }"! Đã báo Phục vụ.`,
        'success'
      );
      await fetchQueue(true);
    } catch (err) {
      showToast(
        extractErrorMessage(err, 'Không thể báo hoàn thành món!'),
        'error'
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  // 6B. HOÀN THÀNH / BỎ TÍCH TỪNG MÓN CON BÊN TRONG COMBO
  const handleToggleComboSubItem = async (item, subItem) => {
    if (!item?.id || !subItem?.comboItemId) return;
    const lockKey = `sub-${item.source}-${item.id}-${subItem.comboItemId}`;
    try {
      setActionLoadingId(lockKey);
      const res = await bartenderApi.toggleComboSubItem(
        item.id,
        subItem.comboItemId,
        baristaId,
        item.source
      );
      const updatedItem = res?.data?.data || res?.data;
      const allDone = updatedItem?.status === 'COMPLETED';
      showToast(
        allDone
          ? `Đã hoàn thành toàn bộ Combo "${item.productName}"! Đã báo Phục vụ.`
          : !subItem.isCompleted
          ? `Đã xong món "${subItem.productName}" trong combo!`
          : `Đã bỏ tích món "${subItem.productName}"`,
        'success'
      );
      await fetchQueue(true);
    } catch (err) {
      showToast(
        extractErrorMessage(
          err,
          'Không thể cập nhật trạng thái món trong combo!'
        ),
        'error'
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  // 7. HOÀN THÀNH CẢ BILL
  const handleCompleteOrder = async (bill) => {
    if (!bill?.orderId) return;
    try {
      setActionLoadingId(`order-${bill.groupKey}`);
      await bartenderApi.completeOrder(bill.orderId, baristaId, bill.source);
      showToast(
        `Đã báo phục vụ các món vừa pha xong của Bill #${bill.orderId}.`,
        'success'
      );
      await fetchQueue(true);
    } catch (err) {
      showToast(
        extractErrorMessage(err, 'Không thể hoàn thành cả bill!'),
        'error'
      );
    } finally {
      setActionLoadingId(null);
    }
  };

  // 8. HỦY MÓN / COMBO
  const handleCancelSubmit = async () => {
    if (!cancelModal.itemId) return;
    const finalReason = cancelReason === 'Khác' ? customReason : cancelReason;

    if (!finalReason.trim()) {
      showToast('Vui lòng cung cấp lý do hủy!', 'error');
      return;
    }

    try {
      setActionLoadingId(`cancel-${cancelModal.source}-${cancelModal.itemId}`);
      await bartenderApi.cancelItem(
        cancelModal.itemId,
        baristaId,
        finalReason,
        cancelModal.source
      );
      showToast(`Đã hủy "${cancelModal.productName}" thành công!`, 'success');
      closeCancelModal();
      await fetchQueue(true);
    } catch (err) {
      showToast(extractErrorMessage(err, 'Không thể hủy mục này!'), 'error');
    } finally {
      setActionLoadingId(null);
    }
  };

  const closeCancelModal = () => {
    setCancelModal({
      show: false,
      itemId: null,
      source: null,
      productName: '',
      orderId: null,
      isCombo: false,
    });
    setCancelReason(PRESET_REASONS[0]);
    setCustomReason('');
  };

  // 9. BẬT / TẮT HOẠT ĐỘNG MÓN, TOPPING HOẶC COMBO
  const handleToggleMenuItem = async (menuItem) => {
    const key = `${menuItem.itemType}-${menuItem.id}`;
    const nextState = !menuItem.isAvailable;
    try {
      setTogglingMenuKey(key);
      if (menuItem.itemType === 'TOPPING') {
        await bartenderApi.toggleToppingAvailability(
          menuItem.id,
          baristaId,
          nextState
        );
        setToppingsList((prev) =>
          prev.map((t) =>
            t.id === menuItem.id ? { ...t, isAvailable: nextState } : t
          )
        );
      } else if (menuItem.itemType === 'COMBO') {
        await bartenderApi.toggleComboAvailability(
          menuItem.id,
          baristaId,
          nextState
        );
        setCombosList((prev) =>
          prev.map((c) =>
            c.id === menuItem.id ? { ...c, isAvailable: nextState } : c
          )
        );
      } else {
        await bartenderApi.toggleProductAvailability(
          menuItem.id,
          baristaId,
          nextState
        );
        setProductsList((prev) =>
          prev.map((p) =>
            p.id === menuItem.id ? { ...p, isAvailable: nextState } : p
          )
        );
      }
      showToast(
        nextState
          ? `Đã BẬT hoạt động: ${menuItem.name}`
          : `Đã TẮT (tạm hết): ${menuItem.name}`,
        'success'
      );
      fetchMenuItems(true);
    } catch (err) {
      showToast(
        extractErrorMessage(err, 'Không thể cập nhật trạng thái hoạt động!'),
        'error'
      );
    } finally {
      setTogglingMenuKey(null);
    }
  };

  // HELPER HIỂN THỊ NHÃN LOẠI ĐƠN (TẠI BÀN / MANG VỀ / GIAO HÀNG / ĐẶT TRƯỚC)
  // HELPER RENDER THÔNG TIN SIZE + TOPPING + MÓN CON CỦA COMBO (KHÔNG GIÁ)
  const renderItemSpecsAndToppings = (
    item,
    theme = 'amber',
    options = {}
  ) => {
    const { allowComboSubItemToggle = false, isItemBusy = false } = options;

    const sizeCls =
      theme === 'blue'
        ? 'bg-blue-50 text-blue-800 border-blue-200'
        : theme === 'emerald'
        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
        : 'bg-slate-100 text-slate-700 border-slate-200';

    const completedSubCount = Array.isArray(item.comboItems)
      ? item.comboItems.filter((s) => s.isCompleted).length
      : 0;

    return (
      <div className="mt-1.5 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {item.isCombo ? (
            <span className="text-[11px] font-black px-2 py-0.5 rounded-md bg-violet-100 text-violet-800 border border-violet-200 inline-flex items-center gap-1">
              <Package size={11} />
              <span>
                COMBO ({completedSubCount}/{item.comboItems?.length || 0} món)
              </span>
            </span>
          ) : (
            <span
              className={`text-[11px] font-extrabold px-2 py-0.5 rounded-md border ${sizeCls}`}
            >
              Size: {item.sizeName}
            </span>
          )}

          {item.hasTopping ? (
            <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 border border-purple-200 inline-flex items-center gap-1">
              <Sparkles size={11} />
              <span>Có topping ({item.toppings?.length || 1})</span>
            </span>
          ) : (
            !item.isCombo && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-50 text-slate-400 border border-slate-200/70">
                Không topping
              </span>
            )
          )}

          {item.baristaName && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 inline-flex items-center gap-1">
              <User size={10} /> {item.baristaName}
            </span>
          )}
        </div>

        {/* Danh sách các món thành phần trong Combo */}
        {item.isCombo &&
          Array.isArray(item.comboItems) &&
          item.comboItems.length > 0 && (
            <div className="bg-violet-50/80 border border-violet-200/90 rounded-xl p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-violet-800">
                <span>Món trong Combo</span>
                {allowComboSubItemToggle && (
                  <span className="text-[10px] font-bold normal-case text-violet-600">
                    Bấm để tích xong từng món
                  </span>
                )}
              </div>

              <div className="space-y-1">
                {item.comboItems.map((sub) => {
                  const subLockKey = `sub-${item.source}-${item.id}-${sub.comboItemId}`;
                  const isSubBusy = isItemBusy || actionLoadingId === subLockKey;

                  if (!allowComboSubItemToggle) {
                    return (
                      <div
                        key={`sub-ro-${item.id}-${sub.comboItemId}`}
                        className="flex items-center justify-between gap-2 text-xs bg-white/90 border border-violet-200/70 px-2.5 py-1.5 rounded-lg"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <CheckCircle2
                            size={14}
                            className="text-emerald-600 shrink-0"
                          />
                          <span className="font-bold text-slate-700 truncate">
                            {sub.productName}
                          </span>
                          {sub.sizeName &&
                            sub.sizeName !== 'Tiêu chuẩn' && (
                              <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                                ({sub.sizeName})
                              </span>
                            )}
                        </div>
                        <span className="font-black text-violet-700 text-xs shrink-0">
                          x{sub.quantity}
                        </span>
                      </div>
                    );
                  }

                  return (
                    <button
                      key={`sub-${item.id}-${sub.comboItemId}`}
                      type="button"
                      onClick={() => handleToggleComboSubItem(item, sub)}
                      disabled={isSubBusy}
                      className={`w-full flex items-center justify-between gap-2 text-left text-xs px-2.5 py-1.5 rounded-lg border transition cursor-pointer disabled:opacity-60 ${
                        sub.isCompleted
                          ? 'bg-emerald-50/90 border-emerald-300 text-emerald-900'
                          : 'bg-white hover:bg-violet-100/60 border-violet-200 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {actionLoadingId === subLockKey ? (
                          <RefreshCw
                            size={14}
                            className="animate-spin text-violet-600 shrink-0"
                          />
                        ) : sub.isCompleted ? (
                          <CheckSquare
                            size={15}
                            className="text-emerald-600 shrink-0"
                          />
                        ) : (
                          <Square
                            size={15}
                            className="text-violet-500 shrink-0"
                          />
                        )}
                        <span
                          className={`font-bold truncate ${
                            sub.isCompleted
                              ? 'line-through text-slate-400'
                              : 'text-slate-800'
                          }`}
                        >
                          {sub.productName}
                        </span>
                        {sub.sizeName && sub.sizeName !== 'Tiêu chuẩn' && (
                          <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                            ({sub.sizeName})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`font-black text-xs ${
                            sub.isCompleted
                              ? 'text-emerald-700'
                              : 'text-violet-700'
                          }`}
                        >
                          x{sub.quantity}
                        </span>
                        <span
                          className={`text-[10px] font-extrabold px-1.5 py-0.5 rounded ${
                            sub.isCompleted
                              ? 'bg-emerald-200/80 text-emerald-900'
                              : 'bg-violet-100 text-violet-800'
                          }`}
                        >
                          {sub.isCompleted ? 'Xong' : 'Làm'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

        {/* Chi tiết các topping đi kèm */}
        {item.hasTopping &&
          Array.isArray(item.toppings) &&
          item.toppings.length > 0 && (
            <div className="bg-purple-50/80 border border-purple-200/80 rounded-xl px-2.5 py-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-purple-700 mb-1">
                Topping gồm:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {item.toppings.map((tp, idx) => (
                  <span
                    key={`${item.id}-tp-${tp.toppingId || idx}`}
                    className="text-[11px] font-extrabold bg-white text-purple-900 border border-purple-200 px-2 py-0.5 rounded-lg shadow-2xs"
                  >
                    + {tp.toppingName}
                    {tp.quantity > 1 ? ` (x${tp.quantity})` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
      </div>
    );
  };

  // HELPER RENDER KHUNG XEM TOÀN BỘ MÓN TRONG BILL
  const renderFullBillPreview = (bill) => {
    if (bill.items.length <= 1) return null;
    const isShowingFull = Boolean(showFullBillMap[bill.groupKey]);

    return (
      <div className="px-4 py-2 bg-slate-50/90 border-b border-slate-100">
        <button
          onClick={() => toggleShowFullBill(bill.groupKey)}
          className="w-full flex items-center justify-between text-[11px] font-extrabold text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Receipt size={13} className="text-slate-500" />
            <span>
              Toàn bộ Bill #{bill.orderId}: {bill.items.length} mục (
              {bill.pendingCount} chờ • {bill.preparingCount} đang làm •{' '}
              {bill.completedCount} xong)
            </span>
          </span>
          <span className="underline text-blue-600">
            {isShowingFull ? 'Thu gọn' : 'Xem cả bill'}
          </span>
        </button>

        {isShowingFull && (
          <div className="mt-2 space-y-1.5 pt-2 border-t border-slate-200/70">
            {bill.items.map((fullIt) => {
              const stBadge = resolveItemStatusBadge(fullIt.status);
              return (
                <div
                  key={`overview-${fullIt.source}-${fullIt.id}`}
                  className="flex items-start justify-between gap-2 text-xs bg-white p-2 rounded-xl border border-slate-200/70"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-slate-800 flex flex-wrap items-center gap-1">
                      {fullIt.isCombo && (
                        <span className="text-[10px] font-black px-1.5 py-0.2 rounded bg-violet-100 text-violet-800">
                          COMBO
                        </span>
                      )}
                      <span>{fullIt.productName}</span>
                      {!fullIt.isCombo && (
                        <span className="text-slate-500 font-semibold">
                          ({fullIt.sizeName})
                        </span>
                      )}
                      <span className="text-amber-600 font-black">
                        x{fullIt.quantity}
                      </span>
                    </div>
                    {fullIt.isCombo && fullIt.comboItems?.length > 0 && (
                      <div className="text-[11px] text-violet-700 font-semibold mt-0.5">
                        Gồm:{' '}
                        {fullIt.comboItems
                          .map((s) => `${s.productName} x${s.quantity}`)
                          .join(', ')}
                      </div>
                    )}
                    {fullIt.hasTopping && (
                      <div className="text-[11px] text-purple-700 font-semibold mt-0.5">
                        Topping: {fullIt.toppingSummary}
                      </div>
                    )}
                  </div>
                  <span
                    className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border shrink-0 ${stBadge.cls}`}
                  >
                    {stBadge.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const activeBills = bills
    .map((bill) => ({
      ...bill,
      workItems: bill.items.filter((item) => item.status === 'PENDING' || item.status === 'PREPARING'),
    }))
    .filter((bill) => bill.workItems.length > 0);

  // LỌC DANH SÁCH MÓN, TOPPING & COMBO Ở TAB QUẢN LÝ
  const currentMenuSource =
    menuSubTab === 'PRODUCTS'
      ? productsList
      : menuSubTab === 'TOPPINGS'
      ? toppingsList
      : combosList;

  const filteredMenuItems = currentMenuSource.filter((m) => {
    const keyword = menuSearch.trim().toLowerCase();
    const matchesSearch =
      !keyword ||
      (m.name || '').toLowerCase().includes(keyword) ||
      (m.categoryName || '').toLowerCase().includes(keyword) ||
      (m.sizes || '').toLowerCase().includes(keyword) ||
      (Array.isArray(m.comboItems) &&
        m.comboItems.some((sub) =>
          (sub.productName || '').toLowerCase().includes(keyword)
        ));

    const matchesStatus =
      menuStatusFilter === 'ALL' ||
      (menuStatusFilter === 'ACTIVE' && m.isAvailable) ||
      (menuStatusFilter === 'INACTIVE' && !m.isAvailable);

    return matchesSearch && matchesStatus;
  });

  const unreadCount = notifications.length;
  return {
    activeBills, loading, queueError, actionLoadingId, wsConnected, activeTab, setActiveTab,
    menuSubTab, setMenuSubTab, productsList, toppingsList, combosList, menuLoading, menuSearch,
    setMenuSearch, menuStatusFilter, setMenuStatusFilter, togglingMenuKey, notifications,
    setNotifications, showNotificationMenu, setShowNotificationMenu, notifMenuRef, cancelModal,
    setCancelModal, cancelReason, setCancelReason, customReason, setCustomReason, toast,
    fetchQueue, fetchMenuItems, handleStartItem, handleConfirmOrder, handleCompleteItem,
    handleCompleteOrder, handleCancelSubmit, closeCancelModal, handleToggleMenuItem,
    renderItemSpecsAndToppings, renderFullBillPreview, filteredMenuItems, unreadCount,
  };
}
