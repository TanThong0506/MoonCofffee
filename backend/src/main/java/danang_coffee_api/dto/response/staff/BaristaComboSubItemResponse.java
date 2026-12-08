package danang_coffee_api.dto.response.staff;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Thông tin từng món thành phần bên trong một Combo")
public class BaristaComboSubItemResponse {

    @Schema(description = "ID dòng cấu hình trong bảng combo_items", example = "12")
    private Integer comboItemId;

    @Schema(description = "ID sản phẩm thành phần", example = "5")
    private Integer productId;

    @Schema(description = "Tên món thành phần", example = "Cà phê muối")
    private String productName;

    @Schema(description = "Kích cỡ món trong combo", example = "Size L")
    private String sizeName;

    @Schema(description = "Số lượng định mức trong 1 combo", example = "1")
    private Integer unitQuantity;

    @Schema(description = "Tổng số lượng cần pha chế (unitQuantity * số lượng combo khách đặt)", example = "2")
    private Integer quantity;

    @Schema(description = "Ảnh minh họa món", example = "https://...")
    private String imageUrl;

    @Schema(description = "Món con này trong combo đã làm xong chưa", example = "false")
    private Boolean isCompleted;

    @Schema(description = "Trạng thái hiện tại của món con (PENDING, PREPARING, COMPLETED)", example = "PREPARING")
    private String status;
}