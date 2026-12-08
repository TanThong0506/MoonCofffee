package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.UserCreateRequest;
import danang_coffee_api.dto.request.admin.UserUpdateRequest;
import danang_coffee_api.dto.response.admin.UserResponse;
import danang_coffee_api.service.admin.AdminUserService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/staff/users")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Staff & Admin - Quản lý Người dùng", description = "API quản lý Quản lý, Nhân viên & Khách hàng theo phân quyền từng vai trò.")
public class AdminUserController {

    private final AdminUserService adminUserService;

    @Operation(
        summary = "1. Lấy danh sách Người dùng (Có lọc)", 
        description = "📌 **Chức năng**: Lấy danh sách người dùng theo phạm vi quản lý của người gọi.\n" +
                      "- `ADMIN`: Xem tất cả.\n" +
                      "- `OWNER`: Xem Quản lý (`MANAGER`), Nhân viên và Khách hàng.\n" +
                      "- `MANAGER`: Xem Nhân viên và Khách hàng.\n" +
                      "- `BARISTA`, `CASHIER`, `WAITER`: Xem danh sách Khách hàng."
    )
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('USER_VIEW')")
    public ResponseEntity<List<UserResponse>> getUsers(
            @Parameter(description = "Lọc theo chức vụ (VD: MANAGER, CUSTOMER, BARISTA, CASHIER, WAITER)") @RequestParam(required = false) String roleName,
            @Parameter(description = "Lọc theo hạng thành viên (VD: BRONZE, GOLD, DIAMOND)") @RequestParam(required = false) String rank) {
        return ResponseEntity.ok(adminUserService.getUsers(roleName, rank));
    }

    @Operation(
        summary = "3. Tạo mới Tài khoản", 
        description = "📌 **Chức năng**: Thêm tài khoản mới và tự động cấp bộ quyền mặc định theo Role.\n" +
                      "- `ADMIN`: Tạo được bất kỳ vai trò nào.\n" +
                      "- `OWNER`: Tạo được Quản lý (`MANAGER`), Nhân viên và Khách hàng.\n" +
                      "- `MANAGER`: Tạo được Nhân viên và Khách hàng.\n" +
                      "- `BARISTA`, `CASHIER`, `WAITER`: Tạo được Khách hàng (`CUSTOMER`)."
    )
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('USER_CREATE')")
    public ResponseEntity<UserResponse> createUser(@Valid @RequestBody UserCreateRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminUserService.createUser(request));
    }

    @Operation(
        summary = "4. Cập nhật thông tin (Lưu Form Edit)", 
        description = "📌 **Chức năng**: Cập nhật thông tin tài khoản. Thao tác thay đổi trạng thái chặn (`isActive`) chỉ áp dụng cho `ADMIN`, `OWNER` hoặc tài khoản có quyền `USER_LOCK`."
    )
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('USER_UPDATE')")
    public ResponseEntity<UserResponse> updateUser(
            @PathVariable Long id,
            @Valid @RequestBody UserUpdateRequest request) {
        return ResponseEntity.ok(adminUserService.updateUser(id, request));
    }

    @Operation(
        summary = "5. Action Nhanh: Chặn / Mở khóa Tài khoản",
        description = "📌 **Chức năng**: Chặn (`isActive=false`) hoặc mở khóa (`isActive=true`) tài khoản. Mặc định dành cho `ADMIN` và `OWNER`."
    )
    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('USER_LOCK')")
    public ResponseEntity<UserResponse> updateUserStatus(
            @PathVariable Long id,
            @RequestParam boolean isActive) {
        return ResponseEntity.ok(adminUserService.updateUserStatus(id, isActive));
    }

    @Operation(
        summary = "6. Action Nhanh: Giao / Đổi Vai Trò", 
        description = "📌 **Chức năng**: Thay đổi vai trò tài khoản theo cấp bậc:\n" +
                      "- `ADMIN`: Giao được mọi vai trò.\n" +
                      "- `OWNER`: Giao được `MANAGER`, `BARISTA`, `CASHIER`, `WAITER`, `CUSTOMER`.\n" +
                      "- `MANAGER`: Phân loại nhân viên giữa `BARISTA`, `CASHIER`, `WAITER`."
    )
    @PatchMapping("/{id}/role")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('USER_ROLE_CHANGE')")
    public ResponseEntity<UserResponse> changeUserRole(
            @PathVariable Long id,
            @Parameter(description = "Vai trò mới (VD: ADMIN, OWNER, MANAGER, BARISTA, CASHIER, WAITER, CUSTOMER)") @RequestParam String roleName) {
        return ResponseEntity.ok(adminUserService.changeUserRole(id, roleName));
    }

    @Operation(
        summary = "8. Xóa Người dùng", 
        description = "📌 **Chức năng**: Xóa vĩnh viễn tài khoản trong phạm vi được phép quản lý."
    )
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('USER_DELETE')")
    public ResponseEntity<String> deleteUser(@PathVariable Long id) {
        adminUserService.deleteUser(id);
        return ResponseEntity.ok("Xóa người dùng thành công!");
    }
}
