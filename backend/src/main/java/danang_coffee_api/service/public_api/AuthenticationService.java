package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.request.auth.AuthRequest;
import danang_coffee_api.dto.response.auth.AuthResponse;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.LoginPortal;
import danang_coffee_api.exception.LoginPortalMismatchException;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.security.CustomUserDetails;
import danang_coffee_api.security.JwtService;
import danang_coffee_api.service.ManagementActivityNotifications;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.DisabledException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import java.util.Map;

@Service
@RequiredArgsConstructor
public class AuthenticationService {

    private final UserRepository userRepository;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final ManagementActivityNotifications managementActivity;

    public AuthResponse authenticate(AuthRequest request, LoginPortal portal) {
        // 1. Kiểm tra Email từ Database trước
        User user = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new UsernameNotFoundException("Email này chưa được đăng ký."));
        if (!user.isEnabled()) {
            throw new DisabledException("Tài khoản của bạn đã bị khóa.");
        }
        authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(
                request.getEmail(), request.getPassword()));

        String roleName = user.getRole() == null ? null : user.getRole().getRoleName();
        if (!portal.allows(roleName)) {
            throw new LoginPortalMismatchException(portal);
        }

        // 3. Khởi tạo CustomUserDetails và sinh JWT Token
        CustomUserDetails customUserDetails = new CustomUserDetails(user);
        String jwtToken = jwtService.generateToken(Map.of("role", roleName), customUserDetails);

        if (portal == LoginPortal.CUSTOMER) {
            managementActivity.publish("CUSTOMER_SIGNED_IN", null, "Khách hàng vừa đăng nhập.");
        }

        // 4. Trả về kết quả kèm Token
        return AuthResponse.builder()
                .token(jwtToken)
                .role(roleName)
                .fullName(user.getFullName())
                .avatar(user.getAvatar())
                .build();
    }
}
