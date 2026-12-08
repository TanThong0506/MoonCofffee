package danang_coffee_api.dto.request.admin;

import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminOrderRequest {

    // Dành cho đơn Mang về (TAKEAWAY) hoặc Giao hàng (DELIVERY)
    private OrderType orderType;

    // Gán khách hàng (có thể truyền customerId HOẶC tìm theo SĐT / Email)
    private Long customerId;
    private String customerName;
    private String customerPhone;
    private String customerEmail;

    // Gán mã giảm giá ngay khi tạo/gọi đơn
    private String voucherCode;
    private String note;

    // true (mặc định): gửi thẳng sang Pha chế (PENDING)
    // false: thêm vào danh sách chờ của bàn (IN_CART), Admin sửa/xóa xong mới bấm "Gửi yêu cầu làm món"
    private Boolean sendImmediately;

    // Dành cho đơn Mang về/Giao hàng muốn chốt thanh toán ngay tại quầy
    private Boolean payImmediately;
    private PaymentMethod paymentMethod;

    @Builder.Default
    private List<OrderItemInput> items = new ArrayList<>();

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderItemInput {
        private Integer productId;
        private Integer comboId;
        private String sizeName;
        private Integer quantity;
        private String note;

        @Builder.Default
        private List<ToppingInput> toppings = new ArrayList<>();
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ToppingInput {
        private Integer toppingId;
        private Integer quantity;
    }
}