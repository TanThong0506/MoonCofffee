package danang_coffee_api.dto.request.admin;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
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
public class ProductAdminRequest {

    @NotBlank(message = "Tên sản phẩm không được để trống!")
    private String name;

    @NotEmpty(message = "Vui lòng chọn ít nhất 1 danh mục!")
    private List<Integer> categoryIds;

    // Danh sách ID topping được phép gọi kèm món này (có thể rỗng hoặc null với món như Cà phê đen)
    private List<Integer> toppingIds;

    private String description;

    @NotNull(message = "Giá sản phẩm không được để trống!")
    @Min(value = 0, message = "Giá sản phẩm không được là số âm!")
    private BigDecimal price;

    private String imageUrl;

    @Min(value = 0, message = "Số lượng tồn kho không được là số âm!")
    private Integer stockQuantity;

    private Boolean isAvailable;

    // Danh sách size (Nếu món có size)
    private List<ProductSizeDTO> sizes;
}