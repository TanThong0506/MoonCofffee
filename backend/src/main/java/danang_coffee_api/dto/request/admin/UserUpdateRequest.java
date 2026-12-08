package danang_coffee_api.dto.request.admin;

import lombok.Data;
import java.math.BigDecimal;

@Data
public class UserUpdateRequest {
    private String fullName;
    private String phone;
    private Boolean isActive;
    private BigDecimal hourlyWage;
    
    // --- Các trường bị thiếu cần bổ sung ---
    private String avatar;         // Cần cho AdminUserService dòng 105
}
