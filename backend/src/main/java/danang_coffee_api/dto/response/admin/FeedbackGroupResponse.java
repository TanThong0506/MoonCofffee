package danang_coffee_api.dto.response.admin;

import java.time.LocalDateTime;

public record FeedbackGroupResponse(
        String type, Integer itemId, String name, int reviewCount,
        double averageRating, LocalDateTime latestReviewAt
) {
    public record ReviewItem(
            Integer feedbackId, Integer rating, LocalDateTime createdAt,
            Integer productId, String productName, Integer comboId, String comboName
    ) {}
}
