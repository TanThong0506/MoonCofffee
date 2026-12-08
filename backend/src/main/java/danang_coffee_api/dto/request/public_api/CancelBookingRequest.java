package danang_coffee_api.dto.request.public_api;

import lombok.Data;

@Data
public class CancelBookingRequest {
    private String cancelReason;
}