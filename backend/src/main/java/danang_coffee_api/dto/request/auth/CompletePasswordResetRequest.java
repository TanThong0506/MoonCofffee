package danang_coffee_api.dto.request.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class CompletePasswordResetRequest extends ForgotPasswordRequest {
    @NotBlank(message = "Vui lòng xác minh lại mã OTP.")
    @Pattern(regexp = "[a-f0-9]{64}", message = "Vui lòng xác minh lại mã OTP.")
    private String resetToken;

    @NotBlank(message = "Vui lòng nhập mật khẩu mới.")
    @Size(min = 6, message = "Mật khẩu mới phải có ít nhất 6 ký tự.")
    private String newPassword;
}
