package danang_coffee_api.dto.response;

import lombok.Builder;
import lombok.Data;

@Data
@Builder
public class TableQRStatusResponse {
    private java.time.LocalDateTime bookingTime;
    private Boolean isAvailable;
    private boolean relocationRequired;
    private String message;
}
