package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

import danang_coffee_api.dto.request.admin.ProductSizeDTO;
import danang_coffee_api.entity.Topping;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductAdminResponse {
    private Integer id;
    private String name;
    private Integer categoryId;
    private String categoryName;
    private String description;
    private BigDecimal price;
    private String imageUrl;
    private Integer stockQuantity;
    private Boolean isAvailable;
    private Boolean isVisible;
    private LocalDateTime createdAt;
    private LocalDateTime deletedAt;
    private List<ProductSizeDTO> sizes;
    private List<Topping> toppings;
    // --- CÁC TRƯỜNG THỐNG KÊ MỚI THÊM ---
    private Long totalSold;     // Tổng số ly/sản phẩm đã bán
    private Double averageRating; // Điểm đánh giá trung bình (ví dụ: 4.8 sao)
    private Long totalReviews;  // Tổng số lượt đánh giá
}