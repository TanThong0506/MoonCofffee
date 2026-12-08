package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.PermissionAssignRequest;
import danang_coffee_api.service.admin.AdminPermissionService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/permissions")
@RequiredArgsConstructor
@CrossOrigin("*")
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER')")
@Tag(name = "Admin - Quản lý Phân quyền", description = "API quản lý ma trận phân quyền theo Vai trò (Role) và từng Tài khoản (User)")
public class AdminPermissionController {

    private final AdminPermissionService permissionService;

    @GetMapping("/matrix")
    @Operation(summary = "Lấy ma trận phân quyền (danh sách vai trò, users kèm roleId/mandatoryPermissionIds và danh sách quyền)")
    public ResponseEntity<?> getMatrix() {
        return ResponseEntity.ok(permissionService.getPermissionMatrix());
    }

    @PutMapping("/users/{userId}")
    @Operation(summary = "Cập nhật quyền cho 1 tài khoản cụ thể (tự động bảo toàn các quyền bắt buộc is_mandatory = 1)")
    public ResponseEntity<?> updateUserPermissions(
            @PathVariable Long userId,
            @Valid @RequestBody PermissionAssignRequest request) {
        List<Long> appliedIds = permissionService.updateUserPermissions(userId, request);
        return ResponseEntity.ok(Map.of(
                "message", "Cập nhật quyền cho tài khoản thành công!",
                "userId", userId,
                "permissionIds", appliedIds
        ));
    }

    @PutMapping("/roles/{roleId}")
    @Operation(summary = "Cập nhật quyền mặc định cho 1 vai trò (tự động giữ nguyên quyền is_mandatory = 1 và đồng bộ sang users)")
    public ResponseEntity<?> updateRolePermissions(
            @PathVariable Long roleId,
            @RequestParam(defaultValue = "true") boolean syncUsers,
            @Valid @RequestBody PermissionAssignRequest request) {
        List<Long> appliedIds = permissionService.updateRolePermissions(roleId, request, syncUsers);
        return ResponseEntity.ok(Map.of(
                "message", "Cập nhật quyền theo vai trò thành công!",
                "roleId", roleId,
                "permissionIds", appliedIds
        ));
    }

    @PostMapping("/users/{userId}/reset")
    @Operation(summary = "Khôi phục quyền của tài khoản về đúng bộ quyền mặc định của vai trò hiện tại")
    public ResponseEntity<?> resetUserPermissions(@PathVariable Long userId) {
        List<Long> defaultIds = permissionService.resetUserPermissionsToRoleDefault(userId);
        return ResponseEntity.ok(Map.of(
                "message", "Đã khôi phục quyền về mặc định theo vai trò!",
                "userId", userId,
                "permissionIds", defaultIds
        ));
    }
}