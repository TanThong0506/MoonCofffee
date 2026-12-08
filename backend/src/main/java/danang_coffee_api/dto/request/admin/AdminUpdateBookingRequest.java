package danang_coffee_api.dto.request.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminUpdateBookingRequest {

    private Long customerId;
    private String customerName;
    private String customerPhone;
    private String customerEmail;

    private Integer tableId;
    private LocalDateTime bookingTime;
    private LocalDateTime expectedEndTime;
    private Integer numberOfPeople;
    private String note;

    // Truyền chuỗi rỗng "" để gỡ voucher khỏi booking, null nếu giữ nguyên
    private String voucherCode;
    private Boolean forceOverride;
}