package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RevenueDayResponse {
    private LocalDate date;
    private BigDecimal totalRevenue;
    private List<DrinkSold> drinksSold;
    private List<ToppingSalesResponse> toppingsSold;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class DrinkSold {
        private String productName;
        private Long totalQuantity;
        private Integer comboId;
        private Integer productId;
    }
}
