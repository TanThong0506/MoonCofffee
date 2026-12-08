import ActionNotice from '../../../components/ActionNotice';
import ManualAttendanceFields from '../../../components/ManualAttendanceFields';
import { attendanceClockOffset, formatShiftRange, validateManualAttendance } from '../../../utils/manualAttendance';
import { formatVND as formatMoneyVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import { useActionDialog } from '../../../components/ActionDialog';
import { getApiErrorMessage } from '../../../api/apiErrors';
import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Calendar, ChevronLeft, ChevronRight, Plus,
  CheckCircle, XCircle, AlertCircle, Edit2, Trash2,
  UserCheck, Clock, Settings, UserPlus, DollarSign,
  TrendingUp, RefreshCw, ShieldAlert
} from 'lucide-react';
import { useOutletContext } from 'react-router-dom';

import adminScheduleApi from '../../../api/admin/adminScheduleApi';

const DENY_MESSAGE = 'Bạn không được phân quyền để làm việc này!';

// 1. Bóc tách mảng an toàn từ response Axios
const parseArrayData = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.result)) return res.result;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.data?.data)) return res.data.data;
  return [];
};

// 2. Bóc tách Object an toàn cho Bảng lương
const parseObjectData = (res) => {
  if (!res) return null;
  if (res.result) return res.result;
  if (res.data?.data) return res.data.data;
  if (res.data) return res.data;
  return res;
};

// 3. Chuyển đổi định dạng thời gian linh hoạt
const timeToStr = (t) => {
  if (!t) return '';
  if (Array.isArray(t)) return `${String(t[0]).padStart(2, '0')}:${String(t[1]).padStart(2, '0')}`;
  if (typeof t === 'string' && t.includes('T')) return t.split('T')[1].substring(0, 5);
  if (typeof t === 'string') return t.substring(0, 5);
  return `${String(t.hour || 0).padStart(2, '0')}:${String(t.minute || 0).padStart(2, '0')}`;
};

// 4. Lấy chuỗi ngày local YYYY-MM-DD (tránh lệch múi giờ UTC)
const getLocalDateStr = (dateObj) => {
  const d = new Date(dateObj);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// 5. Chuẩn hóa định dạng time gửi về Backend (HH:mm:ss)
const formatTimeForBackend = (timeStr) => {
  if (!timeStr) return '00:00:00';
  const clean = timeStr.trim();
  const parts = clean.split(':');
  if (parts.length === 2) return `${clean}:00`;
  return clean;
};

const getRoleBadge = (roleCode) => {
  if (!roleCode) return '';
  const cleanRole = String(roleCode).toUpperCase().replace('ROLE_', '');
  const roles = {
    WAITER: 'Phục vụ',
    BARISTA: 'Pha chế',
    CASHIER: 'Thu ngân',
    MANAGER: 'Quản lý',
    OWNER: 'Chủ quán',
    ADMIN: 'Quản trị'
  };
  return roles[cleanRole] || roleCode;
};

const getScheduleApprovalBadge = (status) => {
  const st = String(status || '').toUpperCase();
  if (st === 'PENDING') {
    return { label: 'Chờ duyệt lịch', cls: 'text-amber-400' };
  }
  if (st === 'REQUEST_OFF') {
    return { label: 'Xin nghỉ (Chờ duyệt)', cls: 'text-purple-400' };
  }
  if (st === 'REQUEST_SWAP') {
    return { label: 'Chờ đồng nghiệp đổi ca', cls: 'text-blue-400' };
  }
  if (st === 'REJECTED') {
    return { label: 'Đã từ chối', cls: 'text-rose-400' };
  }
  if (st === 'CANCELLED') {
    return { label: 'Đã hủy ca', cls: 'text-slate-400' };
  }
  return { label: 'Đã duyệt', cls: 'text-emerald-400' };
};

// 6. Suy diễn trạng thái chấm công chuẩn từ cặp giờ (checkIn, checkOut) & khung ca
const deriveAttendanceState = (sc, customCheckIn = undefined, customCheckOut = undefined) => {
  if (customCheckIn === undefined && customCheckOut === undefined) {
    if (sc.attendanceStatus === 'MISSING_CHECKOUT') {
      return { code: 'MISSING_CHECKOUT', label: 'Quên check-out', badgeCls: 'bg-rose-500/20 text-rose-400' };
    }
    if (sc.attendanceStatus === 'WORKING') {
      return { code: 'WORKING', label: 'Đang trong ca', badgeCls: 'bg-emerald-500/20 text-emerald-400' };
    }
  }
  const checkIn = customCheckIn !== undefined ? customCheckIn : (sc.checkInTime ? timeToStr(sc.checkInTime) : '');
  const checkOut = customCheckOut !== undefined ? customCheckOut : (sc.checkOutTime ? timeToStr(sc.checkOutTime) : '');

  const workDate = Array.isArray(sc.workDate)
    ? `${sc.workDate[0]}-${String(sc.workDate[1]).padStart(2, '0')}-${String(sc.workDate[2]).padStart(2, '0')}`
    : String(sc.workDate || '').split('T')[0];

  const startStr = timeToStr(sc.startTime);
  const endStr = timeToStr(sc.endTime);

  const now = new Date();
  const shiftStart = workDate && startStr ? new Date(`${workDate}T${startStr}:00`) : null;
  let shiftEnd = workDate && endStr ? new Date(`${workDate}T${endStr}:00`) : null;
  if (shiftStart && shiftEnd && shiftEnd <= shiftStart) {
    shiftEnd = new Date(shiftEnd.getTime() + 24 * 60 * 60 * 1000);
  }

  // TH1: Không có check-in (và bắt buộc không có check-out)
  if (!checkIn) {
    if (shiftEnd && now > shiftEnd) {
      return {
        code: 'NO_SHOW',
        label: 'Bỏ ca',
        badgeCls: 'bg-red-600/30 text-red-400 border border-red-500/50'
      };
    }
    return {
      code: 'UPCOMING',
      label: 'Chưa chấm công',
      badgeCls: 'bg-slate-800 text-slate-400'
    };
  }

  // TH2: Đã check-in nhưng chưa check-out -> Chưa ghi nhận
  if (checkIn && !checkOut) {
    return {
      code: 'UNRECORDED',
      label: 'Chưa ghi nhận',
      badgeCls: 'bg-orange-500/20 text-orange-300 border border-orange-500/40'
    };
  }

  // TH3: Có đủ cả check-in và check-out -> suy diễn đi trễ / về sớm / đúng giờ
  if (shiftStart && shiftEnd) {
    const recordedIn = customCheckIn === undefined && typeof sc.checkInTime === 'string' && sc.checkInTime.includes('T');
    const recordedOut = customCheckOut === undefined && typeof sc.checkOutTime === 'string' && sc.checkOutTime.includes('T');
    const actualIn = recordedIn ? new Date(sc.checkInTime)
      : new Date(shiftStart.getTime() + attendanceClockOffset(checkIn, startStr) * 1000);
    const actualOut = recordedOut ? new Date(sc.checkOutTime)
      : new Date(shiftEnd.getTime() + attendanceClockOffset(checkOut, endStr) * 1000);

    const isLate = actualIn.getTime() > shiftStart.getTime() + 5 * 60 * 1000;
    const isEarlyLeave = actualOut.getTime() < shiftEnd.getTime();

    if (isLate && isEarlyLeave) {
      return { code: 'LATE_EARLY', label: 'Đi trễ - Về sớm', badgeCls: 'bg-amber-500/20 text-amber-300' };
    }
    if (isLate) {
      return { code: 'LATE', label: 'Đi trễ', badgeCls: 'bg-rose-500/20 text-rose-400' };
    }
    if (isEarlyLeave) {
      return { code: 'EARLY_OUT', label: 'Về sớm', badgeCls: 'bg-amber-500/20 text-amber-300' };
    }
  }

  return {
    code: 'ON_TIME',
    label: 'Đúng giờ',
    badgeCls: 'bg-blue-500/20 text-blue-400'
  };
};

// Các trạng thái hiển thị ở Tab "Đã Duyệt" (Lịch chính thức)
const OFFICIAL_STATUSES = new Set([
  'APPROVED', 'REQUEST_OFF', 'REQUEST_SWAP'
]);

const extractPermList = (source) => {
  if (!Array.isArray(source)) return [];
  return source
    .map((p) => (typeof p === 'string' ? p : p?.permissionCode || p?.code || p?.authority || p?.name || ''))
    .filter(Boolean)
    .map((p) => String(p).toUpperCase().replace(/^ROLE_/, '').trim());
};

const getFallbackAuthInfo = () => {
  try {
    const rawUser =
      localStorage.getItem('user_info') ||
      localStorage.getItem('user') ||
      localStorage.getItem('currentUser');
    const parsedUser = rawUser ? JSON.parse(rawUser) : {};

    let role =
      parsedUser?.roleName ||
      parsedUser?.role?.roleName ||
      parsedUser?.role ||
      localStorage.getItem('role') ||
      '';

    let tokenRoles = [];
    let tokenAuthorities = [];
    const token =
      localStorage.getItem('access_token') ||
      localStorage.getItem('token') ||
      localStorage.getItem('accessToken');

    if (token && token.split('.').length === 3) {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (!role) {
        role =
          payload?.roleName ||
          payload?.role ||
          (Array.isArray(payload?.roles) ? payload.roles[0] : '') ||
          (Array.isArray(payload?.authorities)
            ? payload.authorities.find((a) => String(a).startsWith('ROLE_')) || ''
            : '');
      }
      if (Array.isArray(payload?.roles)) {
        tokenRoles = payload.roles.map((r) => String(r).toUpperCase().replace(/^ROLE_/, '').trim());
      }
      if (Array.isArray(payload?.authorities)) {
        tokenAuthorities = payload.authorities.map((a) => String(a).toUpperCase().trim());
        tokenAuthorities
          .filter((a) => a.startsWith('ROLE_'))
          .forEach((a) => tokenRoles.push(a.replace(/^ROLE_/, '').trim()));
      }
    }

    const normalizedRole = String(role).toUpperCase().replace(/^ROLE_/, '').trim();
    if (normalizedRole) tokenRoles.unshift(normalizedRole);

    const permissions = Array.from(
      new Set([
        ...extractPermList(parsedUser?.permissions),
        ...extractPermList(parsedUser?.permissionCodes),
        ...extractPermList(parsedUser?.role?.permissions),
        ...extractPermList(parsedUser?.authorities),
        ...tokenAuthorities
          .filter((a) => !a.startsWith('ROLE_'))
          .map((a) => String(a).toUpperCase().trim()),
      ])
    );

    return {
      user: parsedUser,
      roles: Array.from(new Set(tokenRoles)),
      permissions,
    };
  } catch {
    return { user: {}, roles: [], permissions: [] };
  }
};

export default function ManagerSchedulePage() {
  const ask = useActionDialog();
  const outletContext = useOutletContext() || {};
  const { user, hasPermission: contextHasPermission } = outletContext;
  const fallbackAuth = useMemo(() => getFallbackAuthInfo(), []);

  const currentUserObj = user || fallbackAuth.user || {};

  const isFullAccessRole = useMemo(() => {
    const roleCandidates = [
      outletContext.rawRole,
      typeof currentUserObj?.role === 'string'
        ? currentUserObj.role
        : currentUserObj?.role?.roleName || currentUserObj?.roleName,
      ...(Array.isArray(currentUserObj?.roles)
        ? currentUserObj.roles.map((r) => (typeof r === 'string' ? r : r?.roleName || r?.name))
        : []),
      ...(Array.isArray(currentUserObj?.authorities)
        ? currentUserObj.authorities.map((a) => (typeof a === 'string' ? a : a?.authority))
        : []),
      ...(fallbackAuth.roles || []),
    ]
      .filter(Boolean)
      .map((r) => String(r).toUpperCase().replace(/^ROLE_/, '').trim());

    return (
      Boolean(outletContext.isAdmin) ||
      roleCandidates.some((r) => ['ADMIN', 'SUPER_ADMIN'].includes(r))
    );
  }, [
    outletContext.rawRole,
    outletContext.isAdmin,
    outletContext.isOwner,
    outletContext.isManager,
    currentUserObj,
    fallbackAuth.roles,
  ]);

  const allGrantedPermissions = useMemo(() => {
    if (Array.isArray(outletContext.permissions)) return new Set(extractPermList(outletContext.permissions));
    return new Set([
      ...extractPermList(outletContext.userPermissions),
      ...extractPermList(currentUserObj?.permissions),
      ...extractPermList(currentUserObj?.permissionCodes),
      ...extractPermList(currentUserObj?.role?.permissions),
      ...extractPermList(currentUserObj?.authorities),
      ...(fallbackAuth.permissions || []),
    ]);
  }, [outletContext.permissions, outletContext.userPermissions, currentUserObj, fallbackAuth.permissions]);

  const hasPermission = useCallback(
    (required) => {
      if (isFullAccessRole) return true;
      const targets = (Array.isArray(required) ? required : [required]).map((t) =>
        String(t).toUpperCase().trim()
      );

      if (typeof contextHasPermission === 'function') {
        return targets.some((code) => contextHasPermission(code));
      }

      return targets.some((code) => allGrantedPermissions.has(code));
    },
    [isFullAccessRole, contextHasPermission, allGrantedPermissions]
  );

  // ================= PHÂN QUYỀN CHI TIẾT TRANG LỊCH LÀM =================
  const canViewSchedule = hasPermission(['SCHEDULE_VIEW']);
  const canAssignSchedule = hasPermission(['SCHEDULE_CREATE']);
  const canUpdateSchedule = hasPermission(['SCHEDULE_UPDATE']);
  const canDeleteSchedule = hasPermission(['SCHEDULE_DELETE']);
  const canApproveSchedule = hasPermission(['SCHEDULE_REQUEST_APPROVE']);

  const canCreateShift = hasPermission(['SHIFT_CREATE']);
  const canUpdateShift = hasPermission(['SHIFT_UPDATE']);
  const canDeleteShift = hasPermission(['SHIFT_DELETE']);
  const canManageShift = canCreateShift || canUpdateShift || canDeleteShift;

  const canUpdateAttendance = hasPermission(['ATTENDANCE_UPDATE']);
  const canViewSalary = hasPermission(['SALARY_VIEW']);

  const [currentDate, setCurrentDate] = useState(new Date());
  const [weekDays, setWeekDays] = useState([]);
  const [loading, setLoading] = useState(false);

  const [shifts, setShifts] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [requests, setRequests] = useState([]);
  const [activeStaff, setActiveStaff] = useState([]);
  const [employees, setEmployees] = useState([]);

  const [scheduleViewMode, setScheduleViewMode] = useState('APPROVED');

  // Modal Xếp ca (Hỗ trợ chọn nhiều người)
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [assignForm, setAssignForm] = useState({ userIds: [], workDate: '', shift: null });

  // Modal Chi tiết & Sửa lịch làm
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    id: null,
    userId: '',
    staffName: '',
    workDate: '',
    shiftName: '',
    startTime: '',
    endTime: '',
    status: '',
    reason: '',
    targetUserName: '',
    checkInTime: '',
    checkOutTime: ''
  });

  // Modal Thêm / Sửa / Xóa giờ chấm công
  const [isAttendanceEditOpen, setIsAttendanceEditOpen] = useState(false);
  const [attendanceForm, setAttendanceForm] = useState({
    scheduleId: null,
    staffName: '',
    workDate: '',
    shiftName: '',
    startTime: '',
    endTime: '',
    checkIn: '',
    checkOut: '',
    note: ''
  });

  // Modal Quản lý Khuôn ca
  const [isShiftManagerOpen, setIsShiftManagerOpen] = useState(false);
  const [shiftForm, setShiftForm] = useState({ id: null, name: '', startTime: '', endTime: '', maxCapacity: 1 });

  // Modal Dashboard Tính lương
  const [isSalaryModalOpen, setIsSalaryModalOpen] = useState(false);
  const [selectedUserIdForSalary, setSelectedUserIdForSalary] = useState('');
  const [salaryData, setSalaryData] = useState(null);
  const [salaryFilter, setSalaryFilter] = useState({
    month: new Date().getMonth() + 1,
    year: new Date().getFullYear()
  });

  const [alert, setAlert] = useState({ isOpen: false, type: 'success', message: '' });
  const [confirmModal, setConfirmModal] = useState({ isOpen: false, message: '', onConfirm: null });

  const getManagerId = () => {
    if (currentUserObj?.id || currentUserObj?.userId) {
      return Number(currentUserObj.id || currentUserObj.userId);
    }
    try {
      const storedUser = JSON.parse(localStorage.getItem('user_info') || localStorage.getItem('user') || '{}');
      return Number(storedUser.id || storedUser.userId || 1);
    } catch {
      return 1;
    }
  };
  const currentManagerId = getManagerId();

  const showAlert = (type, message) => {
    setAlert({ isOpen: true, type, message });
  };

  const guardPermission = (permCode) => {
    if (!hasPermission(permCode)) {
      showAlert('error', DENY_MESSAGE);
      return false;
    }
    return true;
  };

  const handleApiError = (error, fallbackMsg) => {
    if (error?.response?.status === 403) {
      showAlert('error', DENY_MESSAGE);
      return;
    }
    showAlert('error', getApiErrorMessage(error, fallbackMsg));
  };

  useEffect(() => {
    if (!canViewSchedule) return;
    const fetchStaffList = async () => {
      try {
        const res = await adminScheduleApi.getStaffList();
        setEmployees(parseArrayData(res));
      } catch (error) {
        console.error('Lỗi lấy danh sách nhân viên:', error);
      }
    };
    fetchStaffList();
  }, [canViewSchedule]);

  useEffect(() => {
    if (!canViewSchedule) return;
    const getWeekDays = (date) => {
      const day = date.getDay();
      const diff = date.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(date);
      monday.setDate(diff);

      return Array.from({ length: 7 }).map((_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return getLocalDateStr(d);
      });
    };

    const wDays = getWeekDays(currentDate);
    setWeekDays(wDays);
    loadData(wDays[0], wDays[6]);
  }, [currentDate, canViewSchedule]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadData = async (startDate, endDate) => {
    if (!canViewSchedule) return;
    setLoading(true);
    try {
      const [resShifts, resSchedules, resRequests, resActive] = await Promise.all([
        adminScheduleApi.getShifts(),
        adminScheduleApi.getWeekly(startDate, endDate),
        adminScheduleApi.getRequests(),
        adminScheduleApi.getActiveNow()
      ]);

      const rawShifts = parseArrayData(resShifts);
      const sortedShifts = [...rawShifts].sort((a, b) => {
        return timeToStr(a.startTime).localeCompare(timeToStr(b.startTime));
      });

      setShifts(sortedShifts);
      setSchedules(parseArrayData(resSchedules));
      setRequests(parseArrayData(resRequests));
      setActiveStaff(parseArrayData(resActive));
    } catch (error) {
      console.error('Lỗi tải dữ liệu lịch làm:', error);
      handleApiError(error, 'Không thể tải dữ liệu lịch làm!');
    } finally {
      setLoading(false);
    }
  };

  // 1. Tạo / Cập nhật Khuôn ca mẫu
  const handleSaveShift = async (e) => {
    e.preventDefault();
    const requiredPerm = shiftForm.id
      ? ['SHIFT_UPDATE']
      : ['SHIFT_CREATE'];
    if (!guardPermission(requiredPerm)) return;

    try {
      const payload = {
        name: shiftForm.name.trim(),
        startTime: formatTimeForBackend(shiftForm.startTime),
        endTime: formatTimeForBackend(shiftForm.endTime),
        maxCapacity: Number(shiftForm.maxCapacity)
      };

      if (shiftForm.id) {
        await adminScheduleApi.updateShift(shiftForm.id, payload);
        showAlert('success', 'Đã cập nhật Khuôn mẫu ca!');
      } else {
        await adminScheduleApi.createShift(payload);
        showAlert('success', 'Đã tạo Khuôn mẫu ca mới!');
      }
      setIsShiftManagerOpen(false);
      setShiftForm({ id: null, name: '', startTime: '', endTime: '', maxCapacity: 1 });
      loadData(weekDays[0], weekDays[6]);
    } catch (error) {
      handleApiError(error, 'Lỗi khi lưu khuôn mẫu ca!');
    }
  };

  // 2. Xóa Khuôn ca
  const handleDeleteShiftTemplate = (id) => {
    if (!guardPermission(['SHIFT_DELETE'])) return;
    setConfirmModal({
      isOpen: true,
      message: 'Xóa khuôn mẫu này có thể ảnh hưởng đến lịch đang có. Bạn chắc chắn?',
      onConfirm: async () => {
        if (!guardPermission(['SHIFT_DELETE'])) return;
        try {
          await adminScheduleApi.deleteShift(id);
          showAlert('success', 'Đã xóa khuôn mẫu ca!');
          loadData(weekDays[0], weekDays[6]);
        } catch (error) {
          handleApiError(error, 'Lỗi khi xóa ca làm!');
        }
      }
    });
  };

  // 3. Xếp ca nhanh cho nhiều người
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!guardPermission(['SCHEDULE_CREATE'])) return;

    if (!assignForm.shift || assignForm.userIds.length === 0) {
      return showAlert('error', 'Vui lòng chọn ít nhất 1 nhân viên!');
    }

    try {
      const promises = assignForm.userIds.map((userId) => {
        return adminScheduleApi.assignSchedule({
          userId: Number(userId),
          shiftName: assignForm.shift.name,
          workDate: assignForm.workDate,
          adminId: Number(currentManagerId)
        });
      });

      const results = await Promise.allSettled(promises);
      const errors = results.filter((r) => r.status === 'rejected');
      const successCount = promises.length - errors.length;

      if (errors.length > 0) {
        if (errors[0].reason?.response?.status === 403) {
          showAlert('error', DENY_MESSAGE);
        } else {
          const errDetail = getApiErrorMessage(errors[0].reason, 'Lỗi trùng lịch hoặc đầy ca!');
          showAlert('error', `Đã xếp ${successCount}/${promises.length} người. Lỗi: ${errDetail}`);
        }
      } else {
        showAlert('success', 'Đã xếp ca thành công!');
      }

      setIsAssignModalOpen(false);
      setAssignForm({ userIds: [], workDate: '', shift: null });
      loadData(weekDays[0], weekDays[6]);
    } catch (error) {
      handleApiError(error, 'Lỗi hệ thống khi xếp ca!');
    }
  };

  const toggleUserSelection = (userId) => {
    setAssignForm((prev) => {
      const isSelected = prev.userIds.includes(userId);
      return {
        ...prev,
        userIds: isSelected
          ? prev.userIds.filter((id) => id !== userId)
          : [...prev.userIds, userId]
      };
    });
  };

  // 4. Lưu chỉnh sửa thông tin xếp ca
  const handleSaveScheduleEdit = async (e) => {
    e.preventDefault();
    if (!guardPermission(['SCHEDULE_UPDATE'])) return;

    try {
      await adminScheduleApi.updateSchedule(editForm.id, {
        userId: Number(editForm.userId),
        workDate: editForm.workDate,
        shiftName: editForm.shiftName,
        reason: editForm.reason,
        adminId: Number(currentManagerId)
      });
      showAlert('success', 'Đã cập nhật thông tin ca làm!');
      setIsEditModalOpen(false);
      loadData(weekDays[0], weekDays[6]);
    } catch (error) {
      handleApiError(error, 'Lỗi cập nhật ca làm!');
    }
  };

  // 5. Xóa ca làm đã xếp
  const handleDeleteSchedule = (id) => {
    if (!guardPermission(['SCHEDULE_DELETE'])) return;
    setConfirmModal({
      isOpen: true,
      message: 'Bạn có chắc chắn muốn xóa lịch làm việc này (kèm dữ liệu chấm công nếu có)?',
      onConfirm: async () => {
        if (!guardPermission(['SCHEDULE_DELETE'])) return;
        try {
          await adminScheduleApi.deleteSchedule(id);
          showAlert('success', 'Đã xóa ca làm thành công!');
          setIsEditModalOpen(false);
          loadData(weekDays[0], weekDays[6]);
        } catch (error) {
          handleApiError(error, 'Lỗi khi xóa ca!');
        }
      }
    });
  };

  // 6. Duyệt / Từ chối lịch đăng ký (PENDING)
  const handleUpdateScheduleStatus = async (id, status) => {
    if (!guardPermission(['SCHEDULE_REQUEST_APPROVE'])) return;
    if (status === 'REJECTED' && !(await ask({ title: 'Từ chối lịch đăng ký', message: 'Xác nhận từ chối đăng ký ca làm này?', confirmLabel: 'Từ chối', danger: true }))) return;
    try {
      await adminScheduleApi.updateStatus(id, status, currentManagerId);
      showAlert('success', status === 'APPROVED' ? 'Đã duyệt lịch làm!' : 'Đã từ chối lịch làm!');
      setIsEditModalOpen(false);
      loadData(weekDays[0], weekDays[6]);
    } catch (error) {
      handleApiError(error, 'Lỗi cập nhật trạng thái!');
    }
  };

  // 7. Duyệt / Từ chối đơn xin nghỉ (REQUEST_OFF)
  const handleApproveRequest = async (req) => {
    if (!guardPermission(['SCHEDULE_REQUEST_APPROVE'])) return;
    try {
      await adminScheduleApi.approveRequest(req.id, 'LEAVE', currentManagerId);
      showAlert('success', 'Đã duyệt đơn xin nghỉ!');
      loadData(weekDays[0], weekDays[6]);
    } catch (error) {
      handleApiError(error, 'Lỗi khi duyệt đơn xin nghỉ!');
    }
  };

  const handleRejectRequest = async (req) => {
    if (!guardPermission(['SCHEDULE_REQUEST_APPROVE'])) return;
    const reason = await ask({
      title: 'Từ chối đơn xin nghỉ',
      message: `Ca làm của ${req.staffName || req.fullName || 'nhân viên'} sẽ được giữ nguyên.`,
      field: 'Lý do từ chối (không bắt buộc)', multiline: true, maxLength: 250,
      confirmLabel: 'Từ chối', danger: true,
    });
    if (reason === null) return;
    try {
      await adminScheduleApi.rejectRequest(req.id, currentManagerId, reason);
      showAlert('success', 'Đã từ chối đơn xin nghỉ và giữ nguyên ca!');
      loadData(weekDays[0], weekDays[6]);
    } catch (error) {
      handleApiError(error, 'Lỗi khi từ chối đơn xin nghỉ!');
    }
  };

  // 8. Thống kê bảng lương
  const handleCalculateSalary = async (e) => {
    e.preventDefault();
    if (!guardPermission(['SALARY_VIEW'])) return;
    if (!selectedUserIdForSalary) return showAlert('error', 'Vui lòng chọn nhân viên!');
    try {
      const res = await adminScheduleApi.getSalary(
        selectedUserIdForSalary,
        salaryFilter.month,
        salaryFilter.year
      );
      const data = parseObjectData(res);
      setSalaryData(data);
      showAlert('success', 'Đã xuất dữ liệu lương!');
    } catch (error) {
      console.error('Lỗi tính lương:', error);
      handleApiError(error, 'Lỗi tính lương. Vui lòng thử lại hoặc liên hệ quản trị viên.');
    }
  };

  // 9. Thêm / Sửa thủ công giờ chấm công
  const handleManualAttendanceUpdate = async (e) => {
    e.preventDefault();
    if (!guardPermission(['ATTENDANCE_UPDATE'])) return;

    const errors = validateManualAttendance(attendanceForm);
    if (errors.checkIn || errors.checkOut) return;
    try {
      await adminScheduleApi.updateAttendance(attendanceForm.scheduleId, {
        checkInStr: attendanceForm.checkIn,
        checkOutStr: attendanceForm.checkIn ? attendanceForm.checkOut : '',
        note: attendanceForm.note
      });
      showAlert('success', 'Đã cập nhật giờ chấm công!');
      setIsAttendanceEditOpen(false);
      loadData(weekDays[0], weekDays[6]);
    } catch (err) {
      handleApiError(err, 'Lỗi cập nhật giờ chấm công!');
    }
  };

  // 9.1 Xóa dữ liệu chấm công của ca làm
  const handleDeleteAttendance = () => {
    if (!guardPermission(['ATTENDANCE_UPDATE'])) return;
    setConfirmModal({
      isOpen: true,
      message: 'Xóa toàn bộ thời gian chấm công của ca này?',
      onConfirm: async () => {
        if (!guardPermission(['ATTENDANCE_UPDATE'])) return;
        try {
          await adminScheduleApi.deleteAttendance(attendanceForm.scheduleId);
          showAlert('success', 'Đã xóa dữ liệu chấm công!');
          setIsAttendanceEditOpen(false);
          loadData(weekDays[0], weekDays[6]);
        } catch (err) {
          handleApiError(err, 'Lỗi xóa chấm công!');
        }
      }
    });
  };

  // 10. Gom nhóm lịch làm theo ca & ngày
  const groupedSchedules = weekDays.reduce((acc, day) => {
    acc[day] = {};

    shifts.forEach((s) => {
      if (s.id) acc[day][s.id] = [];
    });

    schedules.forEach((sc) => {
      let scDate = sc.workDate;
      if (Array.isArray(scDate)) {
        scDate = `${scDate[0]}-${String(scDate[1]).padStart(2, '0')}-${String(scDate[2]).padStart(2, '0')}`;
      } else if (typeof scDate === 'string' && scDate.includes('T')) {
        scDate = scDate.split('T')[0];
      }

      const shiftMatch = shifts.find(
        (s) => s.name?.trim().toLowerCase() === sc.shiftName?.trim().toLowerCase()
      )?.id;

      const scStatus = String(sc.status || '').toUpperCase();
      const matchesTab = scheduleViewMode === 'APPROVED'
        ? OFFICIAL_STATUSES.has(scStatus)
        : scStatus === 'PENDING';

      if (scDate === day && shiftMatch && matchesTab) {
        if (!acc[day][shiftMatch]) acc[day][shiftMatch] = [];
        acc[day][shiftMatch].push(sc);
      }
    });

    return acc;
  }, {});

  const todayLocalStr = getLocalDateStr(new Date());
  const pendingCount = schedules.filter((s) => String(s.status || '').toUpperCase() === 'PENDING').length;

  const attendanceErrors = validateManualAttendance(attendanceForm);
  const attendanceInvalid = Boolean(attendanceErrors.checkIn || attendanceErrors.checkOut);
  const attendanceModalPreview = deriveAttendanceState(
    attendanceForm,
    attendanceForm.checkIn,
    attendanceForm.checkIn ? attendanceForm.checkOut : ''
  );
  const editModalDerivedState = deriveAttendanceState(editForm);
  const editModalApprovalInfo = getScheduleApprovalBadge(editForm.status);

  // Chặn nếu tài khoản không có quyền xem lịch làm việc
  if (!canViewSchedule) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-slate-900 border border-slate-800 rounded-3xl p-8 text-center shadow-xl">
        <div className="w-14 h-14 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-400 flex items-center justify-center mx-auto mb-4">
          <ShieldAlert size={28} />
        </div>
        <h3 className="text-base font-bold text-slate-100 mb-2">{DENY_MESSAGE}</h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          Tài khoản của bạn chưa được cấp quyền xem và quản lý lịch làm việc nhân viên (SCHEDULE_VIEW).
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-[1600px] mx-auto text-slate-100 font-sans pb-16">

      {/* --- HEADER --- */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <div className="lg:col-span-2 bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-xl flex flex-col justify-center">
          <div className="flex flex-wrap justify-between items-center gap-3 mb-4">
            <div className="flex items-center gap-3">
              <h1 className="text-xl sm:text-2xl font-black text-amber-500 flex items-center gap-2.5">
                <Calendar size={26} /> Quản Lý Lịch Làm Việc
              </h1>
            </div>

            <div className="flex gap-2">
              {canViewSalary && (
                <button
                  type="button"
                  onClick={() => setIsSalaryModalOpen(true)}
                  className="flex items-center gap-2 rounded-xl border border-[#bad7c8] bg-[#e7f1e9] px-4 py-2 text-xs font-bold text-[#145b47] transition-colors hover:border-[#8ebaa5] hover:bg-[#d4e8dc] cursor-pointer"
                >
                  <DollarSign size={16} /> Bảng Lương
                </button>
              )}
              {canManageShift && (
                <button
                  type="button"
                  onClick={() => setIsShiftManagerOpen(true)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition border border-slate-700 hover:border-amber-500 cursor-pointer"
                >
                  <Settings size={16} /> Khuôn Ca
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 bg-slate-950 p-2 rounded-xl border border-slate-800 w-max">
            <button
              type="button"
              onClick={() => { const d = new Date(currentDate); d.setDate(d.getDate() - 7); setCurrentDate(d); }}
              className="p-2 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
            >
              <ChevronLeft size={18} />
            </button>
            <span className="text-sm font-bold text-amber-400 px-4">Tuần: {weekDays[0]} ➔ {weekDays[6]}</span>
            <button
              type="button"
              onClick={() => { const d = new Date(currentDate); d.setDate(d.getDate() + 7); setCurrentDate(d); }}
              className="p-2 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg transition cursor-pointer"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        {/* CỘT NHÂN VIÊN ĐANG TRONG CA */}
        <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col">
          <h3 className="text-sm font-bold text-emerald-400 mb-3 flex items-center gap-2 border-b border-slate-800 pb-2">
            <UserCheck size={16} /> Đang Vào Ca ({activeStaff.length})
          </h3>
          <div className="space-y-2 flex-1 overflow-y-auto max-h-[120px] custom-scrollbar pr-2">
            {activeStaff.length === 0 ? (
              <p className="text-xs text-slate-500">Hiện không có ai trong ca.</p>
            ) : activeStaff.map((staff, i) => (
              <div key={i} className="flex justify-between items-center bg-slate-950 p-2.5 rounded-lg border border-slate-800">
                <div>
                  <span className="text-xs font-bold text-slate-200 block">{staff.staffName || staff.fullName || 'Nhân viên'}</span>
                  {staff.shiftName && (
                    <span className="text-[10px] text-slate-500">{staff.shiftName} • Vào {timeToStr(staff.checkInTime)} (Chưa ghi nhận out)</span>
                  )}
                </div>
                <span className="text-[10px] text-emerald-400 font-bold bg-emerald-500/10 px-2 py-1 rounded">
                  {getRoleBadge(staff.role || staff.roleName)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* CỘT ĐƠN XIN NGHỈ CHỜ DUYỆT (REQUEST_OFF) */}
        <div className="lg:col-span-1 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col">
          <h3 className="text-sm font-bold text-rose-400 mb-3 flex items-center gap-2 border-b border-slate-800 pb-2">
            <AlertCircle size={16} /> Đơn Xin Nghỉ Chờ Duyệt ({requests.length})
          </h3>
          <div className="space-y-2 flex-1 overflow-y-auto max-h-[120px] custom-scrollbar pr-2">
            {requests.length === 0 ? (
              <p className="text-xs text-slate-500">Không có đơn xin nghỉ chờ duyệt.</p>
            ) : requests.map((req) => (
              <div key={req.id} className="bg-slate-950 p-2.5 rounded-lg border border-slate-800 flex flex-col gap-1.5">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <p className="text-xs font-bold text-slate-200">
                      {req.staffName || req.fullName}{' '}
                      <span className="text-[9px] px-1.5 py-0.5 rounded ml-1 bg-purple-500/20 text-purple-300">
                        Xin nghỉ
                      </span>
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Ca: {req.workDate} ({req.shiftName})
                    </p>
                    {req.reason && (
                      <p className="text-[10px] text-slate-500 italic line-clamp-1">{req.reason}</p>
                    )}
                  </div>
                  {canApproveSchedule && (
                    <div className="flex flex-col gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleApproveRequest(req)}
                        className="text-[10px] font-bold bg-emerald-500/15 text-emerald-400 px-2.5 py-1 rounded hover:bg-emerald-500 hover:text-slate-900 transition cursor-pointer"
                      >
                        Duyệt
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRejectRequest(req)}
                        className="text-[10px] font-bold bg-rose-500/15 text-rose-400 px-2.5 py-1 rounded hover:bg-rose-500 hover:text-white transition cursor-pointer"
                      >
                        Từ chối
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* --- BẢNG MA TRẬN LỊCH LÀM --- */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl">

        <div className="flex flex-wrap items-center justify-between gap-2 mb-4 border-b border-slate-800 pb-4">
          <div className="flex gap-2" role="group" aria-label="Trạng thái duyệt lịch">
            <button
              type="button"
              aria-pressed={scheduleViewMode === 'APPROVED'}
              onClick={() => setScheduleViewMode('APPROVED')}
              className="schedule-filter-button schedule-filter-approved"
            >
              <CheckCircle size={14} /> Đã Duyệt
            </button>
            <button
              type="button"
              aria-pressed={scheduleViewMode === 'PENDING'}
              onClick={() => setScheduleViewMode('PENDING')}
              className="schedule-filter-button schedule-filter-pending"
            >
              <Clock size={14} /> Chờ Duyệt ({pendingCount})
            </button>
          </div>
          <p className="text-[11px] text-slate-400">
            {canAssignSchedule ? 'Bấm ô trống để xếp ca • ' : ''}
            Bấm tên NV để xem/sửa ca
            {canUpdateAttendance ? ' • Bấm khung giờ chấm công để nhập giờ vào/ra' : ''}
          </p>
        </div>

        {loading ? (
          <LoadingState tone="dark" variant="cards" message="Đang tải lịch làm việc…" className="p-4 sm:p-5" />
        ) : (
          <div className="max-h-[550px] overflow-y-auto overflow-x-auto custom-scrollbar border border-slate-800 rounded-xl">
            <table className="w-full min-w-[1000px] border-collapse table-fixed">
              <thead className="sticky top-0 z-20 bg-slate-950 shadow-md">
                <tr>
                  <th className="w-48 p-3 text-left border-b border-r border-slate-800 bg-slate-950 text-slate-400 font-bold text-xs uppercase">
                    Ca Làm Việc
                  </th>
                  {weekDays.map((day, idx) => {
                    const isToday = day === todayLocalStr;
                    const [, mStr, dStr] = day.split('-');
                    return (
                      <th key={day} className={`p-3 border-b border-slate-800 text-center bg-slate-950 ${isToday ? 'bg-amber-500/10' : ''}`}>
                        <p className={`text-[10px] font-bold uppercase ${isToday ? 'text-amber-500' : 'text-slate-500'}`}>
                          {idx === 6 ? 'Chủ Nhật' : `Thứ ${idx + 2}`}
                        </p>
                        <p className={`text-sm mt-1 ${isToday ? 'text-amber-400 font-black' : 'text-slate-200 font-bold'}`}>
                          {Number(dStr)}/{Number(mStr)}
                        </p>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {shifts.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-12 text-slate-500 text-xs">
                      Chưa có khuôn mẫu ca nào.
                      {canCreateShift && (
                        <> Vui lòng bấm <strong>"Khuôn Ca"</strong> ở góc trên để tạo mới.</>
                      )}
                    </td>
                  </tr>
                ) : (
                  shifts.map((shift) => (
                    <tr key={shift.id}>
                      {/* CỘT THÔNG TIN KHUÔN CA */}
                      <td className="p-4 border-b border-r border-slate-800 bg-slate-950/40 align-top group/shift">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs font-bold text-amber-400">{shift.name}</span>
                          {(canUpdateShift || canDeleteShift) && (
                            <div className="flex gap-1 opacity-0 group-hover/shift:opacity-100 transition">
                              {canUpdateShift && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setShiftForm({ id: shift.id, name: shift.name, startTime: timeToStr(shift.startTime), endTime: timeToStr(shift.endTime), maxCapacity: shift.maxCapacity });
                                    setIsShiftManagerOpen(true);
                                  }}
                                  className="text-blue-400 hover:bg-slate-800 p-1 rounded cursor-pointer"
                                  title="Sửa khuôn ca"
                                >
                                  <Edit2 size={12} />
                                </button>
                              )}
                              {canDeleteShift && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteShiftTemplate(shift.id)}
                                  className="text-rose-400 hover:bg-slate-800 p-1 rounded cursor-pointer"
                                  title="Xóa khuôn ca"
                                >
                                  <Trash2 size={12} />
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <span className="text-[10px] font-medium text-slate-400 block mb-1">
                          {formatShiftRange(shift.startTime, shift.endTime)}
                        </span>
                        <span className="text-[9px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded-full">
                          Tối đa: {shift.maxCapacity} người
                        </span>
                      </td>

                      {/* 7 CỘT CÁC NGÀY TRONG TUẦN */}
                      {weekDays.map((day) => {
                        const currentSchedules = groupedSchedules[day]?.[shift.id] || [];
                        return (
                          <td
                            key={`${day}-${shift.id}`}
                            onClick={() => {
                              if (!guardPermission(['SCHEDULE_CREATE'])) return;
                              setAssignForm({ userIds: [], workDate: day, shift: shift });
                              setIsAssignModalOpen(true);
                            }}
                            className={`p-2 border-b border-r border-slate-800/50 align-top transition min-h-[120px] h-32 relative group ${
                              canAssignSchedule ? 'hover:bg-slate-800/50 cursor-pointer' : ''
                            }`}
                          >
                            <div className="flex flex-col gap-2 h-full">
                              {currentSchedules.map((sc) => {
                                const scStatus = String(sc.status || '').toUpperCase();
                                const isOfficial = OFFICIAL_STATUSES.has(scStatus);
                                const derived = deriveAttendanceState(sc);

                                return (
                                  <div
                                    key={sc.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setEditForm({
                                        id: sc.id,
                                        userId: sc.userId,
                                        staffName: sc.staffName,
                                        workDate: sc.workDate,
                                        shiftName: sc.shiftName,
                                        startTime: sc.startTime,
                                        endTime: sc.endTime,
                                        status: scStatus,
                                        reason: sc.reason || '',
                                        targetUserName: sc.targetUserName || '',
                                        checkInTime: sc.checkInTime ? timeToStr(sc.checkInTime) : '',
                                        checkOutTime: sc.checkOutTime ? timeToStr(sc.checkOutTime) : ''
                                      });
                                      setIsEditModalOpen(true);
                                    }}
                                    className={`p-2 rounded-lg border cursor-pointer transition flex flex-col gap-1 ${
                                      scStatus === 'PENDING'
                                        ? 'bg-amber-500/10 border-amber-500/30 border-dashed'
                                        : ['NO_SHOW', 'MISSING_CHECKOUT'].includes(derived.code)
                                          ? 'bg-rose-500/10 border-rose-500/30'
                                          : derived.code === 'UNRECORDED'
                                            ? 'bg-orange-500/10 border-orange-500/30'
                                            : 'bg-emerald-500/10 border-emerald-500/30'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className={`text-xs font-bold truncate ${
                                        scStatus === 'PENDING' ? 'text-amber-300' :
                                        ['NO_SHOW', 'MISSING_CHECKOUT'].includes(derived.code) ? 'text-rose-400' :
                                        'text-emerald-400'
                                      }`}>
                                        {sc.staffName || `ID: ${sc.userId}`}
                                      </span>
                                      {scStatus === 'REQUEST_OFF' && (
                                        <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 shrink-0">
                                          Xin nghỉ
                                        </span>
                                      )}
                                      {scStatus === 'REQUEST_SWAP' && (
                                        <span
                                          title={sc.targetUserName ? `Đang chờ ${sc.targetUserName} xác nhận đổi ca` : 'Đang chờ đồng nghiệp xác nhận đổi ca'}
                                          className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 shrink-0"
                                        >
                                          Chờ đổi ca
                                        </span>
                                      )}
                                    </div>

                                    {scStatus === 'REQUEST_SWAP' && sc.targetUserName && (
                                      <span className="text-[9px] text-blue-300/90 truncate">
                                        ⇄ Chờ {sc.targetUserName}
                                      </span>
                                    )}

                                    {isOfficial && (
                                      <div
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (!guardPermission(['ATTENDANCE_UPDATE'])) return;
                                          setAttendanceForm({
                                            scheduleId: sc.id,
                                            staffName: sc.staffName,
                                            workDate: sc.workDate,
                                            shiftName: sc.shiftName,
                                            startTime: sc.startTime,
                                            endTime: sc.endTime,
                                            checkIn: sc.checkInTime ? timeToStr(sc.checkInTime) : '',
                                            checkOut: sc.checkOutTime ? timeToStr(sc.checkOutTime) : '',
                                            note: sc.note || ''
                                          });
                                          setIsAttendanceEditOpen(true);
                                        }}
                                        title={canUpdateAttendance ? 'Click để sửa giờ vào/ra' : 'Giờ chấm công'}
                                        className={`flex flex-col gap-0.5 mt-0.5 pt-1 border-t border-slate-700/50 rounded transition px-1 ${
                                          canUpdateAttendance ? 'hover:bg-slate-800/70' : ''
                                        }`}
                                      >
                                        <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded w-max ${derived.badgeCls}`}>
                                          {derived.label}
                                        </span>

                                        {(sc.checkInTime || sc.checkOutTime) ? (
                                          <span className="text-[9px] font-medium text-slate-300 mt-0.5">
                                            {sc.checkInTime ? timeToStr(sc.checkInTime) : '--:--'} ➔ {sc.checkOutTime ? timeToStr(sc.checkOutTime) : '--:--'}
                                            {sc.checkInTime && sc.checkOutTime && Number(sc.totalHours || 0) > 0 && (
                                              <span className="text-emerald-400 ml-1 font-bold">({Number(sc.totalHours).toFixed(2)}h)</span>
                                            )}
                                          </span>
                                        ) : (
                                          <span className="text-[9px] text-slate-500 mt-0.5">--:-- ➔ --:--</span>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}

                              {canAssignSchedule && (
                                <div className="absolute inset-0 m-auto flex items-center justify-center opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity">
                                  <Plus size={24} className="text-slate-600" />
                                </div>
                              )}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* --- MODAL 1: QUẢN LÝ KHUÔN MẪU CA --- */}
      {isShiftManagerOpen && canManageShift && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-2xl rounded-3xl p-6 shadow-2xl flex flex-col sm:flex-row gap-6 relative">
            <button type="button" onClick={() => setIsShiftManagerOpen(false)} className="absolute top-4 right-4 text-slate-500 hover:text-white bg-slate-800 p-1.5 rounded-lg cursor-pointer"><XCircle size={16} /></button>
            <div className={`${(canCreateShift || canUpdateShift) ? 'sm:w-1/2 sm:border-r border-slate-800 sm:pr-6' : 'w-full'}`}>
              <h3 className="text-base font-bold text-amber-500 flex items-center gap-2 mb-4"><Settings size={18} /> Danh sách Khuôn mẫu</h3>
              <div className="space-y-3 max-h-[400px] overflow-y-auto custom-scrollbar pr-2">
                {shifts.map((s) => (
                  <div key={s.id} className="bg-slate-950 border border-slate-800 p-3 rounded-xl flex justify-between items-center">
                    <div>
                      <p className="text-xs font-bold text-slate-200">{s.name}</p>
                      <p className="text-[10px] text-slate-500">{formatShiftRange(s.startTime, s.endTime)}</p>
                    </div>
                    <div className="flex gap-1">
                      {canUpdateShift && (
                        <button type="button" onClick={() => setShiftForm({ id: s.id, name: s.name, startTime: timeToStr(s.startTime), endTime: timeToStr(s.endTime), maxCapacity: s.maxCapacity })} className="p-1.5 text-blue-400 hover:bg-slate-800 rounded cursor-pointer"><Edit2 size={14} /></button>
                      )}
                      {canDeleteShift && (
                        <button type="button" onClick={() => handleDeleteShiftTemplate(s.id)} className="p-1.5 text-rose-400 hover:bg-slate-800 rounded cursor-pointer"><Trash2 size={14} /></button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {(canCreateShift || (shiftForm.id && canUpdateShift)) && (
              <div className="sm:w-1/2">
                <h3 className="text-sm font-bold text-emerald-400 mb-4">{shiftForm.id ? 'Sửa Khuôn Ca' : 'Tạo Khuôn Ca Mới'}</h3>
                <form onSubmit={handleSaveShift} className="space-y-3">
                  <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Tên Ca</label><input required type="text" className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-slate-200 outline-none" value={shiftForm.name} onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })} /></div>
                  <div className="grid grid-cols-2 gap-2">
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Bắt đầu</label><input required type="time" className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-slate-200 outline-none [color-scheme:dark]" value={shiftForm.startTime} onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })} /></div>
                    <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Kết thúc</label><input required type="time" className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-slate-200 outline-none [color-scheme:dark]" value={shiftForm.endTime} onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })} /></div>
                  </div>
                  <div><label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Số lượng tối đa</label><input required type="number" min="1" className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-xs text-slate-200 outline-none" value={shiftForm.maxCapacity} onChange={(e) => setShiftForm({ ...shiftForm, maxCapacity: e.target.value })} /></div>
                  <div className="flex gap-2 pt-2">
                    <button type="submit" className="flex-1 bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold py-2 rounded-lg text-xs transition cursor-pointer">{shiftForm.id ? 'Cập Nhật' : 'Tạo Mới'}</button>
                    {shiftForm.id && <button type="button" onClick={() => setShiftForm({ id: null, name: '', startTime: '', endTime: '', maxCapacity: 1 })} className="flex-1 bg-slate-800 text-slate-300 font-bold py-2 rounded-lg text-xs cursor-pointer">Hủy</button>}
                  </div>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* --- MODAL 2: XẾP CA NHANH (CHỌN NHIỀU NGƯỜI) --- */}
      {isAssignModalOpen && canAssignSchedule && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative">
            <button type="button" onClick={() => setIsAssignModalOpen(false)} className="absolute top-4 right-4 text-slate-500 hover:text-white bg-slate-800 p-1.5 rounded-lg cursor-pointer"><XCircle size={16} /></button>
            <h3 className="text-base font-bold text-amber-500 mb-1 flex items-center gap-2"><UserPlus size={18} /> Xếp Ca Cho Nhân Viên</h3>
            <p className="text-xs font-semibold text-emerald-400 mb-1">
              Ca: {assignForm.shift?.name} ({formatShiftRange(assignForm.shift?.startTime, assignForm.shift?.endTime)})
            </p>
            <p className="text-[10px] text-slate-400 mb-5">Ngày: {assignForm.workDate}</p>

            <form onSubmit={handleAssignSubmit} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-2">
                  Chọn Nhân viên ({assignForm.userIds.length} đang chọn)
                </label>
                <div className="bg-slate-950 border border-slate-700 rounded-lg max-h-48 overflow-y-auto custom-scrollbar p-2 space-y-1">
                  {employees.map((emp) => (
                    <label key={emp.userId} className="flex items-center gap-3 p-2 hover:bg-slate-800 rounded-lg cursor-pointer transition">
                      <input
                        type="checkbox"
                        className="w-4 h-4 rounded border-slate-600 accent-amber-500"
                        checked={assignForm.userIds.includes(emp.userId)}
                        onChange={() => toggleUserSelection(emp.userId)}
                      />
                      <div className="flex-1 flex justify-between items-center">
                        <span className="text-xs text-slate-200">{emp.fullName}</span>
                        <span className="text-[9px] bg-slate-800 text-slate-400 px-2 py-0.5 rounded">{getRoleBadge(emp.roleName)}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
              <button type="submit" className="w-full bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer">
                Lưu Danh Sách
              </button>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL 3: CHI TIẾT & SỬA LỊCH LÀM --- */}
      {isEditModalOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-3xl p-6 shadow-2xl relative">
            <button type="button" onClick={() => setIsEditModalOpen(false)} className="absolute top-4 right-4 text-slate-500 hover:text-white bg-slate-800 p-1.5 rounded-lg cursor-pointer"><XCircle size={16} /></button>
            <h3 className="text-base font-bold text-blue-400 mb-1 flex items-center gap-2">
              <Edit2 size={16} /> Chi Tiết & Sửa Lịch Làm
            </h3>
            <p className="text-xs text-slate-400 mb-4">Xem thông tin, đổi ca hoặc duyệt lịch đăng ký</p>

            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 mb-4 flex items-center justify-between text-xs">
              <div>
                <span className="text-[10px] text-slate-500 block">Trạng thái lịch làm</span>
                <span className={`font-bold ${editModalApprovalInfo.cls}`}>
                  {editModalApprovalInfo.label}
                </span>
                {editForm.status === 'REQUEST_SWAP' && editForm.targetUserName && (
                  <span className="text-[10px] text-blue-300/80 block mt-0.5">
                    Đồng nghiệp: {editForm.targetUserName}
                  </span>
                )}
              </div>
              {editForm.status !== 'PENDING' && (
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 block mb-0.5">Chấm công (tự suy ra)</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${editModalDerivedState.badgeCls}`}>
                    {editModalDerivedState.label}
                  </span>
                </div>
              )}
            </div>

            {editForm.status === 'PENDING' && canApproveSchedule && (
              <div className="flex gap-2 mb-4">
                <button
                  type="button"
                  onClick={() => handleUpdateScheduleStatus(editForm.id, 'APPROVED')}
                  className="flex-1 bg-emerald-500/20 text-emerald-400 border border-emerald-500/50 font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 hover:bg-emerald-500/30 transition cursor-pointer"
                >
                  <CheckCircle size={15} /> Duyệt Lịch
                </button>
                <button
                  type="button"
                  onClick={() => handleUpdateScheduleStatus(editForm.id, 'REJECTED')}
                  className="flex-1 bg-amber-500/20 text-amber-400 border border-amber-500/50 font-bold py-2.5 rounded-xl text-xs flex items-center justify-center gap-1.5 hover:bg-amber-500/30 transition cursor-pointer"
                >
                  <XCircle size={15} /> Từ Chối
                </button>
              </div>
            )}

            <form onSubmit={handleSaveScheduleEdit} className="space-y-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Nhân viên đảm nhận</label>
                <select
                  disabled={!canUpdateSchedule}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 outline-none cursor-pointer disabled:opacity-60"
                  value={editForm.userId}
                  onChange={(e) => setEditForm({ ...editForm, userId: e.target.value })}
                  required
                >
                  {employees.map((emp) => (
                    <option key={emp.userId} value={emp.userId}>
                      {emp.fullName} ({getRoleBadge(emp.roleName)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Ngày làm</label>
                  <input
                    type="date"
                    disabled={!canUpdateSchedule}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 outline-none [color-scheme:dark] disabled:opacity-60"
                    value={editForm.workDate}
                    onChange={(e) => setEditForm({ ...editForm, workDate: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Khung ca</label>
                  <select
                    disabled={!canUpdateSchedule}
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 outline-none cursor-pointer disabled:opacity-60"
                    value={editForm.shiftName}
                    onChange={(e) => setEditForm({ ...editForm, shiftName: e.target.value })}
                    required
                  >
                    {shifts.map((s) => (
                      <option key={s.id} value={s.name}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">Ghi chú lịch</label>
                <input
                  type="text"
                  maxLength={250}
                  disabled={!canUpdateSchedule}
                  placeholder="Ghi chú thêm (nếu có)..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 outline-none disabled:opacity-60"
                  value={editForm.reason}
                  onChange={(e) => setEditForm({ ...editForm, reason: e.target.value })}
                />
              </div>

              <div className="flex gap-2 pt-2">
                {canDeleteSchedule && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSchedule(editForm.id)}
                    className="px-4 py-2.5 bg-rose-500/20 text-rose-400 border border-rose-500/40 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 hover:bg-rose-500/30 transition cursor-pointer"
                  >
                    <Trash2 size={14} /> Xóa ca
                  </button>
                )}
                {canUpdateSchedule ? (
                  <button
                    type="submit"
                    className="flex-1 bg-blue-500 hover:bg-blue-600 text-white font-bold py-2.5 rounded-xl text-xs transition cursor-pointer"
                  >
                    Lưu Thay Đổi
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsEditModalOpen(false)}
                    className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer"
                  >
                    Đóng
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* --- MODAL 4: TÍNH LƯƠNG & DASHBOARD --- */}
      {isSalaryModalOpen && canViewSalary && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-xl rounded-3xl p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => { setIsSalaryModalOpen(false); setSalaryData(null); setSelectedUserIdForSalary(''); }}
              className="absolute top-4 right-4 text-slate-500 hover:text-white bg-slate-800 p-1.5 rounded-lg cursor-pointer"
            >
              <XCircle size={16} />
            </button>

            <h3 className="text-xl font-black text-emerald-400 mb-1 flex items-center gap-2">
              <TrendingUp size={24} /> Bảng Lương Nhân Viên
            </h3>
            <p className="text-xs text-slate-500 mb-6">Đồng bộ công thức giờ làm chuẩn theo khung ca từng tháng</p>

            <form onSubmit={handleCalculateSalary} className="flex gap-2 mb-6">
              <select
                required
                className="w-1/2 bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 outline-none cursor-pointer focus:border-emerald-500"
                value={selectedUserIdForSalary}
                onChange={(e) => setSelectedUserIdForSalary(e.target.value)}
              >
                <option value="" disabled>-- Chọn nhân viên --</option>
                {employees.map((emp) => (
                  <option key={emp.userId} value={emp.userId}>
                    {emp.fullName} {emp.roleName ? `(${getRoleBadge(emp.roleName)})` : ''}
                  </option>
                ))}
              </select>

              <select
                className="w-1/4 bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 cursor-pointer"
                value={salaryFilter.month}
                onChange={(e) => setSalaryFilter({ ...salaryFilter, month: e.target.value })}
              >
                {[...Array(12).keys()].map((m) => (
                  <option key={m + 1} value={m + 1}>Tháng {m + 1}</option>
                ))}
              </select>

              <select
                className="w-1/4 bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 cursor-pointer"
                value={salaryFilter.year}
                onChange={(e) => setSalaryFilter({ ...salaryFilter, year: e.target.value })}
              >
                {[2024, 2025, 2026, 2027].map((y) => (
                  <option key={y} value={y}>Năm {y}</option>
                ))}
              </select>

              <button type="submit" className="bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-bold px-4 rounded-xl text-xs transition cursor-pointer shadow-lg shadow-emerald-500/20">
                Xuất
              </button>
            </form>

            {salaryData && (
              <div className="animate-fadeIn space-y-4">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  <div className="bg-slate-950 border border-slate-800 p-2.5 rounded-2xl flex flex-col items-center justify-center text-center">
                    <span className="text-base font-black text-slate-200">
                      {salaryData.completedShifts ?? 0}/{salaryData.totalShifts ?? salaryData.stats?.totalShifts ?? 0}
                    </span>
                    <span className="text-[9px] text-slate-500 uppercase font-bold mt-0.5">Hoàn thành</span>
                  </div>
                  <div className="bg-emerald-950/30 border border-emerald-900/50 p-2.5 rounded-2xl flex flex-col items-center justify-center text-center">
                    <span className="text-base font-black text-emerald-400">{salaryData.onTimeCount ?? salaryData.stats?.onTime ?? 0}</span>
                    <span className="text-[9px] text-emerald-500 uppercase font-bold mt-0.5">Đúng giờ</span>
                  </div>
                  <div className="bg-amber-950/30 border border-amber-900/50 p-2.5 rounded-2xl flex flex-col items-center justify-center text-center">
                    <span className="text-base font-black text-amber-400">{salaryData.lateCount ?? salaryData.stats?.late ?? 0}</span>
                    <span className="text-[9px] text-amber-500 uppercase font-bold mt-0.5">Đi trễ</span>
                  </div>
                  <div className="bg-yellow-950/30 border border-yellow-900/50 p-2.5 rounded-2xl flex flex-col items-center justify-center text-center">
                    <span className="text-base font-black text-yellow-400">{salaryData.earlyLeaveCount ?? salaryData.stats?.earlyLeave ?? 0}</span>
                    <span className="text-[9px] text-yellow-500 uppercase font-bold mt-0.5">Về sớm</span>
                  </div>
                  <div className="bg-orange-950/30 border border-orange-900/50 p-2.5 rounded-2xl flex flex-col items-center justify-center text-center">
                    <span className="text-base font-black text-orange-400">{salaryData.unrecordedCount ?? salaryData.missingCheckoutCount ?? 0}</span>
                    <span className="text-[9px] text-orange-500 uppercase font-bold mt-0.5">Chưa ghi nhận</span>
                  </div>
                  <div className="bg-rose-950/30 border border-rose-900/50 p-2.5 rounded-2xl flex flex-col items-center justify-center text-center">
                    <span className="text-base font-black text-rose-400">{salaryData.noShowCount ?? salaryData.stats?.abandoned ?? 0}</span>
                    <span className="text-[9px] text-rose-500 uppercase font-bold mt-0.5">Bỏ ca</span>
                  </div>
                </div>

                <div className="bg-gradient-to-r from-emerald-900/40 to-slate-950 p-5 rounded-2xl border border-emerald-800/50 relative overflow-hidden">
                  <div className="absolute right-0 top-0 opacity-10 transform translate-x-4 -translate-y-4">
                    <DollarSign size={100} />
                  </div>
                  <div className="flex justify-between items-end mb-2 relative z-10">
                    <div>
                      <p className="text-xs text-emerald-500/70 font-bold uppercase mb-1">
                        Lương {salaryData.period}
                      </p>
                      <p className="text-xl text-slate-100 font-bold">
                        {Number(salaryData.totalWorkedHours ?? salaryData.totalHours ?? 0).toFixed(2)}{' '}
                        <span className="text-sm text-slate-500 font-medium">giờ tính lương</span>
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] text-slate-500 mb-1">Mức lương: {formatMoneyVnd(Number(salaryData.hourlyWage || 0))} / giờ</p>
                    </div>
                  </div>
                  <div className="pt-4 border-t border-emerald-900/50 flex justify-between items-center relative z-10">
                    <p className="text-sm text-slate-300 font-bold">Tổng Thanh Toán</p>
                    <p className="text-3xl text-emerald-400 font-black drop-shadow-[0_0_10px_rgba(52,211,153,0.3)]">
                      {Number(salaryData.currentSalary || 0).toLocaleString('vi-VN')} <span className="text-lg">₫</span>
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* --- MODAL 5: NHẬP / SỬA GIỜ CHẤM CÔNG --- */}
      {isAttendanceEditOpen && canUpdateAttendance && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-3xl p-6 shadow-2xl relative">
            <button type="button" onClick={() => setIsAttendanceEditOpen(false)} className="absolute top-4 right-4 text-slate-500 hover:text-white bg-slate-800 p-1.5 rounded-lg cursor-pointer"><XCircle size={16} /></button>
            <h3 className="text-base font-bold text-amber-500 mb-1 flex items-center gap-2">
              <RefreshCw size={16} /> Quản Lý Giờ Chấm Công
            </h3>
            <p className="text-xs text-slate-400 mb-0.5">
              Nhân viên: <strong className="text-white">{attendanceForm.staffName}</strong>
            </p>
            <p className="text-[11px] text-slate-500 mb-3">
              {attendanceForm.shiftName} ({formatShiftRange(attendanceForm.startTime, attendanceForm.endTime)}) • {attendanceForm.workDate}
            </p>

            <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 mb-4 flex items-center justify-between">
              <span className="text-[10px] text-slate-400 font-semibold">Trạng thái suy ra:</span>
              {attendanceInvalid ? (
                <span className="text-[10px] font-bold text-rose-400">Giờ chấm công chưa hợp lệ</span>
              ) : (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${attendanceModalPreview.badgeCls}`}>
                  {attendanceModalPreview.label}
                </span>
              )}
            </div>

            <form onSubmit={handleManualAttendanceUpdate} className="space-y-4">
              <ManualAttendanceFields form={attendanceForm} setForm={setAttendanceForm} errors={attendanceErrors} />

              <div>
                <label className="block text-[10px] font-bold text-slate-400 mb-1">Ghi chú điều chỉnh</label>
                <input
                  type="text"
                  maxLength={250}
                  placeholder="VD: Chấm bù do nhân viên quên check-out..."
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2.5 text-xs text-slate-200 outline-none"
                  value={attendanceForm.note}
                  onChange={(e) => setAttendanceForm({ ...attendanceForm, note: e.target.value })}
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleDeleteAttendance}
                  className="px-3.5 py-2.5 bg-rose-500/20 text-rose-400 border border-rose-500/40 font-bold rounded-xl text-xs hover:bg-rose-500/30 transition cursor-pointer"
                >
                  Xóa chấm công
                </button>
                <button
                  type="submit"
                  disabled={attendanceInvalid}
                  className="flex-1 bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold py-2.5 rounded-xl text-xs transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Lưu Chấm Công
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CONFIRM MODAL */}
      {confirmModal.isOpen && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-[80] animate-fadeIn">
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-3xl shadow-2xl max-w-sm w-full">
            <h3 className="text-base font-bold text-slate-200 mb-2">Xác nhận</h3>
            <p className="text-sm text-slate-400 mb-6">{confirmModal.message}</p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmModal({ isOpen: false, message: '', onConfirm: null })}
                className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={() => {
                  confirmModal.onConfirm?.();
                  setConfirmModal({ isOpen: false, message: '', onConfirm: null });
                }}
                className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-xs font-bold transition cursor-pointer"
              >
                Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST THÔNG BÁO */}
      {alert.isOpen && <ActionNotice {...alert} noticeKey={alert} floating />}
    </div>
  );
}
