package danang_coffee_api.dto.request.admin;

import lombok.Data;
import java.math.BigDecimal;

@Data
public class ProductSizeDTO {
    private String imageUrl;
    private Integer id;
    private String sizeName;
    private BigDecimal price;
    private Boolean isAvailable;
    private Integer imageUploadIndex;
}
