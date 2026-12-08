package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ToppingSalesResponse {
    private Integer toppingId;
    private String toppingName;
    private Long totalQuantity;
    private BigDecimal totalRevenue;
}