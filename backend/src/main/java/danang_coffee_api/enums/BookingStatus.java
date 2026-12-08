package danang_coffee_api.enums;

public enum BookingStatus {
    PENDING,          // Chờ quán duyệt (đặt bàn thường / thanh toán tiền mặt)
    APPROVED,         // Đã duyệt (hoặc đã thanh toán PayPal 100%)
    REJECTED,         // Quán từ chối
    CANCEL_REQUESTED, // Khách gửi yêu cầu hủy, đang chờ quán duyệt
    CANCELLED,        // Đã hủy (duyệt hủy hoặc trễ quá 30 phút)
    COMPLETED         // Khách đã check-in nhận bàn
}