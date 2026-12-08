package danang_coffee_api.dto.request.admin;

import com.fasterxml.jackson.annotation.JsonFormat;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Set;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class VoucherCreateRequest {
    private String code;
    private String description;
    private String discountType; // PERCENTAGE hoặc FIXED_AMOUNT
    private BigDecimal discountValue;
    private BigDecimal maxDiscountAmount;
    private BigDecimal minOrderAmount;
    private String targetRank;   // ALL, GUEST, BRONZE, SILVER, GOLD, DIAMOND
    private Set<String> targetRanks;
    private String voucherScope; // ALL_BILL, FIRST_REGISTER, SPECIFIC_PRODUCT
    private Set<Integer> productIds;
    private Boolean allowGuest;  // true = khách chưa đăng nhập vẫn dùng được

    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm[:ss]")
    private LocalDateTime startDate;

    @JsonFormat(pattern = "yyyy-MM-dd'T'HH:mm[:ss]")
    private LocalDateTime endDate;

    private Integer usageLimit;
    private Boolean isActive;
}
