package danang_coffee_api.controller.public_api;

import danang_coffee_api.dto.request.auth.AuthRequest;
import danang_coffee_api.enums.LoginPortal;
import danang_coffee_api.dto.request.auth.CompletePasswordResetRequest;
import danang_coffee_api.dto.request.auth.ForgotPasswordRequest;
import danang_coffee_api.dto.request.auth.ResetPasswordRequest;
import danang_coffee_api.dto.request.auth.VerifyResetOtpRequest;
import danang_coffee_api.dto.request.public_api.RegisterRequest;
import danang_coffee_api.exception.AuthOperationException;
import danang_coffee_api.service.public_api.AuthService;
import danang_coffee_api.service.public_api.AuthenticationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.LockedException;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
@CrossOrigin("*") 
@Tag(name = "Public - Xác thực & Bảo mật (Auth)", description = "Các API Đăng nhập, Quên mật khẩu và Đặt lại mật khẩu (Tất cả API này KHÔNG yêu cầu gắn Token)")
public class AuthController {

    private final AuthenticationService authenticationService;
    private final AuthService authService; 
    @Operation(summary = "Đăng nhập khách hàng")
    @PostMapping("/cutomerlogin")
    public ResponseEntity<?> authenticateCustomer(@Valid @RequestBody AuthRequest request) {
        return ResponseEntity.ok(authenticationService.authenticate(request, LoginPortal.CUSTOMER));
    }

    @Operation(summary = "Đăng nhập phục vụ, pha chế và thu ngân")
    @PostMapping("/stafflogin")
    public ResponseEntity<?> authenticateStaff(@Valid @RequestBody AuthRequest request) {
        return ResponseEntity.ok(authenticationService.authenticate(request, LoginPortal.STAFF));
    }

    @Operation(summary = "Đăng nhập quản lý, chủ quán và admin")
    @PostMapping("/managerlogin")
    public ResponseEntity<?> authenticateManagement(@Valid @RequestBody AuthRequest request) {
        return ResponseEntity.ok(authenticationService.authenticate(request, LoginPortal.MANAGEMENT));
    }

    @Operation(summary = "Đăng ký tài khoản khách hàng")
    @PostMapping("/register")
    public ResponseEntity<?> register(@Valid @RequestBody RegisterRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("message", authService.registerUser(request)));
    }

    @Operation(summary = "Quên mật khẩu (Gửi mã OTP)", description = "Nhập email của tài khoản đã đăng ký. Hệ thống sẽ tạo mã OTP 6 số ngẫu nhiên và gửi thẳng vào hộp thư email đó.")
    @PostMapping("/forgot-password")
    public ResponseEntity<?> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request,
                                            @RequestParam(defaultValue = "false") boolean includeExpiry) {
        var delivery = authService.generateAndSendOtp(request.getEmail());
        var response = ResponseEntity.ok().cacheControl(CacheControl.noStore());
        if (includeExpiry) return response.body(delivery);
        return response.contentType(new MediaType(MediaType.TEXT_PLAIN, StandardCharsets.UTF_8)).body(delivery.message());
    }

    @Operation(summary = "Đặt lại mật khẩu mới", description = "Người dùng nhập Email, mã OTP vừa nhận được và Mật khẩu mới để thiết lập lại mật khẩu.")
    @PostMapping("/reset-password")
    public ResponseEntity<String> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
        return ResponseEntity.ok(authService.resetPassword(request.getEmail(), request.getOtpCode(), request.getNewPassword()));
    }

    @PostMapping("/reset-password/verify-otp")
    public ResponseEntity<Map<String, String>> verifyResetOtp(@Valid @RequestBody VerifyResetOtpRequest request) {
        String token = authService.verifyResetOtp(request.getEmail(), request.getOtpCode());
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("resetToken", token));
    }

    @PostMapping("/reset-password/complete")
    public ResponseEntity<String> completePasswordReset(@Valid @RequestBody CompletePasswordResetRequest request) {
        return ResponseEntity.ok(authService.completePasswordReset(request.getEmail(), request.getResetToken(), request.getNewPassword()));
    }

    @ExceptionHandler(AuthOperationException.class)
    public ResponseEntity<?> handleAuthOperation(AuthOperationException error) {
        return errorResponse(error.getStatus(), error.getField(), error.getMessage());
    }

    @ExceptionHandler(UsernameNotFoundException.class)
    public ResponseEntity<?> handleUnknownEmail() {
        return errorResponse(HttpStatus.UNAUTHORIZED, "email", "Email này chưa được đăng ký.");
    }

    @ExceptionHandler(BadCredentialsException.class)
    public ResponseEntity<?> handleBadCredentials() {
        return errorResponse(HttpStatus.UNAUTHORIZED, "password", "Mật khẩu không chính xác.");
    }

    @ExceptionHandler({DisabledException.class, LockedException.class})
    public ResponseEntity<?> handleLockedAccount() {
        return errorResponse(HttpStatus.FORBIDDEN, null, "Tài khoản của bạn đã bị khóa.");
    }

    private ResponseEntity<?> errorResponse(HttpStatus status, String field, String message) {
        return ResponseEntity.status(status).body(Map.of(
                "status", "ERROR", "message", message,
                "fieldErrors", field == null ? Map.of() : Map.of(field, message)));
    }
}
