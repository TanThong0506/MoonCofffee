package danang_coffee_api.dto.response.customer;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Chi tiết từng món hoặc Combo đã đặt trong hóa đơn")
public class CustomerOrderItemResponse {

    @Schema(description = "ID chi tiết món (dùng để hủy món hoặc thêm topping khi còn PENDING)", example = "405")
    private Integer id;

    @Schema(description = "ID sản phẩm (null nếu là Combo)", example = "12")
    private Integer productId;

    @Schema(description = "ID Combo (null nếu là món lẻ)", example = "3")
    private Integer comboId;

    @Schema(description = "Đánh dấu dòng này là Combo sale", example = "false")
    private Boolean isCombo;

    @Schema(description = "Có được phép áp dụng kèm mã giảm giá Voucher hay không", example = "true")
    private Boolean allowVoucher;

    @Schema(description = "Tên sản phẩm hoặc tên Combo", example = "Cà phê muối")
    private String productName;

    @Schema(description = "Ảnh đại diện", example = "https://example.com/ca-phe-muoi.jpg")
    private String productImage;

    @Schema(description = "Kích cỡ món (hoặc 'Combo')", example = "Size L")
    private String sizeName;

    @Schema(description = "Số lượng", example = "2")
    private Integer quantity;

    @Schema(description = "Đơn giá gốc 1 phần (chưa tính topping)", example = "35000.00")
    private BigDecimal price;

    @Schema(description = "Tổng tiền topping trên 1 ly", example = "10000.00")
    private BigDecimal toppingTotalPrice;

    @Schema(description = "Thành tiền của dòng ((price + toppingTotalPrice) * quantity)", example = "90000.00")
    private BigDecimal totalPrice;

    @Schema(description = "Ghi chú pha chế", example = "Ít ngọt, nhiều đá")
    private String note;

    @Schema(description = "Trạng thái chế biến real-time: PENDING | PREPARING | COMPLETED | SERVED", example = "PENDING")
    private String status;

    @Schema(description = "Danh sách topping đã chọn kèm (nếu là món lẻ)")
    private List<OrderItemToppingResponse> toppings;

    @Schema(description = "Danh sách các món thành phần bên trong Combo (nếu là Combo)")
    private List<ComboComponentResponse> comboItems;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class OrderItemToppingResponse {
        private Integer id;
        private Integer toppingId;
        private String toppingName;
        private BigDecimal price;
        private Integer quantity;
        private BigDecimal totalPrice;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ComboComponentResponse {
        private Integer productId;
        private String productName;
        private String sizeName;
        private Integer quantity;
    }
}