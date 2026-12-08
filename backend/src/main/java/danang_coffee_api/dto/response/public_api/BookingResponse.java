// File: danang_coffee_api/dto/response/public_api/BookingResponse.java
package danang_coffee_api.dto.response.public_api;

import lombok.Builder;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class BookingResponse {
    private Integer bookingId;
    private Integer tableId;
    private String tableName;
    private String areaName;
    private Integer numberOfPeople;

    private Long customerId;
    private String customerName;
    private String customerPhone;
    private String customerEmail;

    private LocalDateTime bookingTime;
    private Integer groupBookingId;
    private List<BookingGroupTable> groupTables;
    private LocalDateTime expectedEndTime;
    private LocalDateTime createdAt;

    private String status;
    private Boolean isPast;
    private Boolean isPrepaid;
    private String paymentMethod;
    private String paymentStatus;
    private String paypalOrderId;

    private Integer orderDetailId;
    private LocalDateTime paymentTime;

    private BigDecimal totalAmount;
    private BigDecimal discountAmount;
    private BigDecimal finalAmount;
    private String voucherCode;

    private String note;
    private String cancelReason;
    private Boolean hasPendingItemUpdate;
    private String pendingUpdatePayload;

    private List<BookingItemResponse> items;

    @Data
    @Builder
    public static class BookingItemResponse {
        private Integer orderDetailItemId;
        private Integer productId;
        private Integer comboId;
        private Boolean isCombo;
        private String productName;
        private String sizeName;
        private Integer quantity;
        private BigDecimal price;
        private BigDecimal itemTotal;
        private String note;
        private String status;
        private List<BookingToppingResponse> toppings;
    }

    @Data
    @Builder
    public static class BookingToppingResponse {
        private Integer toppingId;
        private String toppingName;
        private BigDecimal price;
        private Integer quantity;
    }
}
