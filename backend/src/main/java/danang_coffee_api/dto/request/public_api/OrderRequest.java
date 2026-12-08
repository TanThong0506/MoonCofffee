package danang_coffee_api.dto.request.public_api;

import lombok.Data;
import java.util.List;

@Data
public class OrderRequest {
    private Integer tableId;
    private Long customerId;
    private String voucherCode;
    private List<OrderItemRequest> items;

    @Data
    public static class OrderItemRequest {
        private Integer productId;
        private Integer comboId;
        private Boolean isCombo;
        private Integer quantity;
        private String sizeName;
        private String note;
        private List<OrderToppingRequest> toppings;
    }

    @Data
    public static class OrderToppingRequest {
        private Integer toppingId;
        private Integer quantity;
    }
}