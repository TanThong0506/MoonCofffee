package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.CategoryAdminRequest;
import danang_coffee_api.dto.response.admin.CategoryAdminResponse;
import danang_coffee_api.service.admin.AdminCategoryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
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
@RequestMapping("/api/v1/admin/categories")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Quản lý Danh mục (Categories)", description = "APIs Xem, Thêm, Sửa, Xóa danh mục sản phẩm")
public class AdminCategoryController {

    private final AdminCategoryService adminCategoryService;

    @Operation(summary = "Lấy danh sách tất cả danh mục sản phẩm")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CATEGORY_VIEW')")
    public ResponseEntity<List<CategoryAdminResponse>> getAllCategories() {
        return ResponseEntity.ok(adminCategoryService.getAllCategories());
    }

    @Operation(summary = "Thêm danh mục sản phẩm mới")
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CATEGORY_CREATE')")
    public ResponseEntity<?> createCategory(
            @Valid @RequestPart("request") CategoryAdminRequest request,
            BindingResult bindingResult,
            @RequestPart(value = "imageFile", required = false) MultipartFile imageFile) {

        if (bindingResult.hasErrors()) {
            String errorMessage = bindingResult.getFieldError() != null
                    ? bindingResult.getFieldError().getDefaultMessage()
                    : "Dữ liệu không hợp lệ!";
            return ResponseEntity.badRequest().body(Map.of("error", errorMessage));
        }

        try {
            CategoryAdminResponse created = adminCategoryService.createCategory(request, imageFile);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Cập nhật thông tin danh mục sản phẩm")
    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CATEGORY_UPDATE')")
    public ResponseEntity<?> updateCategory(
            @PathVariable Integer id,
            @Valid @RequestPart("request") CategoryAdminRequest request,
            BindingResult bindingResult,
            @RequestPart(value = "imageFile", required = false) MultipartFile imageFile) {

        if (bindingResult.hasErrors()) {
            String errorMessage = bindingResult.getFieldError() != null
                    ? bindingResult.getFieldError().getDefaultMessage()
                    : "Dữ liệu không hợp lệ!";
            return ResponseEntity.badRequest().body(Map.of("error", errorMessage));
        }

        try {
            CategoryAdminResponse updated = adminCategoryService.updateCategory(id, request, imageFile);
            return ResponseEntity.ok(updated);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Xóa danh mục sản phẩm")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CATEGORY_DELETE')")
    public ResponseEntity<?> deleteCategory(@PathVariable Integer id) {
        try {
            adminCategoryService.deleteCategory(id);
            return ResponseEntity.ok(Map.of("message", "Đã xóa danh mục thành công!"));
        } catch (DataIntegrityViolationException e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Danh mục này đang có sản phẩm liên kết, không thể xóa!"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}