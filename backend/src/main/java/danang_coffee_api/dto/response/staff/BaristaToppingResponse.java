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
@Schema(description = "Thông tin topping đi kèm món cho Pha chế (không hiển thị giá)")
public class BaristaToppingResponse {

    @Schema(description = "ID topping", example = "2")
    private Integer toppingId;

    @Schema(description = "Tên topping", example = "Trân châu đen")
    private String toppingName;

    @Schema(description = "Số lượng topping", example = "1")
    private Integer quantity;
}