package danang_coffee_api.dto.request.auth;

import lombok.Data;

@Data
public class UpdateProfileRequest {
    private String fullName;
    private String phone;
    private String email;
    private String newPassword;
    private String currentPassword;
    private String avatar; // Thêm trường ảnh đại diện để Frontend gửi link lên
}