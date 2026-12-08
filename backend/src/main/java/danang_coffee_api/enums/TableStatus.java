package danang_coffee_api.enums;

public enum TableStatus {
    EMPTY,             // Bàn trống (Màu xanh / Xám)
    OCCUPIED,          // Bàn đang có khách ngồi (Màu vàng / Cam)
    PAYMENT_REQUESTED, // Khách bấm yêu cầu tính tiền (Màu đỏ nhấp nháy 💰)
    RESERVED,          // Bàn đã được khách đặt trước
    OUT_OF_SERVICE     // Bàn hỏng / Ngưng phục vụ (Bảo trì)
}