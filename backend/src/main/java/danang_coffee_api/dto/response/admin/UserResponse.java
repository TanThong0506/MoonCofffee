package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class UserResponse {
    private Long id;
    private String email;
    private String fullName;
    private String phone;
    private String avatar;           // 🟢 Để hiện ảnh Cloudinary
    private String roleName;
    private Boolean isActive;
    private LocalDateTime createdAt;
    private BigDecimal hourlyWage;   // 🟢 Lương giờ nhân viên
    private BigDecimal monthlySalary; // 🟢 Lương tháng nhân viên
    private String membershipRank;   // 🟢 Hạng khách hàng (BRONZE, SILVER, GOLD, DIAMOND)
    private Long loyaltyPoints;
}
