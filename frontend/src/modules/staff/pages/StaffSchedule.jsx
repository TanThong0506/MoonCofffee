import ActionNotice from '../../../components/ActionNotice';
import { Link } from 'react-router-dom';
import React, { useState, useEffect, useMemo, useCallback, useRef, useId } from 'react';
import LoadingState from '../../../components/LoadingState';
import { useLiveRefresh } from '../../../api/useLiveRefresh';
import { staffApi } from '../../../api/staff/staffApi';
import { getApiErrorMessage as extractErrorMsg } from '../../../api/apiErrors';
import { formatShiftRange } from '../../../utils/manualAttendance';
import {
  ChevronDown, ChevronLeft, ChevronRight, Plus,
  UserX, RefreshCw, Loader2, X, Trash2,
  ArrowLeftRight, Check, Ban
} from 'lucide-react';

// =========================================================================
// HELPERS CHUẨN HÓA DỮ LIỆU & THỜI GIAN
// =========================================================================
const getStartOfWeek = (date) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  return new Date(d.setDate(diff));
};

const formatDateStr = (date) => {
  const d = new Date(date);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const formatDisplayDate = (dateStr) => {
  if (!dateStr) return '';
  return String(dateStr).split('T')[0].split('-').reverse().join('/');
};

const formatDisplayTime = (timeStr) => {
  if (!timeStr) return '';
  const str = String(timeStr);
  // Hỗ trợ cả "07:30:00" lẫn ISO LocalDateTime "2026-11-23T07:30:00"
  const timePart = str.includes('T') ? str.split('T')[1] : str;
  return timePart.substring(0, 5);
};

const normalizeShiftKey = (name) => String(name || '').trim().toLowerCase();
const slotKey = (date, shift) => `${date}:${normalizeShiftKey(shift)}`;

const normalizeRole = (rawRole) => {
  if (!rawRole) return '';
  const target = Array.isArray(rawRole) ? rawRole[0] : rawRole;
  const str = typeof target === 'object'
    ? (target.roleName || target.role_name || target.name || '')
    : String(target);
  return str.trim().toUpperCase().replace(/^ROLE_/, '');
};

const ROLE_LABEL_MAP = {
  WAITER: 'Phục vụ',
  CASHIER: 'Thu ngân',
  BARISTA: 'Pha chế',
  MANAGER: 'Quản lý',
  OWNER: 'Chủ quán',
  ADMIN: 'Admin'
};

const formatRoleLabel = (roleName) => {
  const normalized = normalizeRole(roleName);
  return ROLE_LABEL_MAP[normalized] || normalized || 'Nhân viên';
};

// Tách chuỗi "[Đổi với ca #12 (2026-11-25 - Ca Chiều)] Lý do..." từ backend
const parseSwapReason = (rawReason) => {
  if (!rawReason) return { targetShiftSummary: '', note: '' };
  const match = String(rawReason).match(/^\[Đổi với ca #\d+\s*\(([^)]+)\)\]\s*(.*)$/);
  if (match) {
    const rawSlot = match[1]; // VD: "2026-11-25 - Ca Chiều"
    const formattedSlot = rawSlot.replace(/(\d{4})-(\d{2})-(\d{2})/, '$3/$2/$1');
    return {
      targetShiftSummary: formattedSlot,
      note: (match[2] || '').trim()
    };
  }
  return { targetShiftSummary: '', note: String(rawReason).trim() };
};

const unwrapList = (res) => {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.result)) return res.result;
  if (Array.isArray(res?.data)) return res.data;
  return [];
};

const unwrapMessage = (res, fallback) => {
  if (typeof res === 'string' && res.trim()) return res;
  if (typeof res?.message === 'string' && res.message.trim()) return res.message;
  return fallback;
};

const STATUS_BADGE_MAP = {
  PENDING: { label: 'Chờ duyệt', cls: 'bg-amber-100 text-amber-800' },
  APPROVED: { label: 'Đã duyệt', cls: 'bg-emerald-100 text-emerald-800' },
  REQUEST_OFF: { label: 'Xin nghỉ', cls: 'bg-purple-100 text-purple-800' },
  REQUEST_SWAP: { label: 'Chờ đổi ca', cls: 'bg-blue-100 text-blue-800' },
  NO_SHOW: { label: 'Bỏ ca', cls: 'bg-rose-100 text-rose-800' },
  MISSING_CHECKOUT: { label: 'Quên check-out', cls: 'bg-orange-100 text-orange-800' },
  REJECTED: { label: 'Từ chối', cls: 'bg-slate-200 text-slate-700' },
  CANCELLED: { label: 'Đã hủy', cls: 'bg-slate-200 text-slate-700' }
};

function TimetableCard({ item, shift, onScheduleClick, onSwapClick }) {
  const colleague = Boolean(item.roleLabel);
  const past = item.schedulePhase === 'PAST';
  const working = item.schedulePhase === 'IN_PROGRESS';
  const status = String(item.status || '').toUpperCase();
  const badge = colleague || past ? null : working ? { label: 'Đang làm', cls: 'bg-blue-100 text-blue-900' }
    : STATUS_BADGE_MAP[status];
  const swap = colleague && item.canRequestSwap;
  const ownAction = !colleague && !past && !working && (item.canEditOrDelete ? 'Sửa / xóa'
    : status === 'REQUEST_SWAP' ? 'Xem yêu cầu đổi ca'
    : item.canRequestLeaveOrSwap ? 'Xin nghỉ / đổi ca' : '');
  const Card = swap || ownAction ? 'button' : 'div';
  const plannedTime = formatShiftRange(item.scheduledStartTime, item.scheduledEndTime);
  return (
    <Card {...(Card === 'button' ? { type: 'button', onClick: () => swap ? onSwapClick(item) : onScheduleClick(item) } : {})}
      className={`block w-full rounded-lg border border-l-3 border-[#e4d3b8] bg-[#fffaf0] px-2.5 py-2 text-left
        ${colleague ? 'border-l-[#ddd0bf]' : 'border-l-[#b28653]'}
        ${Card === 'button' ? 'hover:bg-[#f6ead6] focus-visible:outline-2 focus-visible:outline-[#805026]' : ''}`}>
      <span className="block break-words text-xs font-semibold text-[#39281c]">{colleague ? item.fullName : 'Ca của tôi'}</span>
      {colleague && <span className="block text-[11px] text-[#72533a]">{item.roleLabel}</span>}
      {plannedTime !== formatShiftRange(shift.startTime, shift.endTime) &&
        <span className="block text-[11px] text-[#72533a]">{plannedTime}</span>}
      {badge && <span className={`mt-1 inline-block rounded-md px-1.5 py-0.5 text-[11px] ${badge.cls}`}>{badge.label}</span>}
      {(swap || ownAction) && <span className="mt-1 block text-[11px] font-semibold text-[#805026]">{swap ? 'Đổi với ca này' : ownAction}</span>}
    </Card>
  );
}

function ShiftHeading({ shift }) {
  return (
    <>
      <span className="block break-words text-sm font-bold text-[#39281c]">{shift.name}</span>
      <span className="block text-xs font-normal tabular-nums text-[#72533a]">{formatShiftRange(shift.startTime, shift.endTime)}</span>
    </>
  );
}

export function StaffWeekTimetable({
  weekDays, schedules, shifts, today, canRegisterSlot, onRegister, onScheduleClick, onSwapClick,
}) {
  const dayGroup = useId();
  const bySlot = new Map();
  const templates = new Map(shifts.map((shift) => [normalizeShiftKey(shift.name), shift]));
  for (const schedule of schedules) {
    const key = slotKey(schedule.workDate, schedule.shiftName);
    if (!bySlot.has(key)) bySlot.set(key, []);
    bySlot.get(key).push(schedule);
    const shiftName = normalizeShiftKey(schedule.shiftName);
    if (!templates.has(shiftName)) {
      templates.set(shiftName, {
        name: schedule.shiftName, startTime: schedule.scheduledStartTime, endTime: schedule.scheduledEndTime,
      });
    }
  }
  const shiftRows = [...templates.values()].sort((a, b) =>
    String(a.startTime || '').localeCompare(String(b.startTime || '')) || a.name.localeCompare(b.name, 'vi'));

  const renderSlot = (day, shift) => {
    const items = bySlot.get(slotKey(day.dateStr, shift.name)) ?? [];
    const canRegister = canRegisterSlot(day.dateStr, shift);
    return (
      <div className="space-y-1.5">
        {items.map((item) => <TimetableCard key={item.scheduleId ?? item.id} item={item} shift={shift}
          onScheduleClick={onScheduleClick} onSwapClick={onSwapClick} />)}
        {canRegister && (
          <button type="button" aria-label={`Đăng ký ca ${shift.name} ngày ${formatDisplayDate(day.dateStr)}`}
            onClick={() => onRegister(day.dateStr, shift)}
            className="flex min-h-9 w-full items-center justify-center gap-1 rounded-lg border border-dashed border-[#ccb292] px-1.5 text-xs font-semibold text-[#6d4727] hover:bg-[#f6ead6]">
            <Plus size={14} aria-hidden="true" /> Đăng ký
          </button>
        )}
        {!items.length && !canRegister && <span className="block py-1 text-center text-xs text-[#80674f]" aria-label="Chưa xếp ca">—</span>}
      </div>
    );
  };

  if (!shiftRows.length) {
    return <p className="rounded-xl border border-[#e4d3b8] bg-[#fffcf7] p-4 text-sm text-[#72533a]">Chưa có khung ca để hiển thị.</p>;
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-[#e4d3b8] bg-[#fffcf7]">
      <section aria-label="Lịch làm theo ngày" className="divide-y divide-[#ede0ce] lg:hidden">
        {weekDays.map((day) => {
          const isToday = day.dateStr === today;
          return (
            <details key={day.dateStr} name={dayGroup} className="group">
              <summary aria-current={isToday ? 'date' : undefined}
                className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-[#39281c] transition-colors
                  hover:bg-[#f7eedf] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#805026]
                  group-open:bg-[#f2e7d6] [&::-webkit-details-marker]:hidden ${isToday ? 'bg-[#fbf1df]' : ''}`}>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-sm font-bold">{day.dayName}</span>
                  {isToday && <span className="text-[11px] font-semibold text-[#805026]">Hôm nay</span>}
                </span>
                <span className="flex shrink-0 items-center gap-2 text-[#72533a]">
                  <time dateTime={day.dateStr} className="text-xs tabular-nums">{formatDisplayDate(day.dateStr)}</time>
                  <ChevronDown size={17} aria-hidden="true" className="motion-safe:transition-transform group-open:rotate-180" />
                </span>
              </summary>
              <div className="divide-y divide-[#ede0ce] border-t border-[#ede0ce]">
                {shiftRows.map((shift) => (
                  <section key={shift.name} className="grid grid-cols-[minmax(6rem,2fr)_minmax(0,3fr)] items-start gap-2 p-2.5">
                    <h3 className="px-0.5 py-1"><ShiftHeading shift={shift} /></h3>
                    {renderSlot(day, shift)}
                  </section>
                ))}
              </div>
            </details>
          );
        })}
      </section>
      <table className="hidden w-full table-fixed border-collapse lg:table" aria-label="Thời khóa biểu nhân viên">
        <thead className="bg-[#f7eedf] text-[#39281c]">
          <tr>
            <th scope="col" className="w-28 border-b border-[#ede0ce] px-3 py-2.5 text-left text-sm xl:w-36">Khung ca</th>
            {weekDays.map((day) => (
              <th key={day.dateStr} scope="col" aria-current={day.dateStr === today ? 'date' : undefined}
                className={`border-b border-l border-[#ede0ce] px-2 py-2.5 text-sm ${day.dateStr === today ? 'bg-[#efe0c6]' : ''}`}>
                {day.shortDayName} <time dateTime={day.dateStr} className="ml-1 text-xs font-normal">{day.dateObj.getDate()}/{day.dateObj.getMonth() + 1}</time>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shiftRows.map((shift) => (
            <tr key={shift.name} className="border-b border-[#ede0ce] last:border-b-0">
              <th scope="row" className="bg-[#fbf4e8] px-3 py-3 text-left align-top"><ShiftHeading shift={shift} /></th>
              {weekDays.map((day) => (
                <td key={day.dateStr} className={`border-l border-[#ede0ce] p-1.5 align-top ${day.dateStr === today ? 'bg-[#fbf1df]' : ''}`}>
                  {renderSlot(day, shift)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const workedHours = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });

function ScheduleResults({ schedules }) {
  if (!schedules.length) {
    return <p className="rounded-xl border border-[#e4d3b8] bg-[#fffcf7] p-5 text-sm text-[#72533a]">Tuần này chưa có kết quả chấm công.</p>;
  }
  return (
    <ul className="divide-y divide-[#ede0ce] rounded-2xl border border-[#e4d3b8] bg-[#fffcf7]">
      {schedules.map((item) => (
        <li key={item.scheduleId} className="space-y-2 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#39281c]">{item.shiftName} · {formatDisplayDate(item.workDate)}</h3>
            <span className="rounded-md bg-[#f4e8d6] px-2 py-1 text-xs font-semibold text-[#5f422a]">
              {item.attendanceStatusLabel || STATUS_BADGE_MAP[item.status]?.label || 'Chưa ghi nhận'}
            </span>
          </div>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Khung giờ', formatShiftRange(item.scheduledStartTime, item.scheduledEndTime)],
              ['Giờ vào', formatDisplayTime(item.actualCheckIn)],
              ['Giờ ra', item.attendanceStatus !== 'MISSING_CHECKOUT' && formatDisplayTime(item.actualCheckOut)],
              ['Giờ tính công', item.totalHours != null && `${workedHours.format(Number(item.totalHours))} giờ`],
            ].map(([label, value]) => (
              <div key={label} className="text-xs">
                <dt className="text-[#72533a]">{label}</dt>
                <dd className="mt-0.5 font-semibold tabular-nums text-[#39281c]">{value || '—'}</dd>
              </div>
            ))}
          </dl>
        </li>
      ))}
    </ul>
  );
}

// =========================================================================
// COMPONENT CHÍNH
// =========================================================================
const StaffSchedule = () => {

  const userInfo = useMemo(() => {
    try {
      const stored = localStorage.getItem('user_info') || localStorage.getItem('user') || '{}';
      return JSON.parse(stored);
    } catch {
      return {};
    }
  }, []);

  const currentUserId = Number(userInfo.id || userInfo.userId || userInfo.staffId || 0);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [schedules, setSchedules] = useState([]);
  const [teamShifts, setTeamShifts] = useState([]);
  const [view, setView] = useState('TEAM');
  const [lockedSlots, setLockedSlots] = useState([]);
  const [scheduleError, setScheduleError] = useState('');
  const scheduleRequest = useRef(0);
  const [shiftsList, setShiftsList] = useState([]);
  const [shiftsError, setShiftsError] = useState('');
  const [colleagues, setColleagues] = useState([]);

  // Lời mời đổi ca từ đồng nghiệp
  const [incomingSwaps, setIncomingSwaps] = useState([]);
  const [replyNotes, setReplyNotes] = useState({});
  const [respondingSwapId, setRespondingSwapId] = useState(null);

  // Danh sách ca có thể đổi của đồng nghiệp đang chọn
  const [targetUserShifts, setTargetUserShifts] = useState([]);
  const [loadingTargetShifts, setLoadingTargetShifts] = useState(false);
  const targetShiftRequest = useRef(0);
  const ownSwapRequest = useRef(0);
  const [ownSwapOptions, setOwnSwapOptions] = useState({ shifts: [], loading: false, error: '' });

  const [currentWeekStart, setCurrentWeekStart] = useState(() => getStartOfWeek(new Date()));

  const [todayStr, setTodayStr] = useState(() => formatDateStr(new Date()));
  const thisWeekStart = useMemo(() => getStartOfWeek(`${todayStr}T00:00:00`), [todayStr]);

  const startOfNextWeek = useMemo(() => {
    const d = new Date(thisWeekStart);
    d.setDate(d.getDate() + 7);
    return d;
  }, [thisWeekStart]);

  const nextWeekStartStr = useMemo(() => formatDateStr(startOfNextWeek), [startOfNextWeek]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }).map((_, i) => {
      const d = new Date(currentWeekStart);
      d.setDate(d.getDate() + i);
      d.setHours(0, 0, 0, 0);
      return {
        dateObj: d,
        dateStr: formatDateStr(d),
        dayName: i === 6 ? 'Chủ Nhật' : `Thứ ${i + 2}`,
        shortDayName: i === 6 ? 'CN' : `Th ${i + 2}`
      };
    });
  }, [currentWeekStart]);

  const [toast, setToast] = useState({ show: false, type: '', message: '' });

  // Modal 1: Đăng ký ca mới (tuần tới trở đi)
  const [registerModal, setRegisterModal] = useState({ isOpen: false, date: '', shift: null });
  const [registrationError, setRegistrationError] = useState('');

  // Modal 2: Sửa / Xóa ca đang PENDING (tuần tới trở đi)
  const [editModal, setEditModal] = useState({
    isOpen: false, schedule: null, workDate: '', shiftName: ''
  });

  // Modal 3: Xin nghỉ / Đổi ca 1-1 với đồng nghiệp cùng vị trí
  const [requestError, setRequestError] = useState('');
  const [requestModal, setRequestModal] = useState({
    isOpen: false,
    schedule: null,
    requestType: 'SWAP',
    reason: '',
    targetUserId: '',
    targetRegistrationId: ''
  });

  // Modal 4: Xem chi tiết & Hủy yêu cầu đổi ca mình đã gửi
  const [cancelSwapModal, setCancelSwapModal] = useState({
    isOpen: false,
    schedule: null
  });

  const showToast = useCallback((type, message) => {
    setToast({ show: true, type, message });
  }, []);

  // =========================================================================
  // FETCH DỮ LIỆU TỪ BACKEND
  // =========================================================================
  const fetchSchedules = useCallback(async () => {
    const request = ++scheduleRequest.current;
    try {
      const res = await staffApi.getMyScheduleWeek(weekDays[0].dateStr);
      if (request !== scheduleRequest.current) return;
      setSchedules(Array.isArray(res?.schedules) ? res.schedules : []);
      setTeamShifts(Array.isArray(res?.teamShifts) ? res.teamShifts : []);
      setLockedSlots(Array.isArray(res?.lockedSlots) ? res.lockedSlots : []);
      setScheduleError('');
    } catch (err) {
      if (request !== scheduleRequest.current) return;
      setSchedules([]);
      setTeamShifts([]);
      setLockedSlots([]);
      setScheduleError(extractErrorMsg(err, 'Không tải được lịch làm việc tuần này.'));
    } finally {
      if (request === scheduleRequest.current) setLoading(false);
    }
  }, [weekDays]);

  const fetchShifts = useCallback(async () => {
    try {
      const res = await staffApi.getAvailableShifts();
      const sorted = unwrapList(res).sort((a, b) => {
        const timeCmp = String(a.startTime || '').localeCompare(String(b.startTime || ''));
        return timeCmp !== 0 ? timeCmp : Number(a.id || 0) - Number(b.id || 0);
      });
      setShiftsList(sorted);
      setShiftsError('');
    } catch (err) {
      setShiftsError(extractErrorMsg(err, 'Không tải được khung ca.'));
    }
  }, []);

  const fetchColleagues = useCallback(async () => {
    try {
      const res = await staffApi.getColleagues(currentUserId || null);
      setColleagues(unwrapList(res));
    } catch (err) {
      console.error('Lỗi lấy danh sách đồng nghiệp:', err);
    }
  }, [currentUserId]);

  const fetchIncomingSwaps = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const res = await staffApi.getIncomingSwapRequests(currentUserId);
      setIncomingSwaps(unwrapList(res));
    } catch (err) {
      console.error('Lỗi lấy danh sách lời mời đổi ca:', err);
    }
  }, [currentUserId]);

  useLiveRefresh(() => {
    setTodayStr(formatDateStr(new Date()));
    return Promise.all([fetchSchedules(), fetchIncomingSwaps()]);
  }, { intervalMs: 30000 });

  useEffect(() => {
    fetchSchedules();
  }, [fetchSchedules]);

  useEffect(() => {
    fetchShifts();
    fetchColleagues();
    fetchIncomingSwaps();
  }, [fetchShifts, fetchColleagues, fetchIncomingSwaps]);

  const refreshAll = async () => {
    setLoading(true);
    await Promise.all([fetchSchedules(), fetchShifts(), fetchIncomingSwaps()]);
  };

  // =========================================================================
  // XỬ LÝ TƯƠNG TÁC & GỬI FORM
  // =========================================================================
  const handleSelectTargetColleague = async (targetUserIdVal, targetRegistrationId = '') => {
    const request = ++targetShiftRequest.current;
    setRequestError('');
    setRequestModal((prev) => ({
      ...prev,
      targetUserId: targetUserIdVal,
      targetRegistrationId,
    }));
    setTargetUserShifts([]);
    setLoadingTargetShifts(Boolean(targetUserIdVal));

    if (!targetUserIdVal) return;

    try {
      const res = await staffApi.getSwappableSchedules(Number(targetUserIdVal), currentUserId || null);
      if (request === targetShiftRequest.current) setTargetUserShifts(unwrapList(res));
    } catch (err) {
      if (request === targetShiftRequest.current) {
        setRequestError(extractErrorMsg(err, 'Không tải được ca của đồng nghiệp!'));
      }
    } finally {
      if (request === targetShiftRequest.current) setLoadingTargetShifts(false);
    }
  };

  const selectWeek = (weekStart) => {
    if (formatDateStr(weekStart) === weekDays[0].dateStr) return;
    scheduleRequest.current++;
    setLoading(true);
    setCurrentWeekStart(weekStart);
  };

  const moveWeek = (offset) => {
    const next = new Date(currentWeekStart);
    next.setDate(next.getDate() + offset * 7);
    selectWeek(next);
  };

  // 1. Đăng ký ca mới
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (!currentUserId) return setRegistrationError('Không xác định được tài khoản nhân viên.');
    if (registerModal.date < nextWeekStartStr) return setRegistrationError('Chỉ có thể đăng ký ca từ tuần sau.');
    if (!registerModal.date || !selectedRegistration || selectedRegistration.unavailable) return;
    setRegistrationError('');

    setSubmitting(true);
    try {
      const shiftRequests = [{ workDate: registerModal.date, shiftName: registerModal.shift.name }];
      const res = await staffApi.registerWeeklySchedule(currentUserId, shiftRequests);
      showToast('success', unwrapMessage(res, 'Đăng ký ca làm thành công, chờ duyệt!'));
      setRegisterModal({ isOpen: false, date: '', shift: null });
      await fetchSchedules();
    } catch (err) {
      setRegistrationError(extractErrorMsg(err, 'Đăng ký ca thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  // 2. Sửa ca PENDING tuần tới
  const handleUpdateShiftSubmit = async (e) => {
    e.preventDefault();
    if (!editModal.schedule) return;

    setSubmitting(true);
    try {
      const scheduleId = editModal.schedule.scheduleId || editModal.schedule.id;
      const res = await staffApi.updateRegisteredShift(scheduleId, currentUserId, {
        workDate: editModal.workDate,
        shiftName: editModal.shiftName
      });
      showToast('success', unwrapMessage(res, 'Cập nhật ca làm thành công!'));
      setEditModal({ isOpen: false, schedule: null, workDate: '', shiftName: '' });
      await fetchSchedules();
    } catch (err) {
      showToast('error', extractErrorMsg(err, 'Cập nhật ca thất bại!'));
    } finally {
      setSubmitting(false);
    }
  };

  // 3. Xóa ca PENDING tuần tới
  const handleDeleteShift = async () => {
    if (!editModal.schedule) return;

    setSubmitting(true);
    try {
      const scheduleId = editModal.schedule.scheduleId || editModal.schedule.id;
      const res = await staffApi.deleteRegisteredShift(scheduleId, currentUserId);
      showToast('success', unwrapMessage(res, 'Đã hủy đăng ký ca làm!'));
      setEditModal({ isOpen: false, schedule: null, workDate: '', shiftName: '' });
      await fetchSchedules();
    } catch (err) {
      showToast('error', extractErrorMsg(err, 'Xóa ca thất bại!'));
    } finally {
      setSubmitting(false);
    }
  };

  // 4. Xin nghỉ / Đổi ca 1-1
  const selectedTargetUser = colleagues.find(
    (u) => Number(u.userId || u.id) === Number(requestModal.targetUserId)
  );
  const directSwapTarget = requestModal.directSwapTarget;
  const targetShiftAvailable = targetUserShifts.some((shift) =>
    Number(shift.scheduleId ?? shift.id) === Number(requestModal.targetRegistrationId));

  const handleRequestSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setRequestError('');
    if (!requestModal.schedule) return setRequestError('Vui lòng chọn ca làm của bạn.');
    if (requestModal.schedule.schedulePhase === 'PAST' || requestModal.schedule.schedulePhase === 'IN_PROGRESS') {
      return setRequestError('Ca đã bắt đầu hoặc đã kết thúc.');
    }

    if (requestModal.requestType === 'SWAP') {
      if (!requestModal.targetUserId) {
        return setRequestError('Vui lòng chọn đồng nghiệp muốn đổi ca.');
      }
      if (!requestModal.targetRegistrationId) {
        return setRequestError('Vui lòng chọn ca làm cụ thể của đồng nghiệp muốn đổi.');
      }
      if (loadingTargetShifts || !targetShiftAvailable) {
        return setRequestError('Ca của đồng nghiệp hiện không thể đổi.');
      }
    }
    if (requestModal.requestType === 'LEAVE' && !requestModal.reason.trim()) {
      return setRequestError('Vui lòng nhập lý do xin nghỉ.');
    }

    setSubmitting(true);
    try {
      const scheduleId = requestModal.schedule.scheduleId || requestModal.schedule.id;

      if (requestModal.requestType === 'LEAVE') {
        const res = await staffApi.requestLeave({
          staffId: currentUserId,
          registrationId: scheduleId,
          reason: requestModal.reason.trim()
        });
        showToast('success', unwrapMessage(res, 'Gửi đơn xin nghỉ thành công!'));
      } else {
        const res = await staffApi.requestSwap({
          myId: currentUserId,
          myRegistrationId: scheduleId,
          targetUserId: Number(requestModal.targetUserId),
          targetRegistrationId: Number(requestModal.targetRegistrationId),
          reason: requestModal.reason.trim()
        });
        showToast('success', unwrapMessage(res, 'Đã gửi lời mời đổi ca tới đồng nghiệp!'));
      }

      setRequestModal({
        isOpen: false, schedule: null, requestType: 'SWAP', reason: '', targetUserId: '', targetRegistrationId: ''
      });
      setTargetUserShifts([]);
      await refreshAll();
    } catch (err) {
      setRequestError(extractErrorMsg(err, 'Không thể gửi yêu cầu.'));
    } finally {
      setSubmitting(false);
    }
  };

  // 5. Phản hồi lời mời đổi ca đến
  const handleRespondSwap = async (requesterScheduleId, accept) => {
    setRespondingSwapId(requesterScheduleId);
    try {
      const note = (replyNotes[requesterScheduleId] || '').trim();
      const res = await staffApi.respondToSwap(requesterScheduleId, currentUserId, accept, note);
      showToast(
        'success',
        unwrapMessage(
          res,
          accept ? 'Đã đồng ý đổi ca thành công! Lịch làm việc đã được cập nhật.' : 'Đã từ chối yêu cầu đổi ca.'
        )
      );
      setReplyNotes((prev) => {
        const next = { ...prev };
        delete next[requesterScheduleId];
        return next;
      });
      await refreshAll();
    } catch (err) {
      showToast('error', extractErrorMsg(err, 'Không thể xử lý yêu cầu đổi ca!'));
      await refreshAll();
    } finally {
      setRespondingSwapId(null);
    }
  };

  // 6. Hủy yêu cầu đổi ca đã gửi
  const handleCancelSwapRequest = async () => {
    if (!cancelSwapModal.schedule) return;

    setSubmitting(true);
    try {
      const scheduleId = cancelSwapModal.schedule.scheduleId || cancelSwapModal.schedule.id;
      const res = await staffApi.cancelSwapRequest(scheduleId, currentUserId);
      showToast('success', unwrapMessage(res, 'Đã hủy yêu cầu đổi ca!'));
      setCancelSwapModal({ isOpen: false, schedule: null });
      await refreshAll();
    } catch (err) {
      showToast('error', extractErrorMsg(err, 'Không thể hủy yêu cầu đổi ca!'));
      setCancelSwapModal({ isOpen: false, schedule: null });
      await refreshAll();
    } finally {
      setSubmitting(false);
    }
  };

  const timetableShifts = [...schedules.filter((item) => !['CANCELLED', 'REJECTED'].includes(item.status)), ...teamShifts];
  const completedSchedules = schedules.filter((item) => item.schedulePhase === 'PAST')
    .sort((a, b) => b.workDate.localeCompare(a.workDate)
      || String(b.scheduledStartTime || '').localeCompare(String(a.scheduledStartTime || '')));
  const lockedSlotKeys = new Set(lockedSlots.map((slot) => slotKey(slot.workDate, slot.shiftName)));
  const registeredSlotKeys = new Set(schedules.map((item) => slotKey(item.workDate, item.shiftName)));
  const shiftTemplateNames = new Set(shiftsList.map((shift) => normalizeShiftKey(shift.name)));
  const canRegister = !Array.isArray(userInfo.permissions) || userInfo.permissions.includes('STAFF_SCHEDULE_REGISTER')
    || normalizeRole(userInfo.role || userInfo.roleName) === 'ADMIN';
  const canRegisterSlot = (date, shift) => {
    const key = slotKey(date, shift.name);
    return canRegister && date >= nextWeekStartStr && shiftTemplateNames.has(normalizeShiftKey(shift.name))
      && !lockedSlotKeys.has(key) && !registeredSlotKeys.has(key);
  };
  const registrationWeek = currentWeekStart >= startOfNextWeek;
  const isCurrentWeek = currentWeekStart.getTime() === thisWeekStart.getTime();
  const registrationOptions = shiftsList.map((shift) => {
    const key = slotKey(registerModal.date, shift.name);
    const unavailable = registeredSlotKeys.has(key) ? 'Đã đăng ký'
      : lockedSlotKeys.has(key) ? 'Đã chốt ca' : '';
    return { shift, unavailable };
  });
  const selectedRegistration = registrationOptions.find(({ shift }) => shift.name === registerModal.shift?.name);

  const handleOpenRegistration = (date, shift) => {
    if (!canRegisterSlot(date, shift)) return;
    setRegistrationError('');
    setRegisterModal({ isOpen: true, date, shift });
  };

  const closeRegistration = () => {
    if (submitting) return;
    setRegisterModal({ isOpen: false, date: '', shift: null });
    setRegistrationError('');
  };

  const handleShiftCardClick = (item) => {
    if (item.canEditOrDelete) {
      setEditModal({ isOpen: true, schedule: item, workDate: item.workDate, shiftName: item.shiftName });
    } else if (item.status === 'REQUEST_SWAP') {
      setCancelSwapModal({ isOpen: true, schedule: item });
    } else if (item.canRequestLeaveOrSwap && item.schedulePhase === 'UPCOMING') {
      targetShiftRequest.current += 1;
      setTargetUserShifts([]);
      setLoadingTargetShifts(false);
      setRequestError('');
      setRequestModal({
        isOpen: true, schedule: item, requestType: 'SWAP', reason: '', targetUserId: '', targetRegistrationId: '',
      });
    }
  };

  const openDirectSwap = async (target) => {
    const request = ++ownSwapRequest.current;
    setRequestError('');
    setOwnSwapOptions({ shifts: [], loading: true, error: '' });
    setRequestModal({
      isOpen: true, schedule: null, requestType: 'SWAP', reason: '',
      directSwapTarget: target, targetUserId: '', targetRegistrationId: '',
    });
    void handleSelectTargetColleague(target.userId, target.scheduleId);
    try {
      const response = await staffApi.getMySwappableSchedules();
      if (request === ownSwapRequest.current) {
        setOwnSwapOptions({ shifts: unwrapList(response), loading: false, error: '' });
      }
    } catch (err) {
      if (request === ownSwapRequest.current) {
        setOwnSwapOptions({ shifts: [], loading: false, error: extractErrorMsg(err, 'Không tải được ca có thể đổi của bạn.') });
      }
    }
  };

  const cancelSwapReasonParsed = useMemo(
    () => parseSwapReason(cancelSwapModal.schedule?.reason),
    [cancelSwapModal.schedule]
  );

  return (
    <div className="min-h-screen bg-slate-50 px-3 pb-20 pt-3 font-sans sm:px-5 md:px-6">
      {/* HEADER */}
      <div className="mx-auto mb-3 flex max-w-6xl items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link to="/staff/dashboard" aria-label="Về trang chủ nhân viên" title="Trang chủ"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100">
            <ChevronLeft size={20} aria-hidden="true" />
          </Link>
          <div>
          <h1 className="text-xl font-bold text-slate-800">Lịch làm việc</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Mở đăng ký từ {formatDisplayDate(nextWeekStartStr)}
          </p>
          </div>
        </div>

        <button
          type="button"
          onClick={refreshAll}
          disabled={loading}
          className="flex items-center justify-center w-10 h-10 bg-white rounded-xl shadow-sm border border-slate-200 hover:bg-slate-100 transition cursor-pointer text-slate-700 active:scale-95 disabled:opacity-50"
          title="Làm mới lịch"
        >
          <RefreshCw size={18} className={loading ? 'animate-spin text-emerald-600' : ''} />
        </button>
      </div>

      {/* TOAST THÔNG BÁO */}
      {toast.show && <ActionNotice {...toast} noticeKey={toast} floating />}

      <section aria-label="Điều hướng lịch tuần" className="mx-auto mb-3 max-w-6xl space-y-2 rounded-2xl border border-[#e4d3b8] bg-[#fffcf7] p-2.5">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[auto_1fr_auto] sm:items-center">
          <div aria-live="polite" className="col-span-2 min-w-0 text-center sm:col-span-1 sm:col-start-2 sm:row-start-1">
            <p className="text-sm font-bold tabular-nums text-[#39281c]">
              {formatDisplayDate(weekDays[0].dateStr)} – {formatDisplayDate(weekDays[6].dateStr)}
            </p>
            <p className="text-xs text-[#72533a]">
              {isCurrentWeek ? 'Tuần này' : registrationWeek ? 'Tuần mở đăng ký' : 'Tuần đã qua'}
            </p>
          </div>
          <button type="button" onClick={() => moveWeek(-1)}
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-[#e4d3b8] px-2.5 text-xs font-bold text-[#5f422a] hover:bg-[#f4e8d6] sm:col-start-1 sm:row-start-1 sm:text-sm">
            <ChevronLeft size={17} aria-hidden="true" /> Tuần trước
          </button>
          <button type="button" onClick={() => moveWeek(1)}
            className="inline-flex min-h-10 items-center justify-center gap-1 rounded-lg border border-[#e4d3b8] px-2.5 text-xs font-bold text-[#5f422a] hover:bg-[#f4e8d6] sm:text-sm">
            Tuần sau <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ede0ce] pt-2">
          <div className="inline-flex flex-wrap gap-0.5 rounded-xl bg-[#f2e7d6] p-0.5" role="group" aria-label="Chế độ xem lịch">
            {[['TEAM', 'Lịch ca chung'], ['RESULTS', 'Kết quả của tôi']].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}
                className={`min-h-9 rounded-lg px-2.5 text-xs font-semibold sm:text-sm ${view === value
                  ? 'bg-[#4d3322] text-[#fff8e8]' : 'text-[#5f422a] hover:bg-[#eadac2]'}`}>
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {!isCurrentWeek && (
              <button type="button" onClick={() => selectWeek(thisWeekStart)} className="min-h-9 rounded-lg px-2 text-xs font-semibold text-[#805026] hover:bg-[#f4e8d6]">
                Về tuần này
              </button>
            )}
            {canRegister && !registrationWeek && (
              <button type="button" onClick={() => { setView('TEAM'); selectWeek(startOfNextWeek); }}
                className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-[#805026] hover:bg-[#f4e8d6]">
                <Plus size={15} aria-hidden="true" /> Đăng ký tuần sau
              </button>
            )}
          </div>
        </div>
      </section>

      {/* KHUNG LỜI MỜI ĐỔI CA TỪ ĐỒNG NGHIỆP */}
      {incomingSwaps.length > 0 && (
        <div className="max-w-6xl mx-auto mb-6 bg-blue-50/90 border border-blue-200 rounded-2xl p-4 md:p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
                <ArrowLeftRight size={16} />
              </div>
              <div>
                <h2 className="text-sm md:text-base font-bold text-blue-950">
                  Lời mời đổi ca từ đồng nghiệp ({incomingSwaps.length})
                </h2>
                <p className="text-[11px] text-blue-700">
                  Nếu không xác nhận trước giờ bắt đầu ca, yêu cầu sẽ tự động hủy và giữ nguyên ca cũ.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {incomingSwaps.map((req) => {
              const isBusy = respondingSwapId === req.requesterScheduleId;
              return (
                <div
                  key={req.requesterScheduleId}
                  className="bg-white rounded-xl border border-blue-200 p-4 shadow-xs flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <p className="text-sm font-bold text-slate-800">
                        {req.requesterName}
                        {req.requesterRole && (
                          <span className="ml-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            {req.requesterRole}
                          </span>
                        )}
                      </p>
                      <span className="text-[11px] font-semibold text-blue-600 bg-blue-50 px-2 py-0.5 rounded-md">
                        Chờ bạn xác nhận
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 p-3 rounded-xl border border-slate-100">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-rose-500 mb-0.5">Ca của bạn (đổi đi)</p>
                        <p className="font-bold text-slate-800">
                          {req.targetShiftName || 'Ca làm'} • {formatDisplayDate(req.targetWorkDate)}
                        </p>
                        {(req.targetStartTime || req.targetEndTime) && (
                          <p className="text-[11px] text-slate-500">
                            {formatDisplayTime(req.targetStartTime)} - {formatDisplayTime(req.targetEndTime)}
                          </p>
                        )}
                      </div>

                      <div className="sm:border-l sm:border-slate-200 sm:pl-2.5">
                        <p className="text-[10px] font-bold uppercase text-emerald-600 mb-0.5">Ca bạn nhận lại</p>
                        <p className="font-bold text-slate-800">
                          {req.requesterShiftName} • {formatDisplayDate(req.requesterWorkDate)}
                        </p>
                        {(req.requesterStartTime || req.requesterEndTime) && (
                          <p className="text-[11px] text-slate-500">
                            {formatDisplayTime(req.requesterStartTime)} - {formatDisplayTime(req.requesterEndTime)}
                          </p>
                        )}
                      </div>
                    </div>

                    {req.reason && (
                      <p className="text-xs text-slate-600 mt-2 bg-amber-50/70 border border-amber-100 px-2.5 py-1.5 rounded-lg">
                        <span className="font-semibold text-slate-700">Lý do:</span> {req.reason}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2 pt-1">
                    <input
                      type="text"
                      maxLength={120}
                      placeholder="Lời nhắn phản hồi (không bắt buộc)..."
                      value={replyNotes[req.requesterScheduleId] || ''}
                      onChange={(e) =>
                        setReplyNotes((prev) => ({ ...prev, [req.requesterScheduleId]: e.target.value }))
                      }
                      disabled={isBusy}
                      className="w-full border border-slate-200 rounded-lg px-3 py-1.5 text-xs focus:outline-blue-500"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespondSwap(req.requesterScheduleId, false)}
                        className="flex-1 py-2 px-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Ban size={14} />}
                        Từ chối
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRespondSwap(req.requesterScheduleId, true)}
                        className="flex-1 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                        Đồng ý đổi ca
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="max-w-6xl mx-auto">
        {loading ? (
          <LoadingState tone="staff" variant="cards" message="Đang tải lịch làm việc…" />
        ) : scheduleError ? (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{scheduleError}</p>
        ) : view === 'RESULTS' ? (
          <ScheduleResults schedules={completedSchedules} />
        ) : (
          <>
            {shiftsError && <p role="alert" className="mb-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{shiftsError}</p>}
            <StaffWeekTimetable weekDays={weekDays} schedules={timetableShifts} shifts={shiftsList} today={todayStr}
              canRegisterSlot={canRegisterSlot} onRegister={handleOpenRegistration}
              onScheduleClick={handleShiftCardClick} onSwapClick={openDirectSwap} />
          </>
        )}
      </div>

      {/* MODAL 1: ĐĂNG KÝ CA */}
      {registerModal.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <form onSubmit={handleRegisterSubmit} role="dialog" aria-modal="true" aria-labelledby="register-staff-shift-title"
            onKeyDown={(event) => { if (event.key === 'Escape') closeRegistration(); }}
            className="max-h-[90dvh] w-full max-w-sm space-y-4 overflow-y-auto rounded-2xl border border-[#e4d3b8] bg-[#fffcf7] p-5 shadow-xl">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 id="register-staff-shift-title" className="text-lg font-bold text-[#39281c]">Đăng ký ca</h2>
                <p className="text-sm text-[#72533a]">{formatDisplayDate(registerModal.date)}</p>
              </div>
              <button type="button" onClick={closeRegistration} disabled={submitting} aria-label="Đóng"
                className="grid size-9 shrink-0 place-items-center rounded-lg text-[#5f422a] hover:bg-[#f4e8d6] disabled:opacity-50">
                <X size={18} aria-hidden="true" />
              </button>
            </header>
            <label className="block space-y-1.5 text-sm font-semibold text-[#39281c]">
              <span>Khung ca</span>
              <select value={registerModal.shift?.name ?? ''} required autoFocus disabled={submitting}
                onChange={(event) => {
                  setRegistrationError('');
                  const shift = shiftsList.find((item) => item.name === event.target.value) ?? null;
                  setRegisterModal((previous) => ({ ...previous, shift }));
                }}
                className="min-h-10 w-full rounded-lg border border-[#d9c5a9] bg-white px-2.5 text-sm font-normal text-[#39281c]">
                <option value="" disabled>Chọn ca làm</option>
                {registrationOptions.map(({ shift, unavailable }) => (
                  <option key={shift.id ?? shift.name} value={shift.name} disabled={Boolean(unavailable)}>
                    {shift.name} · {formatShiftRange(shift.startTime, shift.endTime)}{unavailable ? ` · ${unavailable}` : ''}
                  </option>
                ))}
              </select>
            </label>
            {registrationOptions.every(({ unavailable }) => unavailable) && <p className="text-sm text-[#72533a]">Ngày này hết khung ca có thể đăng ký.</p>}
            {registrationError && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{registrationError}</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" onClick={closeRegistration} disabled={submitting}
                className="min-h-10 rounded-lg border border-[#e4d3b8] px-3 text-sm font-semibold text-[#5f422a] hover:bg-[#f4e8d6] disabled:opacity-50">
                Hủy
              </button>
              <button type="submit" disabled={submitting || !selectedRegistration || Boolean(selectedRegistration.unavailable)}
                className="min-h-10 rounded-lg bg-[#4d3322] px-3 text-sm font-semibold text-[#fff8e8] hover:bg-[#67452d] disabled:opacity-50">
                {submitting ? 'Đang đăng ký…' : 'Đăng ký'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL 2: SỬA / XÓA CA ĐÃ ĐĂNG KÝ (CHỈ TUẦN TỚI TRỞ ĐI) */}
      {editModal.isOpen && editModal.schedule && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-6 w-full max-w-md shadow-xl relative">
            <button
              type="button"
              onClick={() => setEditModal({ isOpen: false, schedule: null, workDate: '', shiftName: '' })}
              className="absolute top-4 right-4 text-slate-400 cursor-pointer hover:text-slate-600 transition"
            >
              <X size={20} />
            </button>
            <h2 className="text-lg font-bold text-slate-800 mb-1">Chỉnh Sửa Ca Đăng Ký</h2>
            <p className="text-xs text-slate-500 mb-5">
              Ca đang chờ duyệt của tuần tới — bạn có thể đổi ngày, đổi khung ca hoặc hủy đăng ký.
            </p>

            <form onSubmit={handleUpdateShiftSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">
                  Ngày làm việc (từ tuần tới)
                </label>
                <input
                  type="date"
                  min={nextWeekStartStr}
                  value={editModal.workDate}
                  onChange={(e) => setEditModal({ ...editModal, workDate: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:outline-emerald-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">Khung ca làm</label>
                <select
                  value={editModal.shiftName}
                  onChange={(e) => setEditModal({ ...editModal, shiftName: e.target.value })}
                  className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:outline-emerald-500 bg-white cursor-pointer"
                  required
                >
                  {shiftsList.map((s) => (
                    <option key={s.id || s.name} value={s.name}>
                      {s.name} ({formatShiftRange(s.startTime, s.endTime)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleDeleteShift}
                  disabled={submitting}
                  className="px-4 py-3 bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold rounded-xl flex items-center justify-center gap-1.5 text-sm transition cursor-pointer"
                >
                  <Trash2 size={16} /> Xóa ca
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl flex justify-center items-center gap-2 text-sm transition cursor-pointer"
                >
                  {submitting ? <Loader2 size={18} className="animate-spin" /> : 'Lưu Thay Đổi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: XIN NGHỈ / ĐỔI CA 1-1 (CA ĐÃ DUYỆT Ở TƯƠNG LAI) */}
      {requestModal.isOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div role="dialog" aria-modal="true" aria-labelledby="staff-request-title" className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6">
            <button
              type="button"
              aria-label="Đóng yêu cầu ca làm"
              disabled={submitting}
              onClick={() => {
                targetShiftRequest.current += 1;
                ownSwapRequest.current += 1;
                setRequestError('');
                setRequestModal({
                  isOpen: false, schedule: null, requestType: 'SWAP', reason: '', targetUserId: '', targetRegistrationId: ''
                });
              }}
              className="absolute top-4 right-4 text-slate-400 cursor-pointer hover:text-slate-600 transition"
            >
              <X size={20} />
            </button>
            <h2 id="staff-request-title" className="mb-1 text-lg font-bold text-slate-800">
              {directSwapTarget ? 'Đổi ca với đồng nghiệp' : 'Yêu cầu ca làm'}
            </h2>
            {directSwapTarget ? (
              <div className="mb-4 rounded-xl border border-[#e4d3b8] bg-[#fffaf0] px-3 py-2.5 text-sm text-[#5f422a]">
                <p className="font-semibold">{directSwapTarget.fullName} · {directSwapTarget.roleLabel}</p>
                <p className="mt-1 text-xs">
                  {formatDisplayDate(directSwapTarget.workDate)} · {directSwapTarget.shiftName} · {formatShiftRange(directSwapTarget.scheduledStartTime, directSwapTarget.scheduledEndTime)}
                </p>
              </div>
            ) : (
              <p className="mb-4 text-xs text-slate-500">
                {requestModal.schedule.shiftName} ({formatShiftRange(requestModal.schedule.scheduledStartTime, requestModal.schedule.scheduledEndTime)}) · Ngày{' '}
                {formatDisplayDate(requestModal.schedule.workDate)}
              </p>
            )}

            {!directSwapTarget && <div className="flex bg-slate-100 p-1 rounded-xl mb-5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setRequestError(''); setRequestModal({ ...requestModal, requestType: 'SWAP' }); }}
                className={`flex-1 py-2 text-sm font-bold rounded-lg flex items-center justify-center gap-2 transition cursor-pointer ${
                  requestModal.requestType === 'SWAP'
                    ? 'bg-white shadow-sm text-blue-600'
                    : 'text-slate-500 hover:bg-slate-200'
                }`}
              >
                <RefreshCw size={16} /> Đổi ca
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => { setRequestError(''); setRequestModal({ ...requestModal, requestType: 'LEAVE' }); }}
                className={`flex-1 py-2 text-sm font-bold rounded-lg flex items-center justify-center gap-2 transition cursor-pointer ${
                  requestModal.requestType === 'LEAVE'
                    ? 'bg-white shadow-sm text-rose-600'
                    : 'text-slate-500 hover:bg-slate-200'
                }`}
              >
                <UserX size={16} /> Xin nghỉ
              </button>
            </div>}

            <form onSubmit={handleRequestSubmit} className="space-y-4">
              {requestModal.requestType === 'SWAP' ? (
                <>
                  {directSwapTarget ? (
                    <label className="block space-y-1.5 text-sm font-semibold text-slate-700">
                      <span>Chọn ca của tôi</span>
                      <select required disabled={submitting || ownSwapOptions.loading || !ownSwapOptions.shifts.length}
                        value={requestModal.schedule?.scheduleId ?? ''}
                        onChange={(event) => {
                          const schedule = ownSwapOptions.shifts.find((shift) => String(shift.scheduleId) === event.target.value) ?? null;
                          setRequestModal((current) => ({ ...current, schedule }));
                          setRequestError('');
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm font-normal">
                        <option value="">{ownSwapOptions.loading ? 'Đang tải ca của bạn…' : 'Chọn ca đã duyệt'}</option>
                        {ownSwapOptions.shifts.map((shift) => (
                          <option key={shift.scheduleId} value={shift.scheduleId}>
                            {formatDisplayDate(shift.workDate)} · {shift.shiftName} · {formatShiftRange(shift.scheduledStartTime, shift.scheduledEndTime)}
                          </option>
                        ))}
                      </select>
                      {ownSwapOptions.error && <span role="alert" className="block text-xs text-rose-700">{ownSwapOptions.error}</span>}
                      {!ownSwapOptions.loading && !ownSwapOptions.error && !ownSwapOptions.shifts.length && (
                        <span role="status" className="block text-xs font-normal text-slate-600">Bạn chưa có ca đã duyệt sắp tới để đổi.</span>
                      )}
                    </label>
                  ) : <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">
                      Chọn đồng nghiệp cùng vị trí đổi ca
                    </label>
                    <select disabled={submitting}
                      value={requestModal.targetUserId}
                      onChange={(e) => handleSelectTargetColleague(e.target.value)}
                      className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:outline-emerald-500 bg-white cursor-pointer"
                      required
                    >
                      <option value="">-- Chọn đồng nghiệp --</option>
                      {colleagues.map((user) => (
                        <option key={user.userId || user.id} value={user.userId || user.id}>
                          {user.fullName || user.name} ({formatRoleLabel(user.roleName)})
                        </option>
                      ))}
                    </select>
                  </div>}

                  {!directSwapTarget && selectedTargetUser && (
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">
                        Chọn ca làm của {selectedTargetUser.fullName} muốn đổi
                      </label>
                      {loadingTargetShifts ? (
                        <div className="flex items-center gap-2 text-xs text-slate-500 p-3 bg-slate-50 rounded-xl">
                          <Loader2 size={14} className="animate-spin" /> Đang tải danh sách ca của đồng nghiệp...
                        </div>
                      ) : targetUserShifts.length > 0 ? (
                        <select disabled={submitting}
                          value={requestModal.targetRegistrationId}
                          onChange={(e) =>
                            setRequestModal({ ...requestModal, targetRegistrationId: e.target.value })
                          }
                          className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:outline-emerald-500 bg-white cursor-pointer"
                          required
                        >
                          <option value="">-- Chọn ca muốn đổi --</option>
                          {targetUserShifts.map((s) => {
                            const sId = s.scheduleId || s.id;
                            return (
                              <option key={sId} value={sId}>
                                {formatDisplayDate(s.workDate)} - {s.shiftName} (
                                {formatShiftRange(s.scheduledStartTime, s.scheduledEndTime)})
                              </option>
                            );
                          })}
                        </select>
                      ) : (
                        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 p-3 rounded-xl">
                          Đồng nghiệp này hiện chưa có ca làm đã duyệt sắp tới để hoán đổi.
                        </p>
                      )}
                    </div>
                  )}
                  {directSwapTarget && (loadingTargetShifts || !targetShiftAvailable) && !requestError && (
                    <p role="status" className="rounded-xl bg-[#fffaf0] p-2.5 text-xs text-[#72533a]">
                      {loadingTargetShifts ? 'Đang kiểm tra ca có thể đổi…' : 'Ca này hiện không thể đổi. Vui lòng chọn ca khác trong lịch chung.'}
                    </p>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase mb-1.5">
                      Ghi chú / Lý do (không bắt buộc)
                    </label>
                    <input
                      type="text"
                      maxLength={150}
                      placeholder="VD: Bận lịch thi, xin đổi sang ca tối..."
                      value={requestModal.reason}
                      onChange={(e) => setRequestModal({ ...requestModal, reason: e.target.value })}
                      className="w-full border border-slate-200 rounded-xl p-3 text-sm focus:outline-emerald-500"
                    />
                  </div>

                  <p className="text-[11px] text-slate-500 bg-blue-50/70 border border-blue-100 rounded-xl p-2.5 leading-relaxed">
                    Lời mời đổi ca sẽ gửi trực tiếp tới đồng nghiệp. Nếu đồng nghiệp chưa xác nhận trước giờ bắt đầu ca, hệ thống sẽ tự hủy yêu cầu và bạn giữ nguyên ca làm cũ.
                  </p>
                </>
              ) : (
                <div>
                  <label htmlFor="staff-leave-reason" className="mb-1.5 block text-sm font-semibold text-slate-700">Lý do xin nghỉ</label>
                  <textarea
                    id="staff-leave-reason"
                    rows={3}
                    maxLength={250}
                    placeholder="Nhập lý do chi tiết..."
                    value={requestModal.reason}
                    onChange={(e) => setRequestModal({ ...requestModal, reason: e.target.value })}
                    className="w-full resize-none rounded-xl border border-slate-200 p-3 text-base focus:outline-emerald-500"
                    aria-required="true"
                  />
                </div>
              )}

              {requestError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{requestError}</p>}

              <button
                disabled={submitting || (requestModal.requestType === 'SWAP' && (loadingTargetShifts || !targetShiftAvailable
                  || (Boolean(directSwapTarget) && !requestModal.schedule)))}
                type="submit"
                className={`w-full transition text-white font-bold py-3 rounded-xl flex justify-center items-center gap-2 cursor-pointer mt-2 disabled:cursor-not-allowed disabled:opacity-50 ${
                  requestModal.requestType === 'SWAP'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-slate-800 hover:bg-slate-900'
                }`}
              >
                {submitting ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : requestModal.requestType === 'SWAP' ? (
                  'Gửi Lời Mời Đổi Ca'
                ) : (
                  'Gửi Đơn Xin Nghỉ Cho Quản Lý'
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: XEM & HỦY YÊU CẦU ĐỔI CA ĐANG CHỜ ĐỒNG NGHIỆP */}
      {cancelSwapModal.isOpen && cancelSwapModal.schedule && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-3xl p-6 w-full max-w-md shadow-xl relative">
            <button
              type="button"
              onClick={() => setCancelSwapModal({ isOpen: false, schedule: null })}
              className="absolute top-4 right-4 text-slate-400 cursor-pointer hover:text-slate-600 transition"
            >
              <X size={20} />
            </button>

            <div className="flex items-center gap-2.5 mb-2">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center">
                <ArrowLeftRight size={18} />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">Đang Chờ Xác Nhận Đổi Ca</h2>
                <p className="text-xs text-slate-500">
                  {cancelSwapModal.schedule.shiftName} • Ngày {formatDisplayDate(cancelSwapModal.schedule.workDate)}
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs text-slate-700 space-y-1.5 my-4">
              {cancelSwapModal.schedule.targetUserName && (
                <p>
                  <span className="text-slate-500">Gửi tới đồng nghiệp:</span>{' '}
                  <b className="text-slate-900">{cancelSwapModal.schedule.targetUserName}</b>
                </p>
              )}
              {cancelSwapReasonParsed.targetShiftSummary && (
                <p>
                  <span className="text-slate-500">Ca muốn đổi lấy:</span>{' '}
                  <b className="text-blue-700">{cancelSwapReasonParsed.targetShiftSummary}</b>
                </p>
              )}
              {cancelSwapReasonParsed.note && (
                <p>
                  <span className="text-slate-500">Lý do:</span> {cancelSwapReasonParsed.note}
                </p>
              )}
              <p className="text-[11px] text-amber-700 pt-1">
                * Nếu đồng nghiệp không đồng ý trước giờ bắt đầu ca, yêu cầu sẽ tự động hủy và bạn phải đi làm giữ nguyên ca này.
              </p>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setCancelSwapModal({ isOpen: false, schedule: null })}
                className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 transition text-slate-700 rounded-xl font-bold text-sm cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleCancelSwapRequest}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 transition text-white rounded-xl font-bold text-sm flex justify-center items-center gap-1.5 cursor-pointer"
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : 'Hủy Yêu Cầu Đổi Ca'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffSchedule;
