import ActionNotice from './ActionNotice';
import React, { useEffect, useState, useRef, useCallback } from 'react';
import { Bell, RefreshCw, Clock, ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import auditLogApi from '../api/auditLogApi';
import { createStompClient, readStompMessage } from '../api/stompClient';

const staffActivity = {
  WAITER: {
    topic: '/topic/waiters', path: '/staff/waiter-activity',
    types: new Set(['CALL_WAITER', 'TABLE_UPDATED', 'ORDER_COMPLETED', 'PAYMENT_REQUESTED', 'TAKEAWAY_ORDER', 'TAKEAWAY_READY']),
  },
  CASHIER: {
    topic: '/topic/cashiers', path: '/staff/cashier-activity',
    types: new Set(['TABLE_OCCUPIED', 'ORDER_UPDATED', 'PAYMENT_REQUESTED', 'ORDER_PAID', 'TABLE_PAID', 'TAKEAWAY_ORDER', 'TAKEAWAY_CONFIRMED']),
  },
  BARISTA: {
    topic: '/topic/bartender', path: '/staff/barista-activity',
    types: new Set(['NEW_ORDER', 'NEW_TAKEAWAY_ORDER']),
  },
};
const auditPageSize = 15;

const ActivityNotificationBell = ({
  currentUserId,
  auditLogPath,
  subscribeAdminTopic,
  subscribeCashVoucherAudit = false,
  tableActivityPath,
  staffRole,
  refreshTrigger,
  onAudit,
  onConnected,
  label = 'Thông báo hoạt động',
  variant = 'dark',
}) => {
  const [logs, setLogs] = useState([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [nextAuditPage, setNextAuditPage] = useState(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveActivity, setLiveActivity] = useState([]);

  const [bookingNotice, setBookingNotice] = useState(null);
  const dropdownRef = useRef(null);
  const openRef = useRef(false);
  const seenIdsRef = useRef(new Set());
  const liveIdRef = useRef(0);
  const navigate = useNavigate();

  const shouldSubscribeAdmin = subscribeAdminTopic ?? Boolean(auditLogPath);
  const staffChannel = staffActivity[staffRole];
  const storageKey = `smartcoffee_last_seen_log_${currentUserId || 'guest'}`;
  const isDark = variant === 'dark';
  const notifications = [...liveActivity, ...logs].sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));
  const totalUnread = unreadCount + liveActivity.filter((item) => !item.read).length;

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  const fetchMyLogs = useCallback(async (markAsRead = false, page = 0) => {
    if (!currentUserId) return;
    try {
      setLoading(true);
      const res = await auditLogApi.getMyActivities(page, auditPageSize);
      const pageData = res?.data || res || {};
      const data = pageData.content || [];
      setNextAuditPage(pageData.last === false ? page + 1 : null);

      data.forEach((item) => {
        if (item?.id != null) {
          seenIdsRef.current.add(Number(item.id));
        }
      });

      setLogs((previous) => {
        const byId = new Map([...previous, ...data].map((item) => [Number(item.id), item]));
        const limit = page === 0 ? Math.max(20, previous.length) : previous.length + data.length;
        return [...byId.values()].sort((first, second) => Number(second.id) - Number(first.id)).slice(0, limit);
      });

      if (page === 0 && data.length > 0) {
        const maxId = Math.max(...data.map((l) => Number(l.id) || 0));
        const prevLastSeen = Number(localStorage.getItem(storageKey) || 0);

        if (markAsRead || openRef.current) {
          localStorage.setItem(storageKey, String(Math.max(prevLastSeen, maxId)));
          setUnreadCount(0);
        } else {
          const newCount = data.filter((item) => Number(item.id) > prevLastSeen).length;
          setUnreadCount(newCount);
        }
      }
    } catch (err) {
      console.error('Lỗi tải thông báo hoạt động:', err);
    } finally {
      setLoading(false);
    }
  }, [currentUserId, storageKey]);

  // Xử lý khi có thông báo mới đẩy qua WebSocket
  const handleIncomingNotification = useCallback((newLog) => {
    const logId = Number(newLog?.id);
    if (!logId) return;

    if (seenIdsRef.current.has(logId)) {
      return;
    }
    seenIdsRef.current.add(logId);

    setLogs((prev) => {
      if (prev.some((item) => Number(item.id) === logId)) {
        return prev;
      }
      return [newLog, ...prev].slice(0, Math.max(20, prev.length));
    });

    const lastSeenId = Number(localStorage.getItem(storageKey) || 0);

    if (openRef.current) {
      localStorage.setItem(storageKey, String(Math.max(lastSeenId, logId)));
      setUnreadCount(0);
    } else if (logId > lastSeenId) {
      setUnreadCount((prev) => prev + 1);
    }
  }, [storageKey]);

  useEffect(() => {
    void fetchMyLogs(false);
  }, [fetchMyLogs, refreshTrigger]);

  useEffect(() => {
    if (!currentUserId && !tableActivityPath) return;
    let active = true;
    const receiveLiveActivity = (item, link) => {
      const entry = { ...item, read: openRef.current, link };
      setLiveActivity((previous) => previous.some((activity) => activity.id === item.id)
        ? previous
        : [entry, ...previous].slice(0, 20));
    };
    const receiveAudit = (frame) => {
      if (!active) return;
      const entry = readStompMessage(frame);
      if (!entry?.id) return;
      handleIncomingNotification(entry);
      onAudit?.(entry);
    };
    const client = createStompClient({
      onConnect: () => {
        if (!active || !client.connectHeaders.Authorization) return;
        if (currentUserId) client.subscribe(`/topic/notifications/${currentUserId}`, receiveAudit);
        const receiveManagementAudit = (frame) => {
          if (!active) return;
          const item = readStompMessage(frame);
          const personalCopy = currentUserId != null && [item?.actorId, item?.recipientId].some(
            (id) => id != null && String(id) === String(currentUserId)
          );
          if (item && !personalCopy) handleIncomingNotification(item);
        };
        if (shouldSubscribeAdmin) client.subscribe('/topic/notifications/admin', receiveManagementAudit);
        if (subscribeCashVoucherAudit) client.subscribe('/topic/notifications/cash-vouchers', receiveManagementAudit);
        if (tableActivityPath) {
          client.subscribe('/topic/bookings', (frame) => {
            if (!active) return;
            const item = readStompMessage(frame);
            if (!item?.message || !['BOOKING_APPROVED', 'BOOKING_PAID_APPROVED', 'BOOKING_PAYMENT_REVIEW'].includes(item.type)) return;
            receiveLiveActivity({
              ...item, id: `booking-${item.type}-${item.bookingId}-${item.timestamp}`,
              createdAt: item.timestamp ?? new Date().toISOString(),
            }, `${tableActivityPath}/bookings`);
            setBookingNotice({ message: item.message, type: item.type === 'BOOKING_PAYMENT_REVIEW' ? 'error' : 'success' });
          });
          client.subscribe('/topic/management/activity', (frame) => {
            if (!active) return;
            const item = readStompMessage(frame);
            if (!item?.id || !item.message) return;
            const link = item.tableId
              ? `${tableActivityPath}/tables/${item.tableId}`
              : item.type?.startsWith('TAKEAWAY_') ? `${tableActivityPath}?tab=takeaway` : null;
            receiveLiveActivity(item, link);
          });
        }
        if (staffChannel) {
          client.subscribe(staffChannel.topic, (frame) => {
            if (!active) return;
            const item = readStompMessage(frame);
            if (!item?.message || !staffChannel.types.has(item.type)) return;
            receiveLiveActivity({
              id: `staff-order-${++liveIdRef.current}`,
              message: item.message,
              createdAt: item.createdAt || new Date().toISOString(),
            }, staffChannel.path);
          });
        }
        void fetchMyLogs(false);
        onConnected?.();
      },
      onStompError: (frame) => {
        console.error('STOMP error:', frame.headers['message']);
      },
    });

    client.activate();

    return () => {
      active = false;
      void client.deactivate();
    };
  }, [currentUserId, shouldSubscribeAdmin, subscribeCashVoucherAudit, tableActivityPath, staffChannel, fetchMyLogs, handleIncomingNotification, onAudit, onConnected]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape' && openRef.current) {
        setOpen(false);
        dropdownRef.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleToggleOpen = () => {
    const nextState = !open;
    openRef.current = nextState;
    setOpen(nextState);
    if (nextState) setLiveActivity((prev) => prev.map((item) => ({ ...item, read: true })));
    if (nextState && logs.length > 0) {
      const maxId = Math.max(...logs.map((l) => Number(l.id) || 0));
      const prevLastSeen = Number(localStorage.getItem(storageKey) || 0);
      localStorage.setItem(storageKey, String(Math.max(prevLastSeen, maxId)));
      setUnreadCount(0);
    }
    if (nextState) void fetchMyLogs(true);
  };

  const formatTime = (isoString) => {
    if (!isoString) return '';
    return new Date(isoString).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  };

  const buttonClass =
    variant === 'emerald'
      ? 'relative p-2 bg-white/20 rounded-full backdrop-blur-sm text-white hover:bg-white/30 transition cursor-pointer'
      : variant === 'light'
        ? 'relative p-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 transition cursor-pointer'
        : 'relative p-2.5 rounded-full bg-slate-800/60 hover:bg-slate-800 border border-slate-700/60 hover:border-amber-500/50 text-slate-300 hover:text-amber-400 transition cursor-pointer';

  const badgeClass =
    variant === 'emerald'
      ? 'absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-rose-500 text-white text-[11px] font-bold border-2 border-emerald-600'
      : 'absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center rounded-full bg-amber-500 text-slate-950 text-[11px] font-bold shadow-md';

  return (
    <div className="relative" ref={dropdownRef}>
      {bookingNotice && <ActionNotice {...bookingNotice} noticeKey={bookingNotice} floating onClose={() => setBookingNotice(null)} />}
      <button
        type="button"
        onClick={handleToggleOpen}
        title={label}
        aria-label={label}
        aria-expanded={open}
        className={buttonClass}
      >
        <Bell size={20} />
        {totalUnread > 0 && (
          <span className={badgeClass}>
            {totalUnread > 9 ? '9+' : totalUnread}
          </span>
        )}
      </button>

      {open && (
        <div
          className={`fixed inset-x-3 top-16 z-[90] overflow-hidden rounded-2xl text-left shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-3 sm:w-96 ${
            isDark
              ? 'bg-slate-900 border border-slate-700/80 shadow-black/50'
              : 'bg-white border border-slate-200 shadow-slate-900/15'
          }`}
          style={{ backgroundColor: isDark ? 'var(--workspace-paper, #0f172a)' : 'var(--workspace-paper, #ffffff)' }}
        >
          <div
            className={`px-4 py-3 border-b flex items-center justify-between ${
              isDark
                ? 'bg-slate-950/70 border-slate-800'
                : 'bg-slate-50 border-slate-200'
            }`}
          >
            <span className={`text-sm font-bold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
              {label}
            </span>
            <button
              type="button"
              onClick={() => fetchMyLogs(true)}
              disabled={loading}
              className={`flex items-center gap-1 text-xs font-medium transition cursor-pointer disabled:opacity-50 ${
                isDark
                  ? 'text-amber-400 hover:text-amber-300'
                  : 'text-emerald-600 hover:text-emerald-700'
              }`}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Làm mới
            </button>
          </div>

          <div
            className={`max-h-[min(24rem,calc(100dvh-12rem))] overflow-y-auto overscroll-contain divide-y ${
              isDark ? 'divide-slate-800/70' : 'divide-slate-100'
            }`}
          >
            {loading && notifications.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-400">Đang tải thông báo...</p>
            ) : notifications.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-400">Chưa có thông báo nào.</p>
            ) : (
              notifications.map((log) => (
                <div
                  key={log.id}
                  className={`p-3.5 transition ${
                    isDark ? 'hover:bg-slate-800/40' : 'hover:bg-slate-50'
                  }`}
                >
                  {log.link ? (
                    <button type="button" className="text-left text-sm text-amber-300 hover:underline" onClick={() => { setOpen(false); navigate(log.link); }}>
                      {log.message} <ArrowUpRight size={12} className="inline" />
                    </button>
                  ) : (
                    <p className={`text-sm leading-snug ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
                      {log.message || log.description || log.details}
                    </p>
                  )}
                  <span className="mt-1.5 flex items-center gap-1 text-[11px] text-slate-400">
                    <Clock size={11} />
                    {formatTime(log.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>

          {shouldSubscribeAdmin && nextAuditPage != null && (
            <button type="button" disabled={loading}
              onClick={() => fetchMyLogs(true, nextAuditPage)}
              className="w-full border-t border-slate-700/30 px-4 py-2 text-xs font-semibold text-amber-600 disabled:opacity-50">
              Xem thêm thông báo
            </button>
          )}

          {auditLogPath && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate(auditLogPath);
              }}
              className="w-full py-2.5 px-4 bg-slate-950/80 hover:bg-slate-800 border-t border-slate-800 text-xs font-semibold text-amber-400 flex items-center justify-center gap-1 transition cursor-pointer"
            >
              Xem toàn bộ nhật ký hệ thống <ArrowUpRight size={14} />
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default ActivityNotificationBell;
