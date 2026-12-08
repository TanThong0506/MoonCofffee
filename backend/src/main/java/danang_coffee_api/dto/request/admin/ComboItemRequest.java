package danang_coffee_api.dto.request.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class ComboItemRequest {
    private Integer productId;
    private String sizeName; // Tùy chọn: S, M, L... nếu null sẽ lấy giá mặc định của sản phẩm
    private Integer quantity;
}