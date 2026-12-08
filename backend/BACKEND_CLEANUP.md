# Kết quả rà soát MySQL

Ngày 03/12/2026, cơ sở dữ liệu MySQL local còn 40 bảng sau khi dọn `timesheets`. Backend đã khởi động thử trên bản sao cấu trúc với `ddl-auto=update` và không tạo lại bốn bảng cũ. Toàn bộ 230 kiểm thử backend đều đạt.

| Bảng | Số dòng lần rà trước | Kết quả |
| --- | ---: | --- |
| `shift_handovers` | 1 | Đã vắng trong MySQL khi kiểm tra. |
| `timesheets` | 1 | Đã sao lưu cấu trúc và bản ghi, khôi phục thử đủ một bản ghi rồi xóa bảng local. Lịch làm và chấm công dùng `staff_schedules` và `attendances`. |
| `product_ingredients` | 4 | Đã vắng trong MySQL khi kiểm tra. |
| `ingredients` | 5 | Đã vắng trong MySQL khi kiểm tra. Tồn kho hiện dùng số lượng trên sản phẩm. |

Bản sao `timesheets` nằm trong thư mục `.db-backups` ở gốc dự án.

Voucher #3 đang tắt và có ngày hết hạn trước ngày bắt đầu. Giữ dữ liệu hiện tại.

`otps` phục vụ OTP và phiên đổi mật khẩu. Hai service pha chế vẫn dùng cột `products.product_name`.pử 

`takeaway_order_history` và `takeaway_order_history_items` vẫn ghi dữ liệu khi giao đơn. Muốn gộp cần giữ mốc giao hàng và cập nhật kiểm tra trong luồng gửi hóa đơn. `audit_logs` phục vụ nhật ký gần đây trước khi lưu trữ lên Cloudinary. `table_notifications` lưu yêu cầu gọi phục vụ để khôi phục khi tải lại trang.

API duyệt và từ chối sửa món đặt trước cần giữ vì backend vẫn ghi yêu cầu từ khách. Luồng xác nhận đơn mang về do khách gửi cần chốt cách vận hành trước khi dọn thêm.
