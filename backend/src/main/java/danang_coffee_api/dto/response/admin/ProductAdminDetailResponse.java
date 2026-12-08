package danang_coffee_api.dto.response.admin;

import danang_coffee_api.dto.request.admin.ProductSizeDTO;
import danang_coffee_api.entity.Category;
import danang_coffee_api.entity.Topping;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductAdminDetailResponse {
    private Integer id;
    private String name;
    private List<Category> categories;
    private String description;
    private BigDecimal price;
    private String imageUrl;
    private Integer stockQuantity;
    private Boolean isAvailable;
    private List<Topping> toppings;
    // Đã xóa isVisible để khớp với DB
    
    private LocalDateTime createdAt;
    private LocalDateTime deletedAt;
    private List<ProductSizeDTO> sizes;
    
    // Các thông số thống kê phục vụ cho Admin
    private long totalSold;
    private double averageRating;
    private long totalReviews;
}