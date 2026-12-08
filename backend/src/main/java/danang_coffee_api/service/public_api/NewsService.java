package danang_coffee_api.service.public_api;

import danang_coffee_api.config.StoreBrand;

import danang_coffee_api.dto.response.NewsResponse;
import danang_coffee_api.entity.News;
import danang_coffee_api.repository.NewsRepository;
import danang_coffee_api.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NewsService {

    private final NewsRepository newsRepository;
    private final UserRepository userRepository;

    public Page<NewsResponse> getLatestNews(int page, int size) {
        Pageable pageable = PageRequest.of(page, size);
        return newsRepository.findByIsPublishedTrueOrderByCreatedAtDesc(pageable)
                .map(this::mapToResponse);
    }

    public NewsResponse getNewsDetail(Integer id) {
        return findPublishedArticle(id)
                .orElseThrow(() -> new RuntimeException("Bài viết không tồn tại hoặc đã bị ẩn!"));
    }

    public Optional<NewsResponse> findPublishedArticle(Integer id) {
        return newsRepository.findByIdAndIsPublishedTrue(id).map(this::mapToResponse);
    }

    public List<NewsRepository.PublishedHeadline> getPublishedHeadlines() {
        return newsRepository.findPublishedHeadlines();
    }

    private NewsResponse mapToResponse(News news) {
        // 1. Lấy mảng ảnh an toàn (fallback null-check)
        List<String> images = news.getImageUrls();
        String img1 = (images != null && !images.isEmpty()) ? images.get(0) : null;
        String img2 = (images != null && images.size() > 1) ? images.get(1) : null;
        String img3 = (images != null && images.size() > 2) ? images.get(2) : null;

        // 2. Lấy thông tin tác giả an toàn
        Long authorId = null;
        String authorRole = "ADMIN";
        String authorName = news.getAuthorName() != null ? news.getAuthorName() : StoreBrand.NAME;

        Long linkedAuthorId = news.getAuthorUserId();
        if (linkedAuthorId != null && linkedAuthorId > 0) {
            authorId = linkedAuthorId;
            authorRole = userRepository.findById(linkedAuthorId)
                    .map(user -> user.getRole() == null ? null : user.getRole().getRoleName())
                    .filter(role -> role != null && !role.isBlank())
                    .orElse("ADMIN");
        }
        // 3. Trả về DTO cho Public Client
        return NewsResponse.builder()
                .id(news.getId())
                .title(news.getTitle() != null ? news.getTitle() : "Tin tức")
                .summary(news.getSummary())
                .content(news.getContent())
                .imageUrl(img1)
                .image2(img2)
                .image3(img3)
                .authorId(authorId)
                .authorName(authorName)
                .authorRole(authorRole)
                .createdAt(news.getCreatedAt())
                .updatedAt(news.getUpdatedAt())
                .build();
    }
}
