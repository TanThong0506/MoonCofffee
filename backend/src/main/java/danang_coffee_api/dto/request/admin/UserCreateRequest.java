package danang_coffee_api.dto.request.admin;

import lombok.Data;
import java.math.BigDecimal;

@Data
public class UserCreateRequest {
    private String fullName;
    private String email;
    private String password;
    private String phone;
    private String avatar;
    
    // Khóa ngoại xác định vai trò (OWNER, MANAGER, BARISTA, WAITER, CASHIER, CUSTOMER...)
    private Integer roleId;
    
    // Dành riêng cho Nhân viên / Quản lý / Thu ngân
    private BigDecimal hourlyWage;
    
    // Dành riêng cho Khách hàng (BRONZE, SILVER, GOLD, DIAMOND...)
}
