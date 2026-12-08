package danang_coffee_api.dto.response.staff;

import io.swagger.v3.oas.annotations.media.Schema;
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
@Schema(description = "Thông tin Món, Topping hoặc Combo để Pha chế xem và bật/tắt hoạt động")
public class BaristaMenuItemResponse {

    @Schema(description = "ID món, topping hoặc combo", example = "5")
    private Integer id;

    @Schema(description = "Loại mục (PRODUCT, TOPPING hoặc COMBO)", example = "PRODUCT")
    private String itemType;

    @Schema(description = "Tên món, topping hoặc combo", example = "Cà phê muối")
    private String name;

    @Schema(description = "Danh mục (đối với món) hoặc mô tả thành phần (đối với combo)", example = "Cà phê")
    private String categoryName;

    @Schema(description = "Các kích cỡ hiện có (đối với món) hoặc danh sách món gồm trong combo", example = "Size M, Size L")
    private String sizes;

    @Builder.Default
    @Schema(description = "Danh sách món thành phần (chỉ có khi itemType = COMBO)")
    private List<BaristaComboSubItemResponse> comboItems = new ArrayList<>();

    @Schema(description = "Ảnh đại diện", example = "https://...")
    private String imageUrl;

    @Schema(description = "Trạng thái đang hoạt động / còn hàng (true = Bật, false = Tắt/Hết hàng)", example = "true")
    private Boolean isAvailable;

    @Schema(description = "Trạng thái hiển thị trên menu", example = "true")
    private Boolean isVisible;
}