// File: danang_coffee_api/dto/request/public_api/CreateBookingRequest.java
package danang_coffee_api.dto.request.public_api;

import danang_coffee_api.enums.PaymentMethod;
import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class CreateBookingRequest {
    private Integer tableId;
    private List<Integer> tableIds;
    private LocalDateTime bookingTime;
    private Integer numberOfPeople;
    private String note;
    private Boolean isPrepaid;
    private PaymentMethod paymentMethod; // CASH hoặc PAYPAL
    private String voucherCode;
    private List<BookingItemRequest> items;

    @Data
    public static class BookingItemRequest {
        private Integer productId;
        private Integer comboId;
        private Boolean isCombo;
        private String sizeName;
        private Integer quantity;
        private String note;
        private List<BookingToppingRequest> toppings;
    }

    @Data
    public static class BookingToppingRequest {
        private Integer toppingId;
        private Integer quantity;
    }
}
