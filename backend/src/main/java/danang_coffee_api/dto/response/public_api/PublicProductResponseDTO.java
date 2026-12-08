package danang_coffee_api.dto.response.public_api;

import danang_coffee_api.dto.request.public_api.ProductSizeDTO;
import danang_coffee_api.entity.Category;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PublicProductResponseDTO {
    private Integer id;
    private Integer productId;
    private Integer comboId;
    private Boolean isCombo;

    private String name;
    private String slug;
    private List<Category> categories;
    private String description;

    private BigDecimal price;
    private BigDecimal originalPrice;
    private BigDecimal savedAmount;
    private Integer discountPercent;
    private Boolean allowVoucher;

    private String imageUrl;
    private Boolean isAvailable;
    private Integer availableQuantity;
    private List<ProductSizeDTO> sizes;
    private List<ToppingDTO> toppings;
    private List<ComboItemDTO> comboItems;

    private double averageRating;
    private long totalReviews;

    // Thống kê số lượng đánh giá theo từng mức sao (5 -> 1)
    private Map<Integer, Long> ratingCounts;

    // Danh sách đánh giá chi tiết của khách hàng
    private List<FeedbackDTO> feedbacks;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ComboItemDTO {
        private Integer id;
        private Integer productId;
        private String productName;
        private String imageUrl;
        private String sizeName;
        private Integer quantity;
        private Integer availableQuantity;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ToppingDTO {
        private Integer id;
        private String name;
        private BigDecimal price;
        private String imageUrl;
        private Boolean isAvailable;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class FeedbackDTO {
        private Integer id;
        private String customerName;
        private Integer rating;
        private String content;
        private String imageUrl;
        private String sizeName;
        private LocalDateTime createdAt;
    }
}
