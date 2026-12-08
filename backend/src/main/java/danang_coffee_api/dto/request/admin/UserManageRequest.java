package danang_coffee_api.dto.request.admin;

import lombok.Data;
import java.math.BigDecimal;

@Data
public class UserManageRequest {
    private String fullName;
    private String email;
    private String password;
    private String phone;
    private Integer roleId;       // 1: Admin, 2: Quản lý, 3: Nhân viên, 4: Khách hàng...
    private BigDecimal hourlyWage; // Chỉ dùng cho nhân viên
    
    private String avatar;
    private Boolean isActive;
}
