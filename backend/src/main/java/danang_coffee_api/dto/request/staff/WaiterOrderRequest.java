package danang_coffee_api.dto.request.staff;

import lombok.Data;
import java.util.List;

@Data
public class WaiterOrderRequest {
    private Integer tableId;
    private String customerName; // Tùy chọn (để dễ gọi khách)
    private Integer customerCount; // Số lượng khách ngồi
    private List<OrderItemRequest> items; // Danh sách món gọi

    @Data
    public static class OrderItemRequest {
        private Integer productId;
        private Integer sizeId; // Nếu món không có size thì gửi null
        private Integer quantity;
        private String note; // Ví dụ: "ít đá, 50% đường"
    }
}