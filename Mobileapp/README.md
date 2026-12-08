# MOON COFFEE Mobile

Ba app dùng giao diện React Native và Expo, gọi trực tiếp API Spring Boot. Các thành phần giao diện, xử lý lỗi, thanh toán và kết nối STOMP dùng chung trong `packages/common`. Mỗi app có mã cài đặt Android và iOS riêng.

| App | Vai trò | Các luồng đã nối API |
| --- | --- | --- |
| MoonCoffee | Khách vãng lai và khách hàng | Thực đơn, chi tiết món, combo, kích cỡ và topping. Đặt nhiều bàn, món đặt trước, voucher, gọi món tại bàn qua QR, mang về, tiền mặt và PayPal. Bảng tin, tài khoản, OTP, điểm, lịch sử và đánh giá. |
| MoonStaff | Phục vụ, pha chế và thu ngân | Bàn và đơn mang về, nhận lịch, xác nhận và giao món. Pha chế từng món hoặc cả đơn, tồn kho theo quyền. Thu ngân có hóa đơn trong ca, thanh toán, in và phiếu thu chi. Lịch, chấm công, lương, đổi ca và tin tức dùng quyền hiện có. |
| MoonManager | Chủ quán và quản lý | Hoạt động bàn, đặt bàn, mang về, thống kê tuần, phiếu thu chi và các màn quản lý thực đơn, khu vực, tài khoản, lịch, voucher, combo, tin tức và đánh giá theo phân quyền. Bấm cột theo ngày để lọc hóa đơn. Người có quyền xem được in, còn sửa hoặc xóa cần quyền tương ứng và lý do ghi nhật ký hoạt động. Chủ quán có trang Wi-Fi và nhật ký hoạt động. |

## Chạy trên máy phát triển

Dùng Node.js 22.13 trở lên. Chạy backend như thường lệ trước khi mở app. Trong thư mục `Mobileapp`, cài một lần.

```powershell
npm install
```

Mỗi lệnh sau chạy trong một terminal riêng. Ba app dùng ba cổng khác nhau và có thể chạy đồng thời.

| App | Lệnh | Cổng Expo |
| --- | --- | --- |
| MoonCoffee | `npm run start:coffee` | 8081 |
| MoonStaff | `npm run start:staff` | 8082 |
| MoonManager | `npm run start:manager` | 8083 |

Mở bằng Expo Go tương thích với SDK 58 hoặc bản phát triển Android/iOS. Nhấn `w` trong terminal Expo để xem nhanh giao diện React Native Web. Quét QR, chọn ảnh và in cần thử trên thiết bị phù hợp. Phiên đăng nhập trên bản web chỉ giữ trong lần mở hiện tại. Bản Android và iOS lưu phiên bằng SecureStore, xác minh lại tài khoản khi mở app.

MoonStaff dùng trạng thái vào ca từ backend. Mở mục **Chấm công** bằng tài khoản nhân viên có quyền để vào ca trước khi thao tác.

## Địa chỉ backend

Khi chạy LAN trên điện thoại, Metro cung cấp địa chỉ máy phát triển và app thử kết nối đến cổng `8080` trên cùng máy. Điện thoại và máy phải nhìn thấy nhau trên mạng. Nếu backend dùng cổng khác hoặc Metro dùng tunnel, chép `.env.example` thành `.env` trong `Mobileapp` rồi điền `MOON_API_URL` một lần cho cả ba app. Android Emulator có thể trỏ đến `http://10.0.2.2:8080`.

Môi trường triển khai dùng `MOON_API_URL` với HTTPS. `MOON_LOCAL_HTTP=1` dành cho bản phát triển nối backend HTTP, ví dụ chạy ở máy trong quán. Thêm `MOON_CUSTOMER_URL` để MoonManager tạo QR dẫn đến website đặt món theo đúng tên miền. Khởi động lại Expo với `--clear` sau khi đổi cấu hình.

## Kiểm tra

Chạy `npm test` trong `Mobileapp` để kiểm tra API công khai, cổng đăng nhập, phân vai, cách khôi phục phiên và lỗi validation. Expo Monorepo hỗ trợ cấu hình npm workspaces theo tài liệu chính thức. [Expo Monorepos](https://docs.expo.dev/guides/monorepos/).
