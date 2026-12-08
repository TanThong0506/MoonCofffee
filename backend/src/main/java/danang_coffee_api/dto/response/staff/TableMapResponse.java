package danang_coffee_api.dto.response.staff;

import danang_coffee_api.dto.response.public_api.BookingGroupTable;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class TableMapResponse {

    private Integer id;
    private String name;
    private String tableName;
    private String zone;
    private String areaName;
    private String status; // EMPTY | RESERVED | OCCUPIED | PAYMENT_REQUESTED | OUT_OF_SERVICE
    private LocalDateTime sessionStartTime;

    // Thông tin nhân viên phục vụ đang phụ trách phiên của bàn
    private Long waiterId;
    private String waiterName;

    // Thông tin lịch đặt bàn đang khóa hoặc sắp tới của bàn này
    private BookingSummaryResponse bookingInfo;

    // Thông tin khách hàng & voucher của phiên hiện tại
    private Long customerId;
    private String customerName;
    private String customerPhone;
    private String customerEmail;
    private String voucherCode;

    // Thông tin hóa đơn & thanh toán
    private Integer activeOrderId;
    private String paymentStatus;
    private BigDecimal totalAmount;
    private BigDecimal sessionTotalAmount;
    private BigDecimal paidAmount;
    private BigDecimal unpaidAmount;

    // Thống kê bill & điều kiện giải phóng bàn
    private Integer totalBillsCount;
    private Integer unpaidBillsCount;
    private Integer unservedItemsCount;
    private Boolean canRelease;
    private String releaseBlockReason;

    // Toàn bộ danh sách hóa đơn trong phiên & danh sách món làm phẳng
    private List<TableBillResponse> bills;
    private List<OrderItemResponse> items;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BookingSummaryResponse {
        private Integer groupBookingId;
        private List<BookingGroupTable> groupTables;
        private Integer bookingId;
        private Integer tableId;
        private String tableName;
        private String areaName;
        private Long customerId;
        private String customerName;
        private String customerPhone;
        private LocalDateTime bookingTime;
        private LocalDateTime holdUntilTime;
        private Integer numberOfPeople;
        private String status;
        private String paymentMethod;
        private String paymentStatus;
        private String note;
        private Boolean hasPreOrder;
        private Integer orderDetailId;
        private BigDecimal finalAmount;
        private List<OrderItemResponse> preOrderItems;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class TableBillResponse {
        private Integer orderId;
        private String source; // ORDER_TABLE | ORDER_DETAIL
        private String orderType; // DINE_IN | BOOKING
        private Long waiterId;
        private String waiterName;
        private String paymentStatus; // UNPAID | PAID
        private String paymentMethod;
        private boolean paypalPending;
        private boolean cashRequested;
        private String paypalOrderId;
        private BigDecimal originalTotalAmount;
        private BigDecimal discountAmount;
        private BigDecimal totalAmount;
        private LocalDateTime startTime;
        private LocalDateTime paymentTime;
        private Integer unservedCount;
        private List<OrderItemResponse> items;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderItemResponse {
        private Integer itemId;
        private Integer orderId;
        private String source; // ORDER_TABLE | ORDER_DETAIL
        private String billPaymentStatus;
        private Integer productId;
        private Integer comboId;
        private Boolean isCombo;
        private String productName;
        private Integer quantity;
        private BigDecimal price;
        private String sizeName;
        private String note;
        private String status;
        private List<ToppingItemResponse> toppings;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ToppingItemResponse {
        private Integer toppingId;
        private String toppingName;
        private BigDecimal price;
        private Integer quantity;
    }
}
