package danang_coffee_api.controller.public_api;

import danang_coffee_api.dto.request.auth.UpdateProfileRequest;
import danang_coffee_api.dto.response.auth.UserProfileResponse;
import danang_coffee_api.service.public_api.ProfileService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/users")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "User - Profile & Me", description = "Các API quản lý tài khoản và thông tin cá nhân")
public class UserController {

    private final ProfileService profileService;

    // 🟢 Trích xuất email từ JWT Token đã đăng nhập
    private String getEmailFromAuth(Authentication authentication) {
        if (authentication == null 
                || !authentication.isAuthenticated() 
                || "anonymousUser".equalsIgnoreCase(authentication.getName())) {
            throw new SecurityException("Vui lòng đăng nhập để thực hiện thao tác này!");
        }
        return authentication.getName();
    }

    // 1. GET /api/v1/users/me -> Lấy profile người dùng hiện tại
    @Operation(summary = "Lấy thông tin tài khoản hiện tại")
    @GetMapping("/me")
    public ResponseEntity<?> getCurrentUser(Authentication authentication) {
        try {
            String email = getEmailFromAuth(authentication);
            return ResponseEntity.ok(profileService.getProfileByEmail(email));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // Cập nhật hồ sơ, mật khẩu hoặc ảnh đại diện.
    @Operation(summary = "Cập nhật thông tin cá nhân & Đổi mật khẩu")
    @PutMapping(value = "/profile", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> updateCurrentUser(Authentication authentication, @RequestBody UpdateProfileRequest request) {
        return saveProfile(authentication, request, null);
    }

    @PutMapping(value = "/profile", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> updateCurrentUserWithAvatar(Authentication authentication,
            @RequestPart("request") UpdateProfileRequest request,
            @RequestPart("avatarFile") MultipartFile avatarFile) {
        return saveProfile(authentication, request, avatarFile);
    }

    private ResponseEntity<?> saveProfile(Authentication authentication, UpdateProfileRequest request, MultipartFile avatarFile) {
        try {
            String email = getEmailFromAuth(authentication);
            UserProfileResponse updatedProfile = profileService.updateProfile(email, request, avatarFile);

            return ResponseEntity.ok(Map.of(
                    "message", "Cập nhật thông tin tài khoản thành công!",
                    "user", updatedProfile,
                    "url", updatedProfile.getAvatar() != null ? updatedProfile.getAvatar() : ""
            ));
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
