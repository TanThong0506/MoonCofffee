package danang_coffee_api.dto.request.public_api;

import lombok.Data;
import java.util.List;

@Data
public class UpdateBookingItemsRequest {
    private String note;
    private String voucherCode;
    private List<CreateBookingRequest.BookingItemRequest> items;
}