package danang_coffee_api.dto.request.admin;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ToppingAdminRequest {

    @NotBlank(message = "Tên topping không được để trống!")
    private String name;

    @NotNull(message = "Giá topping không được để trống!")
    @Min(value = 0, message = "Giá topping không được là số âm!")
    private BigDecimal price;

    private String imageUrl;

    private Boolean isAvailable;

    private Boolean isVisible;
}