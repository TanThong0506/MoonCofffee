import { STORE_NAME } from '../../../config/storeBrand';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';

const BookingPage = () => {
  const [showBookingLink, setShowBookingLink] = useState(false);
  // State quản lý dữ liệu form
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    date: '',
    time: '',
    guests: '2',
    note: ''
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData({ ...formData, [name]: value });
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setShowBookingLink(true);
  };

  return (
    <div className="min-h-screen bg-stone-50 py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {showBookingLink && (
          <p role="status" className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-slate-800">
            Vui lòng <Link to="/booking" className="font-bold underline">mở trang đặt bàn</Link> để gửi yêu cầu.
          </p>
        )}
        
        {/* Tiêu đề trang */}
        <div className="text-center mb-12">
          <h1 className="text-4xl font-bold text-slate-900 mb-4">Đặt Bàn Trực Tuyến</h1>
          <p className="text-slate-600 max-w-2xl mx-auto">
            Vui lòng điền thông tin bên dưới để chúng tôi chuẩn bị chỗ ngồi tốt nhất cho bạn. 
            Với nhóm trên 10 người, vui lòng liên hệ trực tiếp qua Hotline.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 bg-white rounded-2xl shadow-xl overflow-hidden">
          
          {/* CỘT TRÁI: THÔNG TIN LIÊN HỆ */}
          <div className="bg-slate-900 text-white p-8 md:col-span-1 flex flex-col justify-between">
            <div>
              <h3 className="text-2xl font-bold text-amber-500 mb-6">{STORE_NAME}</h3>
              
              <div className="space-y-6">
                <div className="flex items-start gap-4">
                  <span className="text-amber-500 text-xl">📍</span>
                  <div>
                    <p className="font-semibold">Địa chỉ</p>
                    <p className="text-slate-300 text-sm mt-1">123 Đường Trần Phú, Quận Hải Châu, TP. Đà Nẵng</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <span className="text-amber-500 text-xl">📞</span>
                  <div>
                    <p className="font-semibold">Hotline</p>
                    <p className="text-slate-300 text-sm mt-1">0905 123 456</p>
                  </div>
                </div>

                <div className="flex items-start gap-4">
                  <span className="text-amber-500 text-xl">⏰</span>
                  <div>
                    <p className="font-semibold">Giờ mở cửa</p>
                    <p className="text-slate-300 text-sm mt-1">07:00 - 22:30 (Mỗi ngày)</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-10">
              <p className="text-sm text-slate-400 italic">
                * Lưu ý: Thời gian giữ bàn tối đa là 15 phút so với giờ đặt.
              </p>
            </div>
          </div>

          {/* CỘT PHẢI: FORM ĐẶT BÀN */}
          <div className="p-8 md:col-span-2">
            <form onSubmit={handleSubmit} className="space-y-6">
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {/* Tên */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Tên của bạn *</label>
                  <input
                    type="text"
                    name="name"
                    required
                    value={formData.name}
                    onChange={handleChange}
                    placeholder="VD: Nguyễn Văn A"
                    className="w-full px-4 py-3 rounded-lg border border-slate-200 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition"
                  />
                </div>

                {/* SĐT */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Số điện thoại *</label>
                  <input
                    type="tel"
                    name="phone"
                    required
                    value={formData.phone}
                    onChange={handleChange}
                    placeholder="VD: 0901234567"
                    className="w-full px-4 py-3 rounded-lg border border-slate-200 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition"
                  />
                </div>

                {/* Ngày */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Ngày đến *</label>
                  <input
                    type="date"
                    name="date"
                    required
                    value={formData.date}
                    onChange={handleChange}
                    className="w-full px-4 py-3 rounded-lg border border-slate-200 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition"
                  />
                </div>

                {/* Giờ */}
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Giờ đến *</label>
                  <input
                    type="time"
                    name="time"
                    required
                    value={formData.time}
                    onChange={handleChange}
                    className="w-full px-4 py-3 rounded-lg border border-slate-200 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition"
                  />
                </div>
              </div>

              {/* Số người */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Số lượng người *</label>
                <select
                  name="guests"
                  value={formData.guests}
                  onChange={handleChange}
                  className="w-full px-4 py-3 rounded-lg border border-slate-200 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition"
                >
                  <option value="1">1 Người</option>
                  <option value="2">2 Người</option>
                  <option value="3">3 Người</option>
                  <option value="4">4 Người</option>
                  <option value="5">5 Người</option>
                  <option value="6-10">6 - 10 Người</option>
                </select>
              </div>

              {/* Ghi chú */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-2">Yêu cầu đặc biệt (Không bắt buộc)</label>
                <textarea
                  name="note"
                  rows="3"
                  value={formData.note}
                  onChange={handleChange}
                  placeholder="VD: Cần ghế trẻ em, trang trí sinh nhật, chọn bàn ngoài ban công..."
                  className="w-full px-4 py-3 rounded-lg border border-slate-200 focus:ring-2 focus:ring-amber-500 focus:border-amber-500 outline-none transition resize-none"
                ></textarea>
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                className="w-full bg-amber-600 hover:bg-amber-700 text-white font-semibold py-4 rounded-lg transition duration-200 shadow-md hover:shadow-lg"
              >
                Xác Nhận Đặt Bàn
              </button>
            </form>
          </div>

        </div>
      </div>
    </div>
  );
};

export default BookingPage;
