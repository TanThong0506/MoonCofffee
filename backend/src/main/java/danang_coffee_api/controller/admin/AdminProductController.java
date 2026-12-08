package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.ProductAdminRequest;
import danang_coffee_api.dto.response.admin.ProductAdminDetailResponse;
import danang_coffee_api.dto.response.admin.ProductRankingEntry;
import danang_coffee_api.service.admin.AdminProductService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

import static danang_coffee_api.service.admin.AdminPermissionService.BARISTA_STOCK_PERMISSION;

@RestController
@RequestMapping("/api/v1/admin/products")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Quản lý Sản phẩm (Products)", description = "APIs Thêm, Sửa, Xóa mềm, Khôi phục và Xóa vĩnh viễn sản phẩm")
public class AdminProductController {

    private final AdminProductService adminProductService;

    public record StockRequest(
            @NotNull(message = "Vui lòng nhập số lượng tồn kho.")
            @Min(value = 0, message = "Số lượng tồn kho không được là số âm.") Integer stockQuantity,
            @Min(value = 0, message = "Tồn kho trước khi sửa không hợp lệ.") Integer expectedStockQuantity) {}

    @Operation(summary = "Cập nhật số lượng tồn kho của sản phẩm")
    @PatchMapping("/{id}/stock")
    @PreAuthorize("hasRole('ADMIN') or (hasRole('BARISTA') and hasAuthority('" + BARISTA_STOCK_PERMISSION
            + "')) or (!hasRole('BARISTA') and hasAnyAuthority('PRODUCT_UPDATE', 'PRODUCT_MANAGE'))")
    public Map<String, Integer> updateStock(@PathVariable Integer id, @Valid @RequestBody StockRequest request) {
        return Map.of("stockQuantity", adminProductService.updateStock(id, request.stockQuantity(), request.expectedStockQuantity()));
    }

    @Operation(summary = "Lấy danh sách tất cả sản phẩm")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('PRODUCT_VIEW', 'PRODUCT_MANAGE')"
            + " or (hasRole('BARISTA') and hasAuthority('" + BARISTA_STOCK_PERMISSION + "'))")
    public ResponseEntity<List<ProductAdminDetailResponse>> getAllProducts() {
        return ResponseEntity.ok(adminProductService.getAllProducts());
    }

    @Operation(summary = "Lấy danh sách món để xếp hạng, kể cả món chưa bán")
    @GetMapping("/ranking-catalog")
    @PreAuthorize("hasAnyRole('ADMIN', 'MANAGER') or (hasRole('OWNER') and hasAuthority('REVENUE_VIEW'))")
    public List<ProductRankingEntry> getRankingCatalog() {
        return adminProductService.getRankingCatalog();
    }

    @Operation(summary = "Xem Thùng rác")
    @GetMapping("/trash")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('PRODUCT_VIEW', 'PRODUCT_MANAGE')")
    public ResponseEntity<List<ProductAdminDetailResponse>> getDeletedProducts() {
        return ResponseEntity.ok(adminProductService.getDeletedProducts());
    }

    @Operation(summary = "Thêm sản phẩm mới")
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('PRODUCT_CREATE', 'PRODUCT_MANAGE')")
    public ResponseEntity<?> createProduct(
            @Valid @RequestPart("request") ProductAdminRequest request,
            BindingResult bindingResult,
            @RequestPart(value = "imageFile", required = false) MultipartFile imageFile,
            @RequestPart(value = "sizeImageFiles", required = false) List<MultipartFile> sizeImageFiles) {

        if (bindingResult.hasErrors()) {
            String errorMessage = bindingResult.getFieldError() != null
                    ? bindingResult.getFieldError().getDefaultMessage()
                    : "Dữ liệu không hợp lệ!";
            return ResponseEntity.badRequest().body(Map.of("error", errorMessage));
        }

        try {
            ProductAdminDetailResponse createdProduct = adminProductService.createProduct(request, imageFile, sizeImageFiles);
            return ResponseEntity.status(HttpStatus.CREATED).body(createdProduct);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Sửa thông tin sản phẩm")
    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('PRODUCT_UPDATE', 'PRODUCT_MANAGE')")
    public ResponseEntity<?> updateProduct(
            @PathVariable Integer id,
            @Valid @RequestPart("request") ProductAdminRequest request,
            BindingResult bindingResult,
            @RequestPart(value = "imageFile", required = false) MultipartFile imageFile,
            @RequestPart(value = "sizeImageFiles", required = false) List<MultipartFile> sizeImageFiles,
            Authentication authentication) {

        if (request.getStockQuantity() != null && authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_BARISTA".equals(authority.getAuthority()))
                && authentication.getAuthorities().stream()
                .noneMatch(authority -> BARISTA_STOCK_PERMISSION.equals(authority.getAuthority()))) {
            throw new AccessDeniedException("Bạn chưa được admin cấp quyền cập nhật số lượng tồn kho.");
        }

        if (bindingResult.hasErrors()) {
            String errorMessage = bindingResult.getFieldError() != null
                    ? bindingResult.getFieldError().getDefaultMessage()
                    : "Dữ liệu không hợp lệ!";
            return ResponseEntity.badRequest().body(Map.of("error", errorMessage));
        }

        try {
            ProductAdminDetailResponse updatedProduct = adminProductService.updateProduct(id, request, imageFile, sizeImageFiles);
            return ResponseEntity.ok(updatedProduct);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Xóa mềm sản phẩm")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('PRODUCT_DELETE', 'PRODUCT_MANAGE')")
    public ResponseEntity<?> deleteProduct(@PathVariable Integer id) {
        try {
            adminProductService.softDeleteProduct(id);
            return ResponseEntity.ok(Map.of("message", "Đã chuyển sản phẩm vào thùng rác thành công!"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Khôi phục sản phẩm")
    @PatchMapping("/{id}/restore")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('PRODUCT_DELETE', 'PRODUCT_MANAGE')")
    public ResponseEntity<?> restoreProduct(@PathVariable Integer id) {
        try {
            adminProductService.restoreProduct(id);
            return ResponseEntity.ok(Map.of("message", "Đã khôi phục sản phẩm thành công!"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Xóa vĩnh viễn sản phẩm")
    @DeleteMapping("/{id}/permanent")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('PRODUCT_DELETE', 'PRODUCT_MANAGE')")
    public ResponseEntity<?> hardDeleteProduct(@PathVariable Integer id) {
        try {
            adminProductService.hardDeleteProduct(id);
            return ResponseEntity.ok(Map.of("message", "Đã xóa vĩnh viễn sản phẩm khỏi hệ thống!"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Cập nhật nhanh danh sách topping của sản phẩm")
    @PatchMapping("/{id}/toppings")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('PRODUCT_TOPPING_ASSIGN', 'PRODUCT_UPDATE', 'PRODUCT_MANAGE')")
    public ResponseEntity<?> updateProductToppings(
            @PathVariable Integer id,
            @RequestBody Map<String, List<Integer>> body) {
        try {
            List<Integer> toppingIds = body.getOrDefault("toppingIds", List.of());
            ProductAdminDetailResponse updated = adminProductService.updateProductToppings(id, toppingIds);
            return ResponseEntity.ok(updated);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}
