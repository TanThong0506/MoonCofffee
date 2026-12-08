package danang_coffee_api.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "news")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class News {
    public enum ReviewStatus { IDLE, PENDING, CHANGES_REQUESTED }
    public enum PendingAction { PUBLISH, UNPUBLISH, REVISION }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false, length = 255)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String summary;

    @Column(columnDefinition = "LONGTEXT", nullable = false)
    private String content;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "news_images", joinColumns = @JoinColumn(name = "news_id"))
    @Column(name = "image_url", columnDefinition = "TEXT")
    @Builder.Default
    private List<String> imageUrls = new ArrayList<>();

    @Column(name = "author_name", nullable = false, length = 100)
    private String authorName;

    // 🟢 ĐỔI TỪ "user_id" SANG "author_id" ĐỂ KHỚP VỚI CỘT BẮT BUỘC TRONG DB
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_id", nullable = false)
    private User author;

    // Read-only view of the FK lets workflow checks handle legacy rows whose author is missing.
    @Column(name = "author_id", insertable = false, updatable = false)
    private Long authorUserId;

    @Column(name = "is_published")
    private Boolean isPublished;

    @Enumerated(EnumType.STRING)
    @Column(name = "review_status", length = 24)
    private ReviewStatus reviewStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "pending_action", length = 16)
    private PendingAction pendingAction;

    @Column(name = "review_note", length = 1000)
    private String reviewNote;

    @Column(name = "draft_title", length = 255)
    private String draftTitle;

    @Column(name = "draft_summary", columnDefinition = "TEXT")
    private String draftSummary;

    @Column(name = "draft_content", columnDefinition = "LONGTEXT")
    private String draftContent;

    @ElementCollection
    @CollectionTable(name = "news_draft_images", joinColumns = @JoinColumn(name = "news_id"))
    @Column(name = "image_url", columnDefinition = "TEXT")
    @Builder.Default
    private List<String> draftImageUrls = new ArrayList<>();

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    public void prePersist() {
        if (this.isPublished == null) this.isPublished = false;
        if (this.createdAt == null) this.createdAt = LocalDateTime.now();
        if (this.updatedAt == null) this.updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    public void preUpdate() {
        this.updatedAt = LocalDateTime.now();
    }
}
