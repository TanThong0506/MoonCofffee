package danang_coffee_api.enums;

public enum OrderItemStatus {
    IN_CART,      // Trong giỏ hàng
    AWAITING_CONFIRMATION, // Chờ phục vụ xác nhận
    PENDING,      // Chờ pha chế
    PREPARING,    // Đang pha chế
    COMPLETED,    // Pha chế xong
    SERVED,       // Đã bưng ra bàn cho khách
    CANCELLED;    // Đã hủy món

    public static boolean isWaitingToPrepare(OrderItemStatus status) {
        return status == AWAITING_CONFIRMATION || status == PENDING;
    }
}