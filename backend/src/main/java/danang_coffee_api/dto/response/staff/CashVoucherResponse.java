package danang_coffee_api.dto.response.staff;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CashVoucherResponse {
    private Long id;
    private String title;
    private String note;
    private BigDecimal amount;
    private String voucherType; // RECEIPT | PAYMENT
    private String status;      // PENDING | APPROVED | REJECTED
    private String receiptImageUrl;
    private String rejectReason;

    private Long createdByUserId;
    private String createdByName;
    private LocalDateTime createdAt;

    private Long approvedByUserId;
    private String approvedByName;
    private LocalDateTime approvedAt;
}