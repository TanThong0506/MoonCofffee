import { X } from 'lucide-react';
import React from 'react';


export default function BookingClockModal({ model }) {
  const { hoursList, isTimeSlotPast, minutesList, selectedHour, selectedMinute, setSelectedHour, setSelectedMinute, setShowClockModal, showClockModal } = model;
  return (
<>
{showClockModal && (
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="bg-white border border-[#EADFCF] max-w-xs w-full rounded-3xl p-5 shadow-2xl text-center relative">
              <button type="button" onClick={() => setShowClockModal(false)} className="absolute top-4 right-4 text-stone-400"><X size={18} /></button>
              <h3 className="text-sm font-serif font-bold text-[#1C140E] mb-3">Chọn Giờ Đến Hẹn</h3>

              <div className="mb-3">
                <span className="text-[10px] font-bold uppercase text-[#7A6250] block mb-1.5">GIỜ (08:00 - 22:00)</span>
                <div className="grid grid-cols-5 gap-1 max-h-32 overflow-y-auto p-1 border border-[#E5DBCB] rounded-xl bg-[#FCFAF7]">
                  {hoursList.map((h) => {
                    const allMinsPast = minutesList.every((m) => isTimeSlotPast(h, m));
                    return (
                      <button
                        key={h}
                        type="button"
                        disabled={allMinsPast}
                        onClick={() => {
                          setSelectedHour(h);
                          if (isTimeSlotPast(h, selectedMinute)) {
                            const firstValidMin = minutesList.find((m) => !isTimeSlotPast(h, m));
                            if (firstValidMin) setSelectedMinute(firstValidMin);
                          }
                        }}
                        className={`py-1.5 rounded-lg text-xs font-bold ${
                          allMinsPast
                            ? 'text-stone-300 cursor-not-allowed'
                            : selectedHour === h
                            ? 'bg-[#3D291D] text-[#C6A15B]'
                            : 'text-[#2C1E16]'
                        }`}
                      >
                        {h}h
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mb-4">
                <span className="text-[10px] font-bold uppercase text-[#7A6250] block mb-1.5">PHÚT</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {minutesList.map((m) => {
                    const pastSlot = isTimeSlotPast(selectedHour, m);
                    return (
                      <button
                        key={m}
                        type="button"
                        disabled={pastSlot}
                        onClick={() => setSelectedMinute(m)}
                        className={`py-1.5 rounded-lg text-xs font-bold ${
                          pastSlot
                            ? 'bg-stone-100 text-stone-300 cursor-not-allowed'
                            : selectedMinute === m
                            ? 'bg-[#8C6239] text-white'
                            : 'bg-[#FCFAF7] border border-[#E5DBCB]'
                        }`}
                      >
                        :{m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button type="button" onClick={() => setShowClockModal(false)} className="w-full py-2.5 bg-[#3D291D] text-white font-bold text-xs uppercase rounded-xl">
                Đồng Ý ({selectedHour}:{selectedMinute})
              </button>
            </div>
          </div>
        )}
</>
  );
}
