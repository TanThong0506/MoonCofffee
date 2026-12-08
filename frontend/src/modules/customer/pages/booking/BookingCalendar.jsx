import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import React from 'react';


export default function BookingCalendar({ model }) {
  const { calendarDays, currentMonth, currentYear, handleNextMonth, handlePrevMonth, handleSelectDate, isSelectedDateTimeInPast, monthNames, selectedDateObj, selectedHour, selectedMinute, setShowClockModal } = model;
  return (
<div className="coffee-booking-calendar coffee-customer-surface p-4 sm:p-7">
                <h3 className="text-sm sm:text-base font-serif font-bold text-[#1C140E] mb-4 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#3D291D] text-[#C6A15B] text-xs flex items-center justify-center font-bold">1</span>
                  Thời Gian Đến Hẹn
                </h3>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  {/* CUỐN LỊCH */}
                  <div className="md:col-span-7 bg-[#FCFAF7] border border-[#E5DBCB] rounded-2xl p-3 sm:p-4">
                    <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-[#E5DBCB]">
                      <button type="button" onClick={handlePrevMonth} aria-label="Tháng trước" className="coffee-customer-pill coffee-customer-icon-button"><ChevronLeft size={18} aria-hidden="true" /></button>
                      <span className="text-xs font-bold text-[#3D291D] uppercase">
                        {monthNames[currentMonth]} {currentYear}
                      </span>
                      <button type="button" onClick={handleNextMonth} aria-label="Tháng sau" className="coffee-customer-pill coffee-customer-icon-button"><ChevronRight size={18} aria-hidden="true" /></button>
                    </div>

                    <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-[#8C6239] mb-1.5">
                      <span>T2</span><span>T3</span><span>T4</span><span>T5</span><span>T6</span><span>T7</span><span>CN</span>
                    </div>

                    <div className="coffee-booking-days grid grid-cols-7 gap-1">
                      {calendarDays.map((dObj, idx) => {
                        if (!dObj) return <div key={`empty-${idx}`} className="h-8" />;
                        const isPastDay = new Date(dObj).setHours(0, 0, 0, 0) < new Date().setHours(0, 0, 0, 0);
                        const isSelected = selectedDateObj.toDateString() === dObj.toDateString();

                        return (
                          <button
                            key={dObj.toISOString()}
                            type="button"
                            disabled={isPastDay}
                            onClick={() => handleSelectDate(dObj)}
                            className={`h-8 rounded-xl text-xs font-bold transition flex items-center justify-center ${
                              isSelected
                                ? 'bg-[#3D291D] text-[#C6A15B] shadow-sm font-extrabold scale-105'
                                : isPastDay
                                ? 'text-stone-300 cursor-not-allowed'
                                : 'text-[#2C1E16] hover:bg-[#EADFCF]/60'
                            }`}
                          >
                            {dObj.getDate()}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* ĐỒNG HỒ CHỌN GIỜ */}
                  <div className="coffee-booking-time md:col-span-5 flex flex-col justify-between bg-[#FCFAF7] border border-[#E5DBCB] rounded-2xl p-3.5">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-[#7A6250] block mb-1.5">GIỜ ĐẾN HẸN</span>
                      <button
                        type="button"
                        onClick={() => setShowClockModal(true)}
                        className={`coffee-booking-time-control w-full p-3.5 rounded-2xl bg-white border text-center cursor-pointer shadow-sm transition ${
                          isSelectedDateTimeInPast ? 'border-rose-400 bg-rose-50/40' : 'border-[#C6A15B]'
                        }`}
                      >
                        <Clock size={24} className="mx-auto text-[#8C6239] mb-1" />
                        <span className="text-xl sm:text-2xl font-serif font-extrabold text-[#3D291D]">
                          {selectedHour}:{selectedMinute}
                        </span>
                        <span className="block text-[10px] text-[#7A6250] mt-0.5 underline">Đổi giờ hẹn</span>
                      </button>
                      {isSelectedDateTimeInPast && (
                        <p className="text-[10px] text-rose-600 font-bold mt-1.5 text-center">
                          * Giờ này đã qua, vui lòng chọn giờ tương lai!
                        </p>
                      )}
                    </div>

                    <div className="mt-3 pt-2 border-t border-[#E5DBCB] text-center">
                      <span className="text-[11px] font-bold text-[#8C6239]">
                        {selectedDateObj.toLocaleDateString('vi-VN', { weekday: 'short', day: '2-digit', month: '2-digit' })}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
  );
}
