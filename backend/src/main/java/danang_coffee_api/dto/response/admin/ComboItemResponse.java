package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class ComboItemResponse {
    private Integer id;
    private Integer productId;
    private String productName;
    private String imageUrl;
    private String sizeName;
    private Integer quantity;
    private BigDecimal unitPrice;
    private BigDecimal subtotalOriginalPrice;
}