package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.request.auth.UpdateProfileRequest;
import danang_coffee_api.dto.response.auth.UserProfileResponse;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.MembershipService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class ProfileService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final CloudinaryService cloudinaryService;
    private final MembershipService membership;

    // MAPPER CHUẨN TỪ ENTITY USER SANG UserProfileResponse
    private UserProfileResponse mapToUserProfileResponse(User user) {
        String roleName = "CUSTOMER";
        if (user.getRole() != null && user.getRole().getRoleName() != null) {
            roleName = user.getRole().getRoleName();
        }
        boolean customer = "CUSTOMER".equalsIgnoreCase(roleName.trim()) || "USER".equalsIgnoreCase(roleName.trim());

        return UserProfileResponse.builder()
                .id(user.getId())
                .email(user.getEmail())
                .fullName(user.getFullName())
                .phone(user.getPhone())
                .avatar(user.getAvatar())
                .roleName(roleName)
                .permissions(user.getAuthorities().stream()
                        .map(GrantedAuthority::getAuthority)
                        .filter(authority -> !authority.startsWith("ROLE_"))
                        .sorted()
                        .toList())
                .membershipRank(customer ? membership.rankFor(user) : null)
                .loyaltyPoints(customer ? MembershipService.points(user.getTotalSpent()) : null)
                .build();
    }

    // 1. Lấy thông tin profile
    @Transactional(readOnly = true)
    public UserProfileResponse getProfileByEmail(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Tài khoản người dùng không tồn tại!"));
        return mapToUserProfileResponse(user);
    }

    // 2. Cập nhật thông tin (overload nhận JSON UpdateProfileRequest)
    @Transactional
    public UserProfileResponse updateProfile(String currentEmail, UpdateProfileRequest request) {
        return updateProfile(currentEmail, request, null);
    }

    // 3. Cập nhật thông tin, đổi mật khẩu & xử lý ảnh qua Cloudinary
    @Transactional
    public UserProfileResponse updateProfile(String currentEmail, UpdateProfileRequest request, MultipartFile avatarFile) {
        User user = userRepository.findByEmail(currentEmail)
                .orElseThrow(() -> new RuntimeException("Tài khoản người dùng không tồn tại!"));

        // Cập nhật thông tin cơ bản
        if (request.getFullName() != null && !request.getFullName().isBlank()) {
            user.setFullName(request.getFullName().trim());
        }
        if (request.getPhone() != null) {
            user.setPhone(request.getPhone().trim());
        }

        // Đổi email (nếu có yêu cầu)
        if (request.getEmail() != null && !request.getEmail().isBlank() && !request.getEmail().equalsIgnoreCase(currentEmail)) {
            if (userRepository.existsByEmail(request.getEmail())) {
                throw new RuntimeException("Email mới này đã được sử dụng bởi tài khoản khác!");
            }
            user.setEmail(request.getEmail().trim());
        }

        // Đổi mật khẩu (nếu có yêu cầu)
        if (request.getNewPassword() != null && !request.getNewPassword().isBlank()) {
            if (request.getCurrentPassword() == null || request.getCurrentPassword().isBlank()) {
                throw new RuntimeException("Vui lòng nhập mật khẩu hiện tại để xác thực đổi mật khẩu!");
            }
            if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPassword())) {
                throw new RuntimeException("Mật khẩu hiện tại không chính xác!");
            }
            if (request.getNewPassword().length() < 6) {
                throw new RuntimeException("Mật khẩu mới phải có tối thiểu 6 ký tự!");
            }
            user.setPassword(passwordEncoder.encode(request.getNewPassword()));
        }

        // Xử lý đẩy file ảnh lên Cloudinary
        if (avatarFile != null && !avatarFile.isEmpty()) {
            try {
                String cloudinaryUrl = cloudinaryService.uploadImage(avatarFile, "avatars");
                user.setAvatar(cloudinaryUrl);
            } catch (Exception e) {
                throw new RuntimeException("Lỗi upload avatar lên Cloudinary: " + e.getMessage(), e);
            }
        } else if (request.getAvatar() != null) {
            user.setAvatar(request.getAvatar().trim());
        }

        User savedUser = userRepository.save(user);
        return mapToUserProfileResponse(savedUser);
    }

}
