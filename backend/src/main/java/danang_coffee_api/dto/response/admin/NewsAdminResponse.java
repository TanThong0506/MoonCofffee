package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class NewsAdminResponse {
    public record Revision(String title, String summary, String content, List<String> imageUrls) {}

    private Integer id;
    private String title;
    private String summary;
    private String content;
    private List<String> imageUrls; // Trả về danh sách URL ảnh
    private String authorName;
    private Long authorId;
    private Boolean isPublished;
    private String reviewStatus;
    private String pendingAction;
    private String reviewNote;
    private Revision revision;
    private boolean ownedByViewer;
    private boolean canEdit;
    private boolean canDelete;
    private boolean canPublishOnSave;
    private List<String> availableActions;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
