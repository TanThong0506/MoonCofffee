package danang_coffee_api.dto.request.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class VerifyResetOtpRequest extends ForgotPasswordRequest {
    @NotBlank(message = "Vui lòng nhập mã OTP.")
    @Pattern(regexp = "[0-9]{6}", message = "Mã OTP phải gồm đúng 6 chữ số.")
    private String otpCode;
}
