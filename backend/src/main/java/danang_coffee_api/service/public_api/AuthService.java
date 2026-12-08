package danang_coffee_api.service.public_api;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.dto.request.public_api.RegisterRequest;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.exception.AuthOperationException;
import danang_coffee_api.repository.RoleRepository;
import danang_coffee_api.repository.RolePermissionRepository;
import danang_coffee_api.entity.RolePermission;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.TemporaryStateStore;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.util.HexFormat;
import java.util.stream.Collectors;

@Service
@Slf4j
public class AuthService {
    private static final SecureRandom OTP_RANDOM = new SecureRandom();
    private static final int OTP_ATTEMPT_LIMIT = 5;
    private static final Duration OTP_TTL = Duration.ofMinutes(10);
    private static final Duration RESET_TOKEN_TTL = Duration.ofMinutes(5);

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private TemporaryStateStore temporaryState;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private RoleRepository roleRepository; // Bổ sung để cấp quyền khi Đăng ký

    @Autowired
    private RolePermissionRepository rolePermissionRepository;

    @Autowired
    private EmailService emailService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    // ==========================================
    // 1. ĐĂNG KÝ TÀI KHOẢN (REGISTER)
    // ==========================================
    @Transactional
    public String registerUser(RegisterRequest request) {
        validatePasswordLength(request.getPassword(), "password");
        // Kiểm tra Email và Số điện thoại đã tồn tại chưa
        if (userRepository.existsByEmail(request.getEmail())) {
            throw new AuthOperationException(HttpStatus.CONFLICT, "email", "Email này đã được đăng ký.");
        }
        if (userRepository.existsByPhone(request.getPhone())) {
            throw new AuthOperationException(HttpStatus.CONFLICT, "phone", "Số điện thoại này đã được đăng ký.");
        }

        // Lấy quyền CUSTOMER mặc định từ DB (Anh nhớ đảm bảo trong CSDL bảng roles có dòng role_name = 'CUSTOMER' nhé)
        Role customerRole = roleRepository.findByRoleName("CUSTOMER")
                .orElseThrow(() -> new AuthOperationException(HttpStatus.INTERNAL_SERVER_ERROR, null,
                        "Hệ thống chưa thể tạo tài khoản. Vui lòng thử lại sau."));

        // Tạo User mới và Mã hóa mật khẩu
        User newUser = new User();
        newUser.setFullName(request.getFullName());
        newUser.setPhone(request.getPhone());
        newUser.setEmail(request.getEmail());
        newUser.setPassword(passwordEncoder.encode(request.getPassword())); // Mã hóa Bcrypt
        newUser.setRole(customerRole);
        newUser.setPermissions(rolePermissionRepository.findByIdRoleIdAndIsEnabledTrue(customerRole.getId())
                .stream().map(RolePermission::getPermission).collect(Collectors.toSet()));
        newUser.setIsRegistered(true);

        userRepository.save(newUser);

        return "Đăng ký tài khoản thành công!";
    }

    public OtpDelivery generateAndSendOtp(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AuthOperationException(HttpStatus.BAD_REQUEST, "email", "Email này chưa được đăng ký."));

        String key = resetKey(user);
        String code = String.format(java.util.Locale.ROOT, "%06d", OTP_RANDOM.nextInt(1_000_000));
        String state = encode(new ResetState(passwordEncoder.encode(code), null, 0));
        long started = System.nanoTime();
        temporaryState.put(key, state, OTP_TTL);

        try {
            emailService.sendOtpEmail(user.getEmail(), code, OTP_TTL.toMinutes());
        } catch (RuntimeException error) {
            log.warn("Unable to send password reset email ({})", error.getClass().getSimpleName());
            try {
                temporaryState.replace(key, state, null, null);
            } catch (RuntimeException cleanupError) {
                log.warn("Unable to clear the failed OTP delivery ({})", cleanupError.getClass().getSimpleName());
            }
            throw new AuthOperationException(HttpStatus.SERVICE_UNAVAILABLE, null,
                    "Chưa gửi được mã OTP. Vui lòng thử lại sau.");
        }

        long elapsedMs = Duration.ofNanos(System.nanoTime() - started).toMillis();
        return new OtpDelivery("Mã OTP đã được gửi đến email của bạn!", Math.max(0, OTP_TTL.toMillis() - elapsedMs));
    }

    public record OtpDelivery(String message, long expiresInMs) {}

    @Transactional
    public String resetPassword(String email, String otpCode, String newPassword) {
        validatePasswordLength(newPassword, "newPassword");
        User user = userRepository.findByEmail(email).orElseThrow(this::invalidOtp);
        acceptOtp(resetKey(user), otpCode, null);
        return updatePassword(user, newPassword);
    }

    public String verifyResetOtp(String email, String otpCode) {
        User user = userRepository.findByEmail(email).orElseThrow(this::invalidOtp);
        byte[] bytes = new byte[32];
        OTP_RANDOM.nextBytes(bytes);
        String token = HexFormat.of().formatHex(bytes);
        String verified = encode(new ResetState(null, resetTokenHash(token), 0));
        acceptOtp(resetKey(user), otpCode, verified);
        return token;
    }

    @Transactional
    public String completePasswordReset(String email, String token, String newPassword) {
        validatePasswordLength(newPassword, "newPassword");
        User user = userRepository.findByEmail(email).orElseThrow(this::invalidResetToken);
        String key = resetKey(user);
        String current = temporaryState.get(key);
        if (current == null || !resetTokenHash(token).equals(decode(current).tokenHash())
                || !temporaryState.replace(key, current, null, null)) {
            throw invalidResetToken();
        }
        return updatePassword(user, newPassword);
    }

    private void acceptOtp(String key, String code, String verified) {
        String current = temporaryState.get(key);
        if (current == null) throw invalidOtp();
        ResetState state = decode(current);
        if (state.otpHash() == null) throw invalidOtp();
        checkOtpAttempts(state);
        boolean valid = passwordEncoder.matches(code, state.otpHash());

        while (true) {
            String replacement = valid ? verified : encode(new ResetState(state.otpHash(), null, state.failures() + 1));
            Duration ttl = valid && verified != null ? RESET_TOKEN_TTL : null;
            if (temporaryState.replace(key, current, replacement, ttl)) {
                if (!valid) throw invalidOtp();
                return;
            }

            current = temporaryState.get(key);
            if (current == null) throw invalidOtp();
            ResetState updated = decode(current);
            if (!state.otpHash().equals(updated.otpHash())) throw invalidOtp();
            checkOtpAttempts(updated);
            state = updated;
        }
    }

    private void checkOtpAttempts(ResetState state) {
        if (state.failures() >= OTP_ATTEMPT_LIMIT) {
            throw new AuthOperationException(HttpStatus.BAD_REQUEST, "otpCode",
                    "Bạn đã nhập sai quá nhiều lần. Vui lòng yêu cầu mã OTP mới.");
        }
    }

    private String updatePassword(User user, String newPassword) {
        user.setPassword(passwordEncoder.encode(newPassword));
        userRepository.save(user);
        return "Khôi phục mật khẩu thành công! Hãy đăng nhập lại.";
    }

    private String resetKey(User user) {
        return "reset:" + user.getId();
    }

    private AuthOperationException invalidOtp() {
        return new AuthOperationException(HttpStatus.BAD_REQUEST, "otpCode", "Mã OTP không đúng hoặc đã hết hạn.");
    }

    private AuthOperationException invalidResetToken() {
        return new AuthOperationException(HttpStatus.BAD_REQUEST, "resetToken",
                "Phiên đặt lại mật khẩu đã hết hạn hoặc đã được sử dụng. Vui lòng yêu cầu mã OTP mới.");
    }

    private String encode(ResetState state) {
        try {
            return mapper.writeValueAsString(state);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Không thể chuẩn bị phiên đặt lại mật khẩu.", error);
        }
    }

    private ResetState decode(String stored) {
        try {
            return mapper.readValue(stored, ResetState.class);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Phiên đặt lại mật khẩu không hợp lệ. Vui lòng yêu cầu mã OTP mới.", error);
        }
    }

    private record ResetState(String otpHash, String tokenHash, int failures) {}

    private String resetTokenHash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 is unavailable", e);
        }
    }

    private void validatePasswordLength(String password, String field) {
        if (password.getBytes(StandardCharsets.UTF_8).length > 72) {
            throw new AuthOperationException(HttpStatus.BAD_REQUEST, field, "Mật khẩu quá dài. Vui lòng dùng mật khẩu ngắn hơn.");
        }
    }
}
