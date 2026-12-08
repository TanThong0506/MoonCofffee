package danang_coffee_api.dto.response.staff;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CustomerLookupResponse {
    private Long id;
    private String fullName;
    private String email;
    private String phone;
    private String avatar;
    private String roleName;
    private String membershipRank;
    private BigDecimal totalSpent;
    private Boolean isRegistered;
    private Boolean isActive;
}