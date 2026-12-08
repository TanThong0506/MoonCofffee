package danang_coffee_api.controller.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.dto.request.admin.ComboRequest;
import danang_coffee_api.dto.response.admin.ComboResponse;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.admin.AdminComboService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/combos")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Combo", description = "Quản lý Combo sản phẩm sale, upload ảnh Cloudinary & cấu hình áp dụng Voucher")
public class AdminComboController {

    private final AdminComboService adminComboService;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;

    private Long getRequesterId(Authentication authentication) {
        if (authentication == null
                || !authentication.isAuthenticated()
                || "anonymousUser".equalsIgnoreCase(authentication.getName())) {
            throw new SecurityException("Vui lòng đăng nhập tài khoản Admin/Manager!");
        }
        String email = authentication.getName();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Tài khoản '" + email + "' không tồn tại trên hệ thống!"));
        return user.getId();
    }

    @Operation(summary = "Lấy danh sách tất cả Combo")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COMBO_VIEW')")
    public ResponseEntity<List<ComboResponse>> getAllCombos(Authentication authentication) {
        Long requesterId = getRequesterId(authentication);
        return ResponseEntity.ok(adminComboService.getAllCombos(requesterId));
    }

    @Operation(summary = "Tạo mới Combo sản phẩm sale (JSON)")
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COMBO_CREATE')")
    public ResponseEntity<ComboResponse> createComboJson(
            Authentication authentication,
            @RequestBody ComboRequest request) {
        Long requesterId = getRequesterId(authentication);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminComboService.createCombo(requesterId, request, null));
    }

    @Operation(summary = "Tạo mới Combo sản phẩm sale kèm upload ảnh lên Cloudinary (Multipart)")
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COMBO_CREATE')")
    public ResponseEntity<ComboResponse> createComboMultipart(
            Authentication authentication,
            @RequestPart("data") String dataJson,
            @RequestPart(value = "image", required = false) MultipartFile image,
            @RequestPart(value = "file", required = false) MultipartFile file) throws Exception {
        Long requesterId = getRequesterId(authentication);
        ComboRequest request = objectMapper.readValue(dataJson, ComboRequest.class);
        MultipartFile targetFile = (image != null && !image.isEmpty()) ? image : file;
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(adminComboService.createCombo(requesterId, request, targetFile));
    }

    @Operation(summary = "Cập nhật Combo (JSON)")
    @PutMapping(value = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COMBO_UPDATE')")
    public ResponseEntity<ComboResponse> updateComboJson(
            Authentication authentication,
            @PathVariable Integer id,
            @RequestBody ComboRequest request) {
        Long requesterId = getRequesterId(authentication);
        return ResponseEntity.ok(adminComboService.updateCombo(requesterId, id, request, null));
    }

    @Operation(summary = "Cập nhật Combo kèm upload ảnh mới lên Cloudinary (Multipart)")
    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COMBO_UPDATE')")
    public ResponseEntity<ComboResponse> updateComboMultipart(
            Authentication authentication,
            @PathVariable Integer id,
            @RequestPart("data") String dataJson,
            @RequestPart(value = "image", required = false) MultipartFile image,
            @RequestPart(value = "file", required = false) MultipartFile file) throws Exception {
        Long requesterId = getRequesterId(authentication);
        ComboRequest request = objectMapper.readValue(dataJson, ComboRequest.class);
        MultipartFile targetFile = (image != null && !image.isEmpty()) ? image : file;
        return ResponseEntity.ok(adminComboService.updateCombo(requesterId, id, request, targetFile));
    }

    @Operation(summary = "Bật/tắt nhanh cho phép áp mã Voucher trên Combo")
    @PatchMapping("/{id}/toggle-voucher")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COMBO_VOUCHER_TOGGLE')")
    public ResponseEntity<ComboResponse> toggleAllowVoucher(
            Authentication authentication,
            @PathVariable Integer id) {
        Long requesterId = getRequesterId(authentication);
        return ResponseEntity.ok(adminComboService.toggleAllowVoucher(requesterId, id));
    }

    @Operation(summary = "Xóa Combo")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('COMBO_DELETE')")
    public ResponseEntity<Map<String, String>> deleteCombo(
            Authentication authentication,
            @PathVariable Integer id) {
        Long requesterId = getRequesterId(authentication);
        adminComboService.deleteCombo(requesterId, id);
        return ResponseEntity.ok(Map.of("message", "Xóa Combo thành công!"));
    }
}