package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.ToppingAdminRequest;
import danang_coffee_api.dto.response.admin.ToppingAdminResponse;
import danang_coffee_api.service.admin.AdminToppingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/toppings")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Quản lý Topping (Toppings)", description = "APIs Thêm, Sửa, Bật/Tắt trạng thái, Xóa mềm và Khôi phục Topping")
public class AdminToppingController {

    private final AdminToppingService adminToppingService;

    @Operation(summary = "Lấy danh sách tất cả topping đang hoạt động")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TOPPING_VIEW')")
    public ResponseEntity<List<ToppingAdminResponse>> getAllToppings() {
        return ResponseEntity.ok(adminToppingService.getAllToppings());
    }

    @Operation(summary = "Xem thùng rác topping")
    @GetMapping("/trash")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TOPPING_VIEW')")
    public ResponseEntity<List<ToppingAdminResponse>> getDeletedToppings() {
        return ResponseEntity.ok(adminToppingService.getDeletedToppings());
    }

    @Operation(summary = "Thêm topping mới")
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TOPPING_CREATE')")
    public ResponseEntity<?> createTopping(
            @Valid @RequestPart("request") ToppingAdminRequest request,
            BindingResult bindingResult,
            @RequestPart(value = "imageFile", required = false) MultipartFile imageFile) {

        if (bindingResult.hasErrors()) {
            String errorMessage = bindingResult.getFieldError() != null
                    ? bindingResult.getFieldError().getDefaultMessage()
                    : "Dữ liệu không hợp lệ!";
            return ResponseEntity.badRequest().body(Map.of("error", errorMessage));
        }

        try {
            ToppingAdminResponse created = adminToppingService.createTopping(request, imageFile);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Sửa thông tin topping")
    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TOPPING_UPDATE')")
    public ResponseEntity<?> updateTopping(
            @PathVariable Integer id,
            @Valid @RequestPart("request") ToppingAdminRequest request,
            BindingResult bindingResult,
            @RequestPart(value = "imageFile", required = false) MultipartFile imageFile) {

        if (bindingResult.hasErrors()) {
            String errorMessage = bindingResult.getFieldError() != null
                    ? bindingResult.getFieldError().getDefaultMessage()
                    : "Dữ liệu không hợp lệ!";
            return ResponseEntity.badRequest().body(Map.of("error", errorMessage));
        }

        try {
            ToppingAdminResponse updated = adminToppingService.updateTopping(id, request, imageFile);
            return ResponseEntity.ok(updated);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Bật/Tắt nhanh trạng thái còn hàng của topping")
    @PatchMapping("/{id}/toggle-availability")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TOPPING_STATUS_TOGGLE')")
    public ResponseEntity<?> toggleAvailability(@PathVariable Integer id) {
        try {
            return ResponseEntity.ok(adminToppingService.toggleAvailability(id));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Xóa mềm topping (chuyển vào thùng rác)")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TOPPING_DELETE')")
    public ResponseEntity<?> deleteTopping(@PathVariable Integer id) {
        try {
            adminToppingService.softDeleteTopping(id);
            return ResponseEntity.ok(Map.of("message", "Đã chuyển topping vào thùng rác thành công!"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Khôi phục topping từ thùng rác")
    @PatchMapping("/{id}/restore")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TOPPING_DELETE')")
    public ResponseEntity<?> restoreTopping(@PathVariable Integer id) {
        try {
            adminToppingService.restoreTopping(id);
            return ResponseEntity.ok(Map.of("message", "Đã khôi phục topping thành công!"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Xóa vĩnh viễn topping")
    @DeleteMapping("/{id}/permanent")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TOPPING_DELETE')")
    public ResponseEntity<?> hardDeleteTopping(@PathVariable Integer id) {
        try {
            adminToppingService.hardDeleteTopping(id);
            return ResponseEntity.ok(Map.of("message", "Đã xóa vĩnh viễn topping khỏi hệ thống!"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}