import { STORE_NAME } from '../config/storeBrand';
import React from 'react';
import { ShieldAlert, Coffee } from 'lucide-react';

const NotFoundForbiddenPage = ({ 
  title = "404 – Không thể truy cập",
  message = "Bạn không đủ quyền hạn để xem trang này hoặc đường dẫn không tồn tại!" 
}) => {
  return (
    <div className="min-h-screen bg-[#FAF6EE] text-[#1F1915] flex items-center justify-center p-4 sm:p-6 font-sans relative overflow-hidden selection:bg-amber-600 selection:text-white">
      
      {/* Background Decor */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[550px] h-[550px] bg-[#C6A15B]/10 rounded-full blur-3xl pointer-events-none" />

      {/* Card Báo Lỗi Modern Editorial */}
      <div className="w-full max-w-lg bg-white/95 backdrop-blur-xl border border-[#E8E2D5] rounded-3xl shadow-[0_20px_50px_rgba(43,29,22,0.08)] p-8 sm:p-12 text-center relative z-10">
        
        {/* Icon & Badge */}
        <div className="w-20 h-20 rounded-full bg-[#1C140E] text-[#C6A15B] border-2 border-[#C6A15B]/40 flex items-center justify-center mx-auto mb-6 shadow-xl relative">
          <ShieldAlert size={38} />
          <div className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#C6A15B] text-[#1C140E] font-black text-xs flex items-center justify-center shadow-md">
            !
          </div>
        </div>

        <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#8C6228] block mb-2 font-sans">
          Không thể truy cập
        </span>

        {/* TIÊU ĐỀ DÙNG FONT-SANS CHUẨN TIẾNG VIỆT */}
        <h1 className="text-2xl sm:text-3xl font-sans font-bold text-[#1F1915] leading-tight mb-3 tracking-wide">
          {title}
        </h1>

        <p className="text-xs sm:text-sm text-stone-600 leading-relaxed font-light mb-8 max-w-md mx-auto font-sans">
          {message}
        </p>

        {/* Footer Brand */}
        <div className="mt-8 pt-6 border-t border-[#E8E2D5] flex items-center justify-center gap-2 text-[11px] text-stone-400 font-sans italic">
          <Coffee size={14} className="text-[#C6A15B]" />
          <span>{STORE_NAME}</span>
        </div>

      </div>
    </div>
  );
};

export default NotFoundForbiddenPage;
