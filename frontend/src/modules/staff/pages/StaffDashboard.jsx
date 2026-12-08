import ActionNotice from '../../../components/ActionNotice';
import { STORE_NAME } from '../../../config/storeBrand';
import BrandMark from '../../../components/BrandMark';
import CashierShiftInvoicesDialog from './cashier/CashierShiftInvoicesDialog';
import MediaImage from '../../../components/MediaImage';
import { DEFAULT_AVATAR as LOCAL_AVATAR } from '../../../components/imageDelivery';
import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { userApi } from '../../../api/userApi';
import { staffApi } from '../../../api/staff/staffApi';
import ActivityNotificationBell from '../../../components/ActivityNotificationBell';
import { formatShiftRange } from '../../../utils/manualAttendance';
import {
  CalendarDays,
  CalendarClock,
  Clock,
  Coffee,
  Wallet,
  Activity,
  Newspaper,
  User,
  MapPin,
  Loader2,
  CheckCircle,
  XCircle,
  ChevronDown
} from 'lucide-react';

// ÁNH XẠ ROLE CHUẨN THEO BẢNG ROLES (1: ADMIN, 2: MANAGER, 3: WAITER, 4: CASHIER, 5: BARISTA, 6: CUSTOMER, 7: OWNER)
const ROLE_ID_MAP = {
  1: 'ADMIN',
  2: 'MANAGER',
  3: 'WAITER',
  4: 'CASHIER',
  5: 'BARISTA',
  6: 'CUSTOMER',
  7: 'OWNER'
};

const getUserRole = (userData) => {
  if (!userData) return '';

  const roleId = Number(userData.role_id || userData.roleId || userData.role?.id);
  if (ROLE_ID_MAP[roleId]) {
    return ROLE_ID_MAP[roleId];
  }

  let roleNameStr = '';
  if (typeof userData.role === 'string') {
    roleNameStr = userData.role;
  } else if (typeof userData.role === 'object' && userData.role !== null) {
    roleNameStr = userData.role.role_name || userData.role.roleName || userData.role.name || '';
  } else if (userData.role_name || userData.roleName) {
    roleNameStr = userData.role_name || userData.roleName;
  } else if (Array.isArray(userData.authorities) && userData.authorities.length > 0) {
    roleNameStr = userData.authorities
      .map((a) => a.authority || a.role_name || a.roleName || a.name || a)
      .join(',');
  }

  const upperStr = String(roleNameStr).toUpperCase();
  if (upperStr.includes('WAITER')) return 'WAITER';
  if (upperStr.includes('CASHIER')) return 'CASHIER';
  if (upperStr.includes('BARISTA')) return 'BARISTA';
  if (upperStr.includes('MANAGER')) return 'MANAGER';
  if (upperStr.includes('ADMIN')) return 'ADMIN';
  if (upperStr.includes('OWNER')) return 'OWNER';
  if (upperStr.includes('CUSTOMER')) return 'CUSTOMER';

  return '';
};

const getLocalTodayStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const StaffDashboard = () => {
  const [cashierShiftDialog, setCashierShiftDialog] = useState(null);
  const navigate = useNavigate();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [userInfo, setUserInfo] = useState({ fullName: 'Nhân viên', role: 'STAFF', avatar: '', id: null });

  // STATE CHẤM CÔNG & LỊCH LÀM HÔM NAY
  const [isCheckedIn, setIsCheckedIn] = useState(false);
  const [checking, setChecking] = useState(false);
  const [todayShifts, setTodayShifts] = useState([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState(null);
  const [bellRefreshKey, setBellRefreshKey] = useState(0);

  // STATE TOAST NOTIFICATION
  const [toast, setToast] = useState({ show: false, message: '', type: 'success' });

  const showToast = (message, type = 'success') => {
    setToast({ show: true, message, type });
  };

  // 1. TẢI THÔNG TIN PROFILE USER TỪ ENDPOINT /users/me
  const fetchUserProfile = useCallback(async () => {
    let currentId = null;
    try {
      const response = await userApi.getProfile();
      const userData = response?.result || response?.data?.data || response?.data || response || {};

      if (userData && (userData.id || userData.userId)) {
        setUserInfo(userData);
        localStorage.setItem('user_info', JSON.stringify(userData));
        currentId = userData.id || userData.userId;
      }
    } catch (err) {
      console.error('Lỗi khi gọi API Profile (/users/me):', err);
      const storedUser = localStorage.getItem('user_info') || localStorage.getItem('user');
      if (storedUser) {
        try {
          const parsed = JSON.parse(storedUser);
          setUserInfo(parsed);
          currentId = parsed.id || parsed.userId;
        } catch (e) {}
      }
    }
    return currentId;
  }, []);

  const refreshBaristaStockPermission = useCallback((entry) => {
    if (entry.action === 'UPDATE_BARISTA_STOCK_PERMISSION') void fetchUserProfile();
  }, [fetchUserProfile]);

  // 2. KIỂM TRA TRẠNG THÁI ĐIỂM DANH & CÁC CA LÀM HÔM NAY
  const fetchAttendanceStatus = async (staffId) => {
    if (!staffId) return;
    try {
      const res = await staffApi.getMySchedule(staffId);
      const schedules = res?.result || res?.data?.data || res?.data || res || [];
      const today = getLocalTodayStr();

      const approvedShifts = Array.isArray(schedules)
        ? schedules.filter((s) => s.status === 'APPROVED' && (s.workDate === today || s.canCheckIn || s.canCheckOut))
        : [];

      setTodayShifts(approvedShifts);

      if (approvedShifts.length > 0) {
        const checkedInShift = approvedShifts.find((s) => s.canCheckOut === true);

        if (checkedInShift) {
          setIsCheckedIn(true);
          setSelectedScheduleId(checkedInShift.scheduleId || checkedInShift.id);
        } else {
          setIsCheckedIn(false);
          setSelectedScheduleId((prevId) => {
            const stillAvailable = approvedShifts.find(
              (s) => (s.scheduleId || s.id) === prevId && !(s.actualCheckIn && s.actualCheckOut)
            );
            if (stillAvailable) return prevId;

            const readyToCheckIn =
              approvedShifts.find((s) => s.canCheckIn === true) ||
              approvedShifts.find((s) => !s.actualCheckIn && !s.actualCheckOut) ||
              approvedShifts[0];
            return readyToCheckIn?.scheduleId || readyToCheckIn?.id || null;
          });
        }
      } else {
        setIsCheckedIn(false);
        setSelectedScheduleId(null);
      }
    } catch (error) {
      console.error('Lỗi tải trạng thái chấm công:', error);
    }
  };

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    let pollTimer = null;

    fetchUserProfile().then((id) => {
      if (id) {
        fetchAttendanceStatus(id);
        pollTimer = setInterval(() => fetchAttendanceStatus(id), 30000);
      }
    });

    const handleProfileUpdate = () => {
      fetchUserProfile().then((id) => {
        if (id) fetchAttendanceStatus(id);
      });
    };
    window.addEventListener('profileUpdated', handleProfileUpdate);

    return () => {
      clearInterval(timer);
      if (pollTimer) clearInterval(pollTimer);
      window.removeEventListener('profileUpdated', handleProfileUpdate);
    };
  }, [fetchUserProfile]);

  const activeShiftObj = todayShifts.find((s) => (s.scheduleId || s.id) === selectedScheduleId);
  const isSelectedShiftCompleted = Boolean(activeShiftObj?.actualCheckIn && activeShiftObj?.actualCheckOut);

  // 3. XỬ LÝ CHECK-IN / CHECK-OUT
  const recordAttendance = async (scheduleId = selectedScheduleId) => {
    const staffId = userInfo.id || userInfo.userId;
    if (!staffId) {
      showToast('Không tìm thấy mã định danh nhân viên!', 'error');
      return;
    }

    if (!isCheckedIn && todayShifts.length === 0) {
      showToast('Bạn không có ca làm việc được duyệt trong hôm nay!', 'error');
      return;
    }

    if (!isCheckedIn && isSelectedShiftCompleted) {
      showToast('Ca làm việc này đã hoàn thành chấm công rồi!', 'error');
      return;
    }

    setChecking(true);
    try {
      if (!isCheckedIn) {
        const res = await staffApi.checkIn(staffId, scheduleId);
        const msg = res?.message || res?.data?.message || (typeof res === 'string' ? res : 'Check-in thành công!');
        showToast(msg, 'success');
        setIsCheckedIn(true);
        if (getUserRole(userInfo) === 'CASHIER') setCashierShiftDialog('REVIEW');
      } else {
        const res = await staffApi.checkOut(staffId, scheduleId);
        const msg = res?.message || res?.data?.message || (typeof res === 'string' ? res : 'Check-out thành công!');
        showToast(msg, 'success');
        setIsCheckedIn(false);
        setCashierShiftDialog(null);
      }
      await fetchAttendanceStatus(staffId);
      setBellRefreshKey((prev) => prev + 1);
    } catch (err) {
      const errorMsg =
        err.response?.data?.message ||
        err.response?.data ||
        err.message ||
        'Thất bại! Vui lòng kết nối Wi-Fi tại quán.';
      showToast(typeof errorMsg === 'string' ? errorMsg : 'Thất bại! Vui lòng thử lại.', 'error');
    } finally {
      setChecking(false);
    }
  };

  const cashier = getUserRole(userInfo) === 'CASHIER';
  const handleCheckInOut = () => {
    if (cashier && userInfo?.permissions?.includes('CASHIER_ACTIVITY') && isCheckedIn) {
      setCashierShiftDialog('FINISH');
      return;
    }
    recordAttendance();
  };

  // 4. XỬ LÝ ĐIỀU HƯỚNG TRANG HOẠT ĐỘNG THEO ROLE_ID (3: WAITER, 4: CASHIER, 5: BARISTA)
  const handleActivityClick = async () => {
    if (!isCheckedIn) {
      showToast('Bạn phải chấm công (Check-in) trong ngày hôm nay mới có thể vào trang hoạt động!', 'error');
      return;
    }

    let currentUser = null;

    try {
      const response = await userApi.getProfile();
      currentUser = response?.result || response?.data?.data || response?.data || response || null;
      if (currentUser && (currentUser.id || currentUser.userId)) {
        setUserInfo(currentUser);
        localStorage.setItem('user_info', JSON.stringify(currentUser));
      }
    } catch (err) {
      console.error('Lỗi gọi API Profile:', err);
    }

    if (!currentUser) {
      const storedUser = localStorage.getItem('user_info') || localStorage.getItem('user');
      if (storedUser) {
        try {
          currentUser = JSON.parse(storedUser);
        } catch (e) {}
      }
    }
    if (!currentUser) currentUser = userInfo;

    const role = getUserRole(currentUser);

    switch (role) {
      case 'WAITER':
        navigate('/staff/waiter-activity');
        break;
      case 'CASHIER':
        navigate('/staff/cashier-activity');
        break;
      case 'BARISTA':
        navigate('/staff/barista-activity');
        break;
      default:
        showToast(
          `Tài khoản (${currentUser?.fullName || currentUser?.full_name || 'N/A'}) chưa được phân vị trí nhân viên vận hành!`,
          'error'
        );
        break;
    }
  };

  const formattedTime = currentTime.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const formattedDate = currentTime.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  });
  const avatarSrc = userInfo.avatar || userInfo.avatarUrl;

  const staffRole = getUserRole(userInfo);
  const canUse = (code) => staffRole === 'ADMIN' || userInfo?.permissions?.includes(code);
  const activityPermission = { WAITER: 'WAITER_ACTIVITY', CASHIER: 'CASHIER_ACTIVITY', BARISTA: 'BARISTA_QUEUE_VIEW' }[staffRole];
  const isActionDisabled = checking || (!isCheckedIn && (todayShifts.length === 0 || isSelectedShiftCompleted));

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-20 md:pb-0 relative">

      {toast.show && <ActionNotice {...toast} noticeKey={toast} floating />}

      {/* HEADER TỔNG */}
      <header className="workspace-brand-panel text-white px-5 py-6 rounded-b-[2.5rem] relative z-20">
        <div className="flex justify-between items-center relative z-30">

          {/* AVATAR & TÊN NHÂN VIÊN */}
          <Link to="/staff/profile" aria-label="Hồ sơ cá nhân"
            className="flex items-center gap-3 cursor-pointer group hover:opacity-90 transition active:scale-95"
          >
            <div className="w-12 h-12 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm border border-white/30 group-hover:border-white transition overflow-hidden shadow-inner">
              {avatarSrc ? (
                <MediaImage fallback={LOCAL_AVATAR} deliveryWidth={192} src={avatarSrc} alt="Avatar" className="w-full h-full object-cover" />
              ) : (
                <User size={24} className="text-white" />
              )}
            </div>
            <div>
              <p className="text-emerald-100 text-xs font-medium">Xin chào 👋</p>
              <h1 className="text-xl font-bold group-hover:underline decoration-white/50">
                {userInfo.fullName || userInfo.full_name || userInfo.name || 'Nhân viên'}
              </h1>
            </div>
          </Link>

          {/* NÚT THÔNG BÁO */}
          <div className="flex items-center gap-3">
            <ActivityNotificationBell
              key={userInfo.id || userInfo.userId}
              currentUserId={userInfo.id || userInfo.userId}
              staffRole={getUserRole(userInfo)}
              onAudit={refreshBaristaStockPermission}
              onConnected={getUserRole(userInfo) === 'BARISTA' ? fetchUserProfile : undefined}
              variant="emerald"
              refreshTrigger={bellRefreshKey}
            />
          </div>
        </div>

        {/* HERO CARD CHẤM CÔNG */}
        <div className="mt-8 bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-5 relative z-10 space-y-4">

          {/* HIỂN THỊ / CHỌN CA LÀM HÔM NAY */}
          {todayShifts.length > 1 && !isCheckedIn ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-black/20 p-2.5 rounded-xl border border-white/15">
              <span className="text-xs font-bold text-emerald-100">Chọn ca để chấm công</span>
              <div className="relative">
                <select
                  value={selectedScheduleId || ''}
                  disabled={isCheckedIn || checking}
                  onChange={(e) => setSelectedScheduleId(Number(e.target.value))}
                  className="workspace-shift-select w-full sm:w-auto text-white text-xs font-bold py-1.5 px-3 pr-7 rounded-lg border cursor-pointer appearance-none"
                >
                  {todayShifts.map((s) => {
                    const done = Boolean(s.actualCheckIn && s.actualCheckOut);
                    const statusSuffix = done
                      ? ' - Đã hoàn thành'
                      : s.canCheckIn
                        ? ' - Sẵn sàng Check-in'
                        : '';
                    return (
                      <option
                        key={s.scheduleId || s.id}
                        value={s.scheduleId || s.id}
                        className="bg-slate-800 text-white"
                      >
                        {s.shiftName} ({formatShiftRange(s.scheduledStartTime, s.scheduledEndTime)})
                        {statusSuffix}
                      </option>
                    );
                  })}
                </select>
                <ChevronDown
                  size={14}
                  className="absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none text-white/80"
                />
              </div>
            </div>
          ) : activeShiftObj ? (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-black/15 px-3 py-2 rounded-xl border border-white/10 text-xs">
              <span className="text-emerald-100 font-medium">
                <strong>{activeShiftObj.shiftName}</strong> ({formatShiftRange(activeShiftObj.scheduledStartTime, activeShiftObj.scheduledEndTime)})
              </span>
              <span
                className={`px-2 py-0.5 rounded-md font-bold ${
                  isCheckedIn
                    ? 'bg-amber-400 text-slate-900'
                    : isSelectedShiftCompleted
                      ? 'bg-slate-200 text-slate-800'
                      : activeShiftObj.canCheckIn
                        ? 'bg-white text-emerald-700'
                        : 'bg-white/20 text-white'
                }`}
              >
                {isCheckedIn
                  ? 'Đang trong ca'
                  : isSelectedShiftCompleted
                    ? activeShiftObj.attendanceStatusLabel || 'Đã hoàn thành'
                    : activeShiftObj.canCheckIn
                      ? 'Mở Check-in (trước 15p)'
                      : activeShiftObj.attendanceStatusLabel || 'Chưa tới ca'}
              </span>
            </div>
          ) : (
            <div className="bg-black/15 px-3 py-2 rounded-xl border border-white/10 text-xs text-emerald-100">
              Hôm nay bạn chưa có ca làm việc được duyệt.
            </div>
          )}

          <div className="flex justify-between items-end gap-3">
            <div>
              <p className="text-emerald-50 text-sm mb-1">{formattedDate}</p>
              <p className="text-3xl font-black font-mono tracking-wider">{formattedTime}</p>
              <div className="flex items-center gap-1.5 mt-2 text-emerald-100 text-sm">
                <MapPin size={14} />
                <span className="inline-flex items-center gap-1.5"><BrandMark className="size-4" />{STORE_NAME} (Mở Check-in trước 15 phút)</span>
              </div>
            </div>

            {/* NÚT CHẤM CÔNG ĐỘNG */}
            {canUse('STAFF_ATTENDANCE_CHECK') && <button
              type="button"
              onClick={handleCheckInOut}
              disabled={isActionDisabled}
              className={`font-bold py-3 px-6 rounded-xl shadow-lg transition active:scale-95 flex items-center gap-2 cursor-pointer shrink-0 ${
                isCheckedIn
                  ? 'bg-rose-50 text-rose-600 hover:bg-rose-100'
                  : 'bg-white text-emerald-600 hover:bg-emerald-50'
              } ${isActionDisabled ? 'opacity-60 cursor-not-allowed' : ''}`}
            >
              <span className="flex items-center justify-center w-5 h-5">
                {checking ? <Loader2 size={20} className="animate-spin" /> : <Clock size={20} />}
              </span>
              <span>{isCheckedIn ? (cashier ? 'Kết ca' : 'Check-out') : isSelectedShiftCompleted ? 'Đã xong ca' : (cashier ? 'Mở ca' : 'Check-in')}</span>
            </button>}
          </div>
        </div>
        {cashier && canUse('CASHIER_ACTIVITY') && isCheckedIn && <button type="button" onClick={() => setCashierShiftDialog('REVIEW')}
          className="mt-3 rounded-xl border border-white/40 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">
          Hóa đơn trong ca
        </button>}
        {cashierShiftDialog && <CashierShiftInvoicesDialog
          onClose={() => setCashierShiftDialog(null)}
          onFinish={cashierShiftDialog === 'FINISH' ? (id) => recordAttendance(id ?? selectedScheduleId) : undefined}
          finishing={checking} />}
      </header>

      {/* MAIN MENU GRID */}
      <main className="px-5 mt-8 max-w-4xl mx-auto">
        <h2 className="text-slate-800 font-bold text-lg mb-4">Tính năng của bạn</h2>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {canUse('STAFF_SCHEDULE_VIEW') && <button
            type="button"
            onClick={() => navigate('/staff/schedule')}
            className="bg-white p-5 rounded-2xl shadow-xs border border-slate-100 hover:shadow-md hover:border-blue-100 transition flex flex-col items-center justify-center gap-3 group active:scale-95 cursor-pointer"
          >
            <div className="w-12 h-12 bg-blue-50 text-blue-500 rounded-xl flex items-center justify-center group-hover:bg-blue-500 group-hover:text-white transition-colors duration-300">
              <CalendarDays size={24} />
            </div>
            <span className="font-semibold text-slate-700 text-sm">Lịch Làm Việc</span>
          </button>}

          {cashier && canUse('CASHIER_ACTIVITY') && (
            <button type="button" onClick={() => navigate('/staff/booking-schedule')}
              className="group flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-xs transition hover:border-amber-200 hover:shadow-md active:scale-95">
              <div className="grid size-12 place-items-center rounded-xl bg-amber-50 text-amber-600 transition group-hover:bg-amber-500 group-hover:text-white">
                <CalendarClock size={24} />
              </div>
              <span className="text-sm font-semibold text-slate-700">Lịch đặt bàn</span>
            </button>
          )}

          {canUse('STAFF_SALARY_VIEW') && <button
            type="button"
            onClick={() => navigate('/staff/salary')}
            className="bg-white p-5 rounded-2xl shadow-xs border border-slate-100 hover:shadow-md hover:border-amber-100 transition flex flex-col items-center justify-center gap-3 group active:scale-95 cursor-pointer"
          >
            <div className="w-12 h-12 bg-amber-50 text-amber-500 rounded-xl flex items-center justify-center group-hover:bg-amber-500 group-hover:text-white transition-colors duration-300">
              <Wallet size={24} />
            </div>
            <span className="font-semibold text-slate-700 text-sm">Bảng Lương</span>
          </button>}

          {activityPermission && canUse(activityPermission) && <button
            type="button"
            onClick={handleActivityClick}
            className="bg-white p-5 rounded-2xl shadow-xs border border-slate-100 hover:shadow-md hover:border-rose-100 transition flex flex-col items-center justify-center gap-3 group active:scale-95 cursor-pointer"
          >
            <div className="w-12 h-12 bg-rose-50 text-rose-500 rounded-xl flex items-center justify-center group-hover:bg-rose-500 group-hover:text-white transition-colors duration-300">
              <Activity size={24} />
            </div>
            <span className="font-semibold text-slate-700 text-sm">Hoạt Động</span>
          </button>}

          {getUserRole(userInfo) === 'BARISTA' && Array.isArray(userInfo.permissions) &&
            userInfo.permissions.some((code) => ['PRODUCT_VIEW', 'PRODUCT_MANAGE', 'BARISTA_STOCK_UPDATE'].includes(code)) && (
            <Link to="/staff/products"
              className="group flex flex-col items-center justify-center gap-3 rounded-2xl border border-slate-100 bg-white p-5 shadow-xs transition hover:border-amber-200 hover:shadow-md active:scale-95">
              <div className="grid size-12 place-items-center rounded-xl bg-amber-50 text-amber-600 transition group-hover:bg-amber-500 group-hover:text-white">
                <Coffee size={24} aria-hidden="true" />
              </div>
              <span className="text-sm font-semibold text-slate-700">Sản phẩm & tồn kho</span>
            </Link>
          )}

          {canUse('STAFF_NEWS') && <button
            type="button"
            onClick={() => navigate('/staff/news')}
            className="bg-white p-5 rounded-2xl shadow-xs border border-slate-100 hover:shadow-md hover:border-purple-100 transition flex flex-col items-center justify-center gap-3 group active:scale-95 cursor-pointer"
          >
            <div className="w-12 h-12 bg-purple-50 text-purple-500 rounded-xl flex items-center justify-center group-hover:bg-purple-500 group-hover:text-white transition-colors duration-300">
              <Newspaper size={24} />
            </div>
            <span className="font-semibold text-slate-700 text-sm">Tin Tức</span>
          </button>}
        </div>
      </main>
    </div>
  );
};

export default StaffDashboard;
