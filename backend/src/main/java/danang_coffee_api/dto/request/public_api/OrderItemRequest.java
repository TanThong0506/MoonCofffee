package danang_coffee_api.dto.request.public_api;

import lombok.Data;

@Data
public class OrderItemRequest {
    private Integer productId;
    private Integer quantity;
    private String size; 
    private String note; 
}