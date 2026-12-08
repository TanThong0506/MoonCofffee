package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@NoArgsConstructor
@AllArgsConstructor
public class ProductSalesResponse {
    private Integer productId;
    private Integer comboId;
    private String productName;
    private Long totalQuantity;
    private BigDecimal totalRevenue;
}
