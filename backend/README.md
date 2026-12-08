# SmartCoffee

## Chạy trong mạng Wi-Fi của quán

Chạy Spring Boot trên cổng 8080 và frontend bằng `npm run dev`. Từ thiết bị cùng Wi-Fi, mở `http://<IP-máy-chạy-app>:5173`. Frontend tự dùng địa chỉ máy đó cho API và WebSocket. Thiết bị cần truy cập được cả cổng 5173 và 8080.

Admin hoặc chủ quán nhập IP hoặc dải CIDR trong **Wi-Fi tại quán**. Ví dụ `192.168.1.0/24` dành cho mạng LAN có dải đó. Quy tắc có hiệu lực khi bấm lưu. Nếu địa chỉ của máy chạy ứng dụng cũng đổi, dùng địa chỉ mới hoặc một tên miền nội bộ cố định.

## Triển khai qua HTTPS

- Khi dùng chung tên miền, chuyển các đường dẫn `/api/v1` và `/ws` tới backend. Proxy cần hỗ trợ WebSocket và các yêu cầu HTTP của SockJS.
- Khi frontend và API dùng tên miền riêng, đặt `VITE_API_URL` thành URL đầy đủ của API lúc build, chẳng hạn `https://api.example.test/api/v1`. Đặt `VITE_WS_URL` nếu socket dùng địa chỉ riêng.
- Đặt `SMARTCOFFEE_FRONTEND_URL` và `SMARTCOFFEE_BACKEND_URL` thành hai địa chỉ gốc mà thiết bị của khách truy cập được để luồng PayPal quay về đúng nơi.
- Khi backend đặt ngoài quán, kiểm tra mục **IP máy chủ nhìn thấy** trên một thiết bị đang kết nối Wi-Fi của quán. Qua NAT, backend thường thấy IP ra Internet của quán. Nếu có proxy, cấu hình hạ tầng proxy tin cậy để Spring Boot nhìn thấy IP khách.

## Dữ liệu tạm và nhật ký hoạt động

- Mã OTP hết hạn sau 10 phút. Phiên đặt lại mật khẩu sau khi xác minh OTP có hiệu lực 5 phút. Yêu cầu gọi nhân viên được giữ tối đa 30 phút để tải lại sau khi mất kết nối. Các dữ liệu tạm dùng bộ nhớ mặc định khi chạy local một tiến trình. Khi chạy nhiều tiến trình, đặt `TEMPORARY_STATE_PROVIDER=redis` và `SPRING_DATA_REDIS_URL` bằng cấu hình của môi trường. Ở chế độ bộ nhớ, dữ liệu tạm sẽ mất khi khởi động lại.
- Sự kiện đặt món gửi ngay qua WebSocket sau khi giao dịch thành công. Trạng thái đơn và món tiếp tục được truy vấn từ API nghiệp vụ.
- `audit_logs` là hàng đợi MySQL ghi cùng giao dịch nghiệp vụ. Worker kiểm tra mỗi phút theo `AUDIT_OUTBOX_FLUSH_INTERVAL_MS` và chuyển các bản ghi đã chờ ít nhất một phút lên `smartcoffee/audit/` trên Cloudinary. Nếu Cloudinary gián đoạn, backend giữ nguyên hàng đợi để thử lại.
- Bản ghi đã được xác nhận trên Cloudinary mới được xóa khỏi hàng đợi. Tệp dùng loại `raw/authenticated`. Backend kiểm tra quyền rồi đọc lịch sử từ Cloudinary và hợp nhất với các bản ghi đang chờ. Quản trị viên và chủ quán có thể tải tệp qua **Nhật ký hệ thống → Kho nhật ký JSON**.
