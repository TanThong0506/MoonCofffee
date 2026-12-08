package danang_coffee_api.dto.response;

import lombok.Builder;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@Builder
public class NewsResponse {
    private Integer id;
    private String title;
    private String summary;
    private String content;
    private String imageUrl;
    private String image2;
    private String image3;
    private Long authorId;
    private String authorName;
    private String authorRole;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
