package danang_coffee_api.controller.public_api;

import danang_coffee_api.dto.response.public_api.PublicProductResponseDTO;
import danang_coffee_api.service.public_api.ProductService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/public/products")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Public - Menu & Sản phẩm", description = "Các API dành cho khách hàng xem Menu, Combo ưu đãi, tìm kiếm, món bán chạy, đánh giá cao, chi tiết sản phẩm")
public class ProductController {

    private final ProductService productService;

    @Operation(summary = "Lấy toàn bộ Menu", description = "Trả về danh sách tất cả các sản phẩm đang được hiển thị (truyền includeCombos=true để gộp cả Combo ưu đãi).")
    @GetMapping
    public ResponseEntity<List<PublicProductResponseDTO>> getAllMenu(
            @Parameter(description = "Có gộp thêm danh sách Combo đang mở bán hay không")
            @RequestParam(defaultValue = "false") boolean includeCombos) {
        return ResponseEntity.ok(productService.getAllVisibleProducts(includeCombos));
    }

    @Operation(summary = "Danh mục thực đơn", description = "Trả về ảnh và mô tả của mọi danh mục, kể cả danh mục chưa có món.")
    @GetMapping("/categories")
    public ResponseEntity<List<ProductService.MenuCategory>> getMenuCategories() {
        return ResponseEntity.ok(productService.getMenuCategories());
    }

    @Operation(summary = "Danh sách Combo ưu đãi đang mở bán", description = "Trả về toàn bộ gói Combo sale đang hiển thị trên trang web kèm danh sách món bên trong và % tiết kiệm.")
    @GetMapping("/combos")
    public ResponseEntity<List<PublicProductResponseDTO>> getActiveCombos() {
        return ResponseEntity.ok(productService.getActiveCombos());
    }

    @Operation(summary = "Xem chi tiết sản phẩm", description = "Lấy giá các size, đánh giá và thông tin món theo đường dẫn sản phẩm hoặc ID từ liên kết cũ.")
    @GetMapping("/{reference}")
    public ResponseEntity<?> getProductDetail(
            @Parameter(description = "Đường dẫn hoặc ID của sản phẩm cần xem") @PathVariable String reference) {
        try {
            PublicProductResponseDTO product = productService.getProductDetailByReference(reference);
            return ResponseEntity.ok(product);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Sản phẩm mới nhất", description = "Lấy danh sách các món đồ uống/bánh vừa được thêm vào menu gần đây.")
    @GetMapping("/latest")
    public ResponseEntity<List<PublicProductResponseDTO>> getLatestProducts() {
        return ResponseEntity.ok(productService.getLatestProducts());
    }

    @Operation(summary = "Sản phẩm Bán chạy (Best Sellers)", description = "Lấy danh sách các món được order nhiều nhất. Mặc định lấy 6 món.")
    @GetMapping("/best-sellers")
    public ResponseEntity<List<PublicProductResponseDTO>> getBestSellers(
            @Parameter(description = "Số lượng món bán chạy muốn lấy (Mặc định: 6)")
            @RequestParam(defaultValue = "6") int limit) {
        return ResponseEntity.ok(productService.getTopSellingProducts(limit));
    }

    @Operation(summary = "Top sản phẩm đánh giá trung bình cao nhất", description = "Lấy danh sách các món có điểm đánh giá trung bình (averageRating) cao nhất. Mặc định lấy 5 sản phẩm.")
    @GetMapping("/top-rated")
    public ResponseEntity<List<PublicProductResponseDTO>> getTopRatedProducts(
            @Parameter(description = "Số lượng sản phẩm đánh giá cao nhất muốn lấy (Mặc định: 5)")
            @RequestParam(defaultValue = "5") int limit) {
        return ResponseEntity.ok(productService.getTopRatedProducts(limit));
    }

}
