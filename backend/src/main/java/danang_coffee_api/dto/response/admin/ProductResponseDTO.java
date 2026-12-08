package danang_coffee_api.dto.response.admin;

import danang_coffee_api.dto.request.public_api.ProductSizeDTO;
import danang_coffee_api.entity.Category;
import lombok.*;

import java.math.BigDecimal;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProductResponseDTO {
    private Integer id;
    private String name;
    private List<Category> categories; 
    private String description;
    private BigDecimal price;
    private String imageUrl;
    private Boolean isAvailable;
    private List<ProductSizeDTO> sizes;
    private double averageRating;
    private long totalReviews;

    // ========================================================
    // BỔ SUNG CỨNG GETTER & SETTER ĐỂ VS CODE KHÔNG THỂ BÁO LỖI
    // ========================================================
    public List<Category> getCategories() {
        return categories;
    }

    public void setCategories(List<Category> categories) {
        this.categories = categories;
    }
}