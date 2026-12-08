package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ToppingAdminResponse {
    private Integer id;
    private String name;
    private BigDecimal price;
    private String imageUrl;
    private Boolean isAvailable;
    private Boolean isVisible;
    private LocalDateTime createdAt;
    private LocalDateTime deletedAt;
    private Integer assignedProductCount; // Số món nước đang dùng topping này
}