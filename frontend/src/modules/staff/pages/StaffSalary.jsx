import { Link } from 'react-router-dom';
import { formatVND as formatMoneyVnd } from '../../../utils/money';
import LoadingState from '../../../components/LoadingState';
import React, { useState, useEffect } from 'react';
import { staffApi } from '../../../api/staff/staffApi';
import { userApi } from '../../../api/userApi';
import {
  Clock, AlertTriangle, UserX, Calendar, ChevronLeft, ChevronRight,
  CheckCircle2, DollarSign, CalendarDays, Check, XCircle, AlertCircle
} from 'lucide-react';

const StaffSalaryPage = () => {
  const [loading, setLoading] = useState(false);
  const [summaryData, setSummaryData] = useState(null);
  const [scheduleList, setScheduleList] = useState([]);

  const currentDate = new Date();
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth() + 1);
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());

  const [staffInfo, setStaffInfo] = useState({ id: null, fullName: 'Nhân viên' });

  // 1. TỰ ĐỘNG LẤY ID CHUẨN TỪ PROFILE BACKEND
  useEffect(() => {
    const fetchUserProfile = async () => {
      try {
        const response = await userApi.getProfile();
        const userData = response?.result || response?.user || response?.data?.data || response?.data || response || {};
        const realId = userData.id || userData.userId;
        const realName = userData.fullName || userData.full_name || userData.name || 'Nhân viên';

        if (realId) {
          setStaffInfo({ id: realId, fullName: realName });
          return;
        }
      } catch (err) {
        console.error('Lỗi lấy thông tin cá nhân:', err);
      }

      const stored = localStorage.getItem('user_info') || localStorage.getItem('user');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (parsed.id || parsed.userId) {
            setStaffInfo({
              id: parsed.id || parsed.userId,
              fullName: parsed.fullName || parsed.full_name || 'Nhân viên'
            });
          }
        } catch (e) {}
      }
    };

    fetchUserProfile();
  }, []);

  // 2. LẤY BẢNG THỐNG KÊ LƯƠNG & DANH SÁCH CA LÀM CHI TIẾT THEO THÁNG
  const fetchSalaryAndSchedules = async () => {
    if (!staffInfo.id) return;

    setLoading(true);
    try {
      const [summaryRes, scheduleRes] = await Promise.all([
        staffApi.getAttendanceSummaryByMonth(staffInfo.id, selectedYear, selectedMonth),
        staffApi.getMySchedule(staffInfo.id)
      ]);

      setSummaryData(summaryRes?.result || summaryRes?.data || summaryRes);

      const rawSchedules = scheduleRes?.result || scheduleRes?.data || scheduleRes || [];
      const filtered = Array.isArray(rawSchedules) ? rawSchedules.filter((item) => {
        if (!item.workDate) return false;
        const [y, m] = item.workDate.split('-').map(Number);
        return m === selectedMonth && y === selectedYear;
      }) : [];

      setScheduleList(filtered);
    } catch (err) {
      console.error('Lỗi tải dữ liệu chấm công:', err);
      setSummaryData(null);
      setScheduleList([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (staffInfo.id) {
      fetchSalaryAndSchedules();
    }
  }, [selectedMonth, selectedYear, staffInfo.id]);

  const handlePrevMonth = () => {
    if (selectedMonth === 1) {
      setSelectedMonth(12);
      setSelectedYear((prev) => prev - 1);
    } else {
      setSelectedMonth((prev) => prev - 1);
    }
  };

  const handleNextMonth = () => {
    if (selectedMonth === 12) {
      setSelectedMonth(1);
      setSelectedYear((prev) => prev + 1);
    } else {
      setSelectedMonth((prev) => prev + 1);
    }
  };

  // Badge màu chi tiết dựa theo attendanceStatusLabel từ Backend
  const renderScheduleStatusBadge = (item) => {
    const attStatus = (item.attendanceStatus || '').toUpperCase();
    const label = item.attendanceStatusLabel || item.status || 'Chờ duyệt';

    if (attStatus === 'NO_SHOW') {
      return (
        <span className="bg-rose-50 text-rose-700 border border-rose-200 px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 w-fit">
          <XCircle size={12} /> {label}
        </span>
      );
    }
    if (attStatus === 'MISSING_CHECKOUT') {
      return (
        <span className="bg-orange-50 text-orange-700 border border-orange-200 px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 w-fit">
          <AlertCircle size={12} /> {label}
        </span>
      );
    }
    if (attStatus.includes('LATE_IN') || attStatus.includes('EARLY_OUT')) {
      return (
        <span className="bg-amber-50 text-amber-700 border border-amber-200 px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 w-fit">
          <AlertTriangle size={12} /> {label}
        </span>
      );
    }
    if (attStatus === 'ON_TIME' || attStatus.startsWith('EARLY_IN')) {
      return (
        <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 rounded-full text-xs font-bold flex items-center gap-1 w-fit">
          <Check size={12} /> {label}
        </span>
      );
    }
    if (attStatus === 'WORKING') {
      return (
        <span className="bg-sky-50 text-sky-700 border border-sky-200 px-2.5 py-0.5 rounded-full text-xs font-bold w-fit">
          {label}
        </span>
      );
    }
    if (attStatus === 'REQUEST_OFF' || attStatus === 'REQUEST_SWAP') {
      return (
        <span className="bg-purple-50 text-purple-700 border border-purple-200 px-2.5 py-0.5 rounded-full text-xs font-bold w-fit">
          {label}
        </span>
      );
    }
    if (attStatus === 'PENDING_APPROVAL') {
      return (
        <span className="bg-slate-100 text-slate-600 border border-slate-200 px-2.5 py-0.5 rounded-full text-xs font-bold w-fit">
          {label}
        </span>
      );
    }

    return (
      <span className="bg-blue-50 text-blue-700 border border-blue-200 px-2.5 py-0.5 rounded-full text-xs font-bold w-fit">
        {label}
      </span>
    );
  };

  // Chỉ số tổng hợp từ Backend
  const rawWorkedHours = summaryData?.totalWorkedHours ?? 0;
  const numWorkedHours = typeof rawWorkedHours === 'number' ? rawWorkedHours : Number(rawWorkedHours) || 0;
  const workedHoursStr = numWorkedHours.toFixed(2);

  const totalShifts = summaryData?.totalShifts || 0;
  const completedShifts = summaryData?.completedShifts || 0;
  const onTimeCount = summaryData?.onTimeCount || 0;
  const lateCount = summaryData?.lateCount || 0;
  const earlyLeaveCount = summaryData?.earlyLeaveCount || 0;
  const missingCheckoutCount = summaryData?.missingCheckoutCount || 0;
  const noShowCount = summaryData?.noShowCount || 0;

  const hourlyWage = summaryData?.hourlyWage ? Number(summaryData.hourlyWage) : 25000;
  const currentSalary = summaryData?.currentSalary ? Number(summaryData.currentSalary) : Math.round(numWorkedHours * hourlyWage);

  return (
    <div className="min-h-screen bg-[#F8FAFC] p-4 md:p-8 font-sans pb-24 text-slate-800">
      <div className="max-w-5xl mx-auto space-y-6">

        {/* HEADER & CHỌN THÁNG */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2">
          <div className="flex items-center gap-3">
            <Link to="/staff/dashboard" aria-label="Về trang chủ nhân viên" title="Trang chủ"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:bg-slate-100">
              <ChevronLeft size={20} aria-hidden="true" />
            </Link>
            <div>
              <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">Bảng Lương & Chấm Công</h1>
              <p className="text-slate-500 font-medium text-sm mt-0.5">
                Nhân viên: <span className="font-bold text-emerald-600">{summaryData?.fullName || staffInfo.fullName}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs w-fit self-start md:self-auto">
            <button onClick={handlePrevMonth} className="p-2 hover:bg-slate-100 rounded-xl transition text-slate-600 cursor-pointer">
              <ChevronLeft size={18} />
            </button>
            <div className="flex items-center gap-2 font-bold text-slate-800 text-sm px-2">
              <Calendar size={16} className="text-emerald-600" />
              <span>Tháng {selectedMonth}/{selectedYear}</span>
            </div>
            <button onClick={handleNextMonth} className="p-2 hover:bg-slate-100 rounded-xl transition text-slate-600 cursor-pointer">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        {loading ? (
          <LoadingState tone="staff" message="Đang tải bảng lương…" />
        ) : (
          <>
            {/* BỘ CARD CHỈ SỐ TỔNG HỢP */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs relative overflow-hidden">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold uppercase text-slate-400">Tổng ca / Hoàn thành</span>
                  <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                    <CalendarDays size={18} />
                  </div>
                </div>
                <h3 className="text-2xl font-black text-slate-900">
                  {completedShifts}<span className="text-base font-bold text-slate-400">/{totalShifts}</span> <span className="text-xs font-normal text-slate-400">ca</span>
                </h3>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-slate-400" />
              </div>

              <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs relative overflow-hidden">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold uppercase text-slate-400">Đúng giờ / Đi sớm</span>
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <CheckCircle2 size={18} />
                  </div>
                </div>
                <h3 className="text-2xl font-black text-emerald-600">{onTimeCount} <span className="text-xs font-normal text-slate-400">ca</span></h3>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-emerald-500" />
              </div>

              <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs relative overflow-hidden">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold uppercase text-slate-400">Đi trễ / Về sớm</span>
                  <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
                    <AlertTriangle size={18} />
                  </div>
                </div>
                <h3 className="text-2xl font-black text-amber-600">
                  {lateCount} <span className="text-xs font-normal text-slate-400">trễ</span> • {earlyLeaveCount} <span className="text-xs font-normal text-slate-400">sớm</span>
                </h3>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-amber-500" />
              </div>

              <div className="bg-white p-5 rounded-3xl border border-slate-100 shadow-xs relative overflow-hidden">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-xs font-bold uppercase text-slate-400">Bỏ ca / Quên Out</span>
                  <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
                    <UserX size={18} />
                  </div>
                </div>
                <h3 className="text-2xl font-black text-rose-600">
                  {noShowCount} <span className="text-xs font-normal text-slate-400">bỏ</span> • {missingCheckoutCount} <span className="text-xs font-normal text-slate-400">quên</span>
                </h3>
                <div className="absolute bottom-0 left-0 right-0 h-1 bg-rose-500" />
              </div>
            </div>

            {/* BANNER TỔNG LƯƠNG TẠM TÍNH */}
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 rounded-3xl p-6 text-white shadow-xl flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 relative overflow-hidden">
              <div className="space-y-1.5 z-10">
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-400">Lương Tháng {selectedMonth}/{selectedYear}</p>
                <div className="flex items-baseline gap-2">
                  <h2 className="text-4xl font-black tracking-tight">{workedHoursStr}</h2>
                  <span className="text-slate-400 font-semibold">giờ tính lương</span>
                </div>
                <p className="text-xs text-slate-300">Mức lương theo giờ: <span className="font-bold text-white">{formatMoneyVnd(hourlyWage)} / giờ</span></p>
                <p className="text-[11px] text-slate-400">
                  * Chỉ tính giờ nằm trong khung ca làm (đi sớm / về trễ không tính thêm; quên check-out hoặc bỏ ca tính 0 giờ).
                </p>
              </div>

              <div className="text-left sm:text-right z-10 bg-slate-800/80 p-4 rounded-2xl border border-slate-700/60 min-w-[210px]">
                <p className="text-xs font-bold uppercase text-slate-400">Tổng lương nhận</p>
                <p className="text-3xl font-black text-emerald-400 mt-0.5">{currentSalary.toLocaleString('vi-VN')} <span className="text-sm font-normal text-emerald-200">đ</span></p>
              </div>

              <DollarSign className="absolute -right-6 -bottom-6 text-white/5 w-40 h-40 pointer-events-none" />
            </div>

            {/* KHUNG HIỂN THỊ DANH SÁCH KHUNG CA LÀM CHI TIẾT TRONG THÁNG */}
            <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xs space-y-4">
              <div className="flex justify-between items-center pb-3 border-b border-slate-100">
                <h3 className="font-bold text-base text-slate-900 flex items-center gap-2">
                  <Clock size={18} className="text-emerald-600" />
                  Chi Tiết Các Ca Làm Trong Tháng ({scheduleList.length} ca)
                </h3>
              </div>

              {scheduleList.length === 0 ? (
                <div className="text-center py-10 text-slate-400 text-xs space-y-1">
                  <Calendar size={32} className="mx-auto opacity-30 text-slate-400 mb-2" />
                  <p className="font-bold">Chưa có lịch làm việc nào trong tháng {selectedMonth}/{selectedYear}</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {scheduleList.map((item) => (
                    <div
                      key={item.scheduleId || item.id}
                      className="p-4 border border-slate-100 rounded-2xl bg-[#F8FAFC] hover:bg-white hover:border-slate-300 transition flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shadow-2xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-sm text-slate-900">{item.shiftName}</span>
                          <span className="text-xs font-semibold text-slate-500">
                            ({item.scheduledStartTime?.substring(0, 5)} - {item.scheduledEndTime?.substring(0, 5)})
                          </span>
                        </div>
                        <p className="text-xs font-bold text-emerald-700">
                          📅 Ngày làm: {item.workDate?.split('-').reverse().join('/')}
                        </p>
                        {item.targetUserName && (
                          <p className="text-[11px] text-purple-600 font-medium">
                            Đồng nghiệp đổi ca: {item.targetUserName}
                          </p>
                        )}
                        {item.reason && (
                          <p className="text-[11px] text-slate-500 italic">Ghi chú: {item.reason}</p>
                        )}
                      </div>

                      <div className="flex flex-col sm:items-end gap-1 w-full sm:w-auto">
                        {renderScheduleStatusBadge(item)}

                        {item.actualCheckIn && (
                          <p className="text-[11px] text-slate-500 font-medium mt-1">
                            Check-in: <strong className="text-slate-700">{item.actualCheckIn.split('T')[1]?.substring(0, 5) || item.actualCheckIn}</strong>
                            {item.actualCheckOut && (
                              <span> | Check-out: <strong className="text-slate-700">{item.actualCheckOut.split('T')[1]?.substring(0, 5) || item.actualCheckOut}</strong></span>
                            )}
                            <span className="text-emerald-600 font-bold ml-1.5">
                              ({Number(item.totalHours || 0).toFixed(2)}h tính lương)
                            </span>
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default StaffSalaryPage;
