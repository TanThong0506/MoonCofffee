package danang_coffee_api.dto.request.public_api;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductSizeDTO {

    private Integer id;
    private String sizeName;
    private BigDecimal price;
    private Boolean isAvailable;
    private String imageUrl;
}