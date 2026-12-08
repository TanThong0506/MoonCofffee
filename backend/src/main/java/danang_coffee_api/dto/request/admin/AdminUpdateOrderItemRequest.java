package danang_coffee_api.dto.request.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminUpdateOrderItemRequest {

    private String source; // ORDER_TABLE hoặc ORDER_DETAIL (tùy chọn)
    private String sizeName;
    private Integer quantity;
    private String note;

    // Nếu khác null sẽ thay thế danh sách topping của món bằng danh sách mới
    private List<AdminOrderRequest.ToppingInput> toppings;
}