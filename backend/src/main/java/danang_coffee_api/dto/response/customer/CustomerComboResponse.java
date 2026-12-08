package danang_coffee_api.dto.response.customer;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class CustomerComboResponse {
    private Integer id;
    private String name;
    private String description;
    private String imageUrl;
    private BigDecimal originalPrice;
    private BigDecimal comboPrice;
    private BigDecimal savedAmount;
    private Integer discountPercent;
    private Boolean allowVoucher;
    private Boolean isAvailable;
    private Integer availableQuantity;
    private List<CustomerComboItemResponse> items;

    @Data
    @Builder
    @AllArgsConstructor
    @NoArgsConstructor
    public static class CustomerComboItemResponse {
        private Integer id;
        private Integer productId;
        private String productName;
        private String imageUrl;
        private String sizeName;
        private Integer quantity;
        private Integer availableQuantity;
    }
}
