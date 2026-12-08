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
public class CashierBookingResponse {
    private Integer id;
    private LocalDateTime bookingTime;
    private Integer groupBookingId;
    private List<BookingGroupTable> groupTables;
    private LocalDateTime expectedEndTime;
    private LocalDateTime createdAt;
    private Integer numberOfPeople;
    private String status;
    private String note;
    private String cancelReason;

    private Integer tableId;
    private String tableName;
    private String areaName;
    private Integer tableCapacity;

    // Thông tin khách hàng & tài khoản thành viên đã gán
    private Long customerId;
    private Boolean isLinkedAccount;
    private String customerName;
    private String customerPhone;
    private String customerEmail;
    private String customerMembershipRank;

    private Boolean isPrepaid;
    private Boolean isLocked;
    private String paymentStatus;
    private String paymentMethod;
    private String paypalOrderId;

    private BigDecimal totalAmount;
    private BigDecimal discountAmount;
    private BigDecimal finalAmount;
    private String voucherCode;

    // Yêu cầu đổi món đặt trước của khách (nếu có)
    private Boolean hasPendingItemUpdate;
    private String pendingUpdatePayload;

    private Integer orderDetailId;
    private List<BookingOrderedItem> orderedItems;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BookingOrderedItem {
        private Integer itemId;
        private Integer productId;
        private Integer comboId;
        private Boolean isCombo;
        private String productName;
        private String sizeName;
        private Integer quantity;
        private BigDecimal price;
        private BigDecimal subTotal;
        private String note;
        private String status;
        private List<BookingItemTopping> toppings;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BookingItemTopping {
        private Integer toppingId;
        private String toppingName;
        private BigDecimal price;
        private Integer quantity;
    }
}
