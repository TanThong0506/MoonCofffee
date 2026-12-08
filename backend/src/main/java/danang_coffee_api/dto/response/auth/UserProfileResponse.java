package danang_coffee_api.dto.response.auth;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class UserProfileResponse {

    private Long id;
    private String email;
    private String fullName;
    private String phone;
    private String avatar;
    private String roleName;
    private List<String> permissions;

    // --- CÁC TRƯỜNG PHỤC VỤ HIỂN THỊ RANK & TÍCH ĐIỂM KHÁCH HÀNG ---
    private String membershipRank;
    private Long loyaltyPoints;
}
