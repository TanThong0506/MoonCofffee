package danang_coffee_api.dto.response.customer;

import lombok.Data;
import java.util.List;

@Data
public class ProductFeedbackSummaryDTO {
    private Integer productId;
    private double averageRating;
    private long totalReviews;
    private long fiveStarCount;
    private long fourStarCount;
    private long threeStarCount;
    private long twoStarCount;
    private long oneStarCount;
    private List<FeedbackResponseDTO> feedbacks;
}