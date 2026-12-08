package danang_coffee_api.dto.request.public_api;

import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class UpdateBookingRequest {
    private Integer tableId;
    private LocalDateTime bookingTime;
    private Integer numberOfPeople;
    private String note;
    private String voucherCode;
    private List<CreateBookingRequest.BookingItemRequest> items;
}