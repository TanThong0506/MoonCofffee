package danang_coffee_api.dto.request.customer;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.List;

@Data
@Schema(description = "Thông tin 1 món hoặc 1 Combo trong giỏ hàng khách gửi lên")
public class CartItemRequest {

    @Schema(description = "ID sản phẩm (bắt buộc nếu không phải Combo)", example = "12")
    private Integer productId;

    @Schema(description = "ID Combo (bắt buộc nếu khách chọn Combo sale)", example = "3")
    private Integer comboId;

    @Schema(description = "Số lượng đặt (mặc định 1 nếu null)", example = "2")
    private Integer quantity;

    @Schema(description = "Đơn giá gốc tại thời điểm đặt (nếu null sẽ tự lấy theo size/sản phẩm/combo)", example = "35000")
    private BigDecimal price;

    @Schema(description = "Tên kích cỡ đã chọn (mặc định 'Tiêu chuẩn' nếu null)", example = "Size L")
    private String sizeName;

    @Schema(description = "Ghi chú pha chế riêng", example = "Ít ngọt, nhiều đá")
    private String note;

    @Schema(description = "Danh sách topping chọn kèm cho ly này (chỉ áp dụng cho món lẻ)")
    private List<CartItemToppingRequest> toppings;

    @Schema(description = "Danh sách ID topping chọn kèm dạng rút gọn", example = "[1, 3]")
    private List<Integer> toppingIds;

    @Data
    @NoArgsConstructor
    @AllArgsConstructor
    @Schema(description = "Chi tiết 1 topping chọn kèm món")
    public static class CartItemToppingRequest {

        @Schema(description = "ID của topping", example = "1", requiredMode = Schema.RequiredMode.REQUIRED)
        private Integer toppingId;

        @Schema(description = "Số lượng topping trên 1 ly (mặc định 1)", example = "1")
        private Integer quantity;
    }
}