package danang_coffee_api.dto.response.customer;

import lombok.Builder;
import lombok.Getter;
import lombok.Setter;
import java.math.BigDecimal;
import java.util.Set;

@Getter
@Setter
@Builder
public class AvailableVoucherResponse {
    private Integer id;
    private String code;
    private String description;
    private String discountType;
    private BigDecimal discountValue;
    private BigDecimal minOrderAmount;
    private BigDecimal maxDiscountAmount;
    private String targetRank;
    private Set<String> targetRanks;
    private String voucherScope;
    private Set<Integer> productIds;
    private Boolean allowGuest;
    private Integer remainingUses;
    private boolean expired;
}
