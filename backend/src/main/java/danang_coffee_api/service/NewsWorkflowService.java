package danang_coffee_api.service;

import danang_coffee_api.dto.request.admin.NewsAdminRequest;
import danang_coffee_api.dto.request.admin.NewsWorkflowRequest;
import danang_coffee_api.dto.request.admin.NewsWorkflowRequest.Action;
import danang_coffee_api.dto.response.admin.NewsAdminResponse;
import danang_coffee_api.entity.News;
import danang_coffee_api.entity.News.PendingAction;
import danang_coffee_api.entity.News.ReviewStatus;
import danang_coffee_api.entity.Permission;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.NewsRepository;
import danang_coffee_api.repository.PermissionRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.public_api.CloudinaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.HtmlUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Collections;
import java.util.Locale;
import java.util.Objects;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class NewsWorkflowService {
    private static final Pattern INLINE_IMAGE = Pattern.compile("<img\\b[^>]*>", Pattern.CASE_INSENSITIVE);
    private final NewsRepository newsRepository;
    private final UserRepository userRepository;
    private final PermissionRepository permissionRepository;
    private final CloudinaryService cloudinaryService;
    private final AuditLogService auditLogService;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void registerModerationPermissions() {
        register("NEWS_VIEW", "Xem khu vực tin tức");
        register("NEWS_UPDATE", "Chỉnh sửa tin tức");
        register("NEWS_DELETE", "Xóa tin tức");
        register("NEWS_APPROVE", "Duyệt bài viết và yêu cầu chỉnh sửa tin tức");
        register("NEWS_PUBLISH", "Đăng và gỡ tin tức trực tiếp (Chủ quán, Quản lý)");
    }

    private void register(String code, String description) {
        if (!permissionRepository.existsByPermissionCodeIgnoreCase(code)) {
            permissionRepository.save(Permission.builder().permissionCode(code).description(description).build());
        }
    }

    public List<NewsAdminResponse> getAllNews() {
        User actor = currentUser();
        return newsRepository.findAllByOrderByCreatedAtDescIdDesc().stream()
                .filter(news -> canView(actor, news))
                .map(news -> response(actor, news))
                .toList();
    }

    public boolean canPublishDirectly() {
        return canPublishDirectly(currentUser());
    }

    @Transactional
    public NewsAdminResponse createNews(NewsAdminRequest request, List<MultipartFile> files) {
        User actor = currentUser();
        validateInlineImages(request.getContent(), null);
        News news = News.builder()
                .author(actor)
                .authorUserId(actor.getId())
                .authorName(displayName(actor))
                .isPublished(canPublishDirectly(actor) && Boolean.TRUE.equals(request.getIsPublished()))
                .reviewStatus(ReviewStatus.IDLE)
                .build();
        writeContent(news, request, imageUrls(request, List.of(), files), false);
        if (!canPublishDirectly(actor)) submit(news, PendingAction.PUBLISH);
        newsRepository.saveAndFlush(news);
        audit("CREATE_NEWS", actor, news, reviewStatus(news) == ReviewStatus.PENDING
                ? "đã gửi bài chờ duyệt" : "đã tạo bài viết");
        return response(actor, news);
    }

    @Transactional
    public NewsAdminResponse updateNews(Integer id, NewsAdminRequest request, List<MultipartFile> files) {
        User actor = currentUser();
        News news = lock(id);
        if (!canEdit(actor, news)) throw forbidden();
        boolean direct = canSaveDirectly(actor, news);
        if (!direct && pendingAction(news) == PendingAction.UNPUBLISH) {
            throw new IllegalStateException("Hủy yêu cầu gỡ bài trước khi gửi bản sửa.");
        }
        List<String> previousImages = news.getDraftTitle() == null ? news.getImageUrls() : news.getDraftImageUrls();
        validateInlineImages(request.getContent(), news.getDraftTitle() == null ? news.getContent() : news.getDraftContent());
        writeContent(news, request, imageUrls(request, previousImages, files), !direct);
        if (direct) {
            if (request.getIsPublished() != null) news.setIsPublished(request.getIsPublished());
            clearReview(news);
        } else {
            // A staff edit is a new publication request. Hide the previous public version
            // until a manager, owner, or admin approves the edited article.
            news.setIsPublished(false);
            submit(news, PendingAction.PUBLISH);
        }
        newsRepository.flush();
        audit("UPDATE_NEWS", actor, news, direct ? "đã cập nhật bài viết" : "đã gửi bản sửa chờ duyệt");
        return response(actor, news);
    }

    @Transactional
    public void deleteNews(Integer id) {
        User actor = currentUser();
        News news = lock(id);
        if (!canDelete(actor, news)) throw forbidden();
        newsRepository.delete(news);
        audit("DELETE_NEWS", actor, news, "đã xóa bài viết");
    }

    @Transactional
    public NewsAdminResponse applyAction(Integer id, NewsWorkflowRequest request) {
        User actor = currentUser();
        News news = lock(id);
        if (request.expectedUpdatedAt() != null && !Objects.equals(news.getUpdatedAt(), request.expectedUpdatedAt())) {
            throw new IllegalStateException("Bài viết vừa thay đổi. Vui lòng tải lại trước khi thao tác.");
        }
        return applyAction(actor, news, request.action(), request.note());
    }

    private NewsAdminResponse applyAction(User actor, News news, Action action, String note) {
        if (action == null || !actions(actor, news).contains(action)) throw forbidden();
        String description = switch (action) {
            case APPROVE -> {
                PendingAction pending = pendingAction(news);
                if (news.getDraftTitle() != null) {
                    news.setTitle(news.getDraftTitle());
                    news.setSummary(news.getDraftSummary());
                    news.setContent(news.getDraftContent());
                    news.setImageUrls(new ArrayList<>(news.getDraftImageUrls()));
                }
                if (pending == PendingAction.PUBLISH) news.setIsPublished(true);
                if (pending == PendingAction.UNPUBLISH) news.setIsPublished(false);
                clearReview(news);
                yield switch (pending) {
                    case PUBLISH -> "đã duyệt đăng bài";
                    case UNPUBLISH -> "đã duyệt gỡ bài";
                    case REVISION -> "đã duyệt bản sửa";
                };
            }
            case REQUEST_CHANGES -> {
                if (note == null || note.isBlank() || note.length() > 1000) {
                    throw new IllegalArgumentException("Nhập nội dung yêu cầu sửa, tối đa 1000 ký tự.");
                }
                PendingAction pending = pendingAction(news);
                news.setPendingAction(pending == null ? PendingAction.REVISION : pending);
                news.setReviewStatus(ReviewStatus.CHANGES_REQUESTED);
                news.setReviewNote(note.trim());
                yield "đã yêu cầu sửa bài: " + note.trim();
            }
            case CANCEL_REQUEST -> {
                clearReview(news);
                yield "đã hủy yêu cầu duyệt";
            }
            case PUBLISH, UNPUBLISH -> {
                boolean publish = action == Action.PUBLISH;
                if (canPublishDirectly(actor) || (!publish && owns(actor, news))) {
                    news.setIsPublished(publish);
                    clearReview(news);
                    yield publish ? "đã đăng bài" : "đã gỡ bài";
                }
                submit(news, publish ? PendingAction.PUBLISH : PendingAction.UNPUBLISH);
                yield publish ? "đã gửi yêu cầu đăng bài" : "đã gửi yêu cầu gỡ bài";
            }
        };
        newsRepository.flush();
        audit(action.name() + "_NEWS", actor, news, description);
        return response(actor, news);
    }

    private List<Action> actions(User actor, News news) {
        List<Action> actions = new ArrayList<>();
        ReviewStatus status = reviewStatus(news);
        if (canReview(actor, news) && (status == ReviewStatus.PENDING || (status == ReviewStatus.IDLE && isPublished(news)))) {
            if (status == ReviewStatus.PENDING) actions.add(Action.APPROVE);
            actions.add(Action.REQUEST_CHANGES);
        }
        if (status != ReviewStatus.IDLE && (owns(actor, news) || isAdmin(actor))) {
            actions.add(Action.CANCEL_REQUEST);
        }
        boolean direct = canPublishDirectly(actor);
        if ((status == ReviewStatus.IDLE && (owns(actor, news) || direct))
                || (direct && (isPublished(news) || pendingAction(news) == PendingAction.REVISION))) {
            actions.add(isPublished(news) ? Action.UNPUBLISH : Action.PUBLISH);
        }
        return actions;
    }

    private boolean canView(User actor, News news) {
        return isPublished(news) || canDelete(actor, news) || canEdit(actor, news) || canReview(actor, news)
                || canPublishDirectly(actor) || (isManagement(actor) && actor.hasExtraPermission("NEWS_VIEW"));
    }

    private boolean canEdit(User actor, News news) {
        return isAdmin(actor) || owns(actor, news) || (isManagement(actor) && granted(actor, "NEWS_UPDATE"));
    }

    private boolean canDelete(User actor, News news) {
        return isAdmin(actor) || owns(actor, news) || (isManagement(actor) && granted(actor, "NEWS_DELETE"));
    }

    private boolean canPublishDirectly(User actor) {
        return isAdmin(actor) || (isManagement(actor) && granted(actor, "NEWS_PUBLISH"));
    }

    private boolean canReview(User actor, News news) {
        if (isAdmin(actor)) return true;
        if (!granted(actor, "NEWS_APPROVE")) return false;
        return isManagement(actor) && (!owns(actor, news) || canPublishDirectly(actor));
    }

    private boolean canSaveDirectly(User actor, News news) {
        return canPublishDirectly(actor) && (owns(actor, news) || reviewStatus(news) == ReviewStatus.IDLE || canReview(actor, news));
    }

    private boolean granted(User actor, String permission) {
        return actor.hasExtraPermission(permission) || actor.hasExtraPermission("NEWS_MANAGE");
    }

    private boolean owns(User actor, News news) {
        Long authorId = authorId(news);
        return actor.getId() != null && authorId != null && actor.getId().equals(authorId);
    }

    private Long authorId(News news) {
        Long id = news.getAuthorUserId();
        return id != null && id > 0 ? id : null;
    }

    private boolean isAdmin(User user) {
        return "ADMIN".equals(role(user));
    }

    private boolean isManagement(User user) {
        return switch (role(user)) {
            case "ADMIN", "OWNER", "MANAGER" -> true;
            default -> false;
        };
    }

    private String role(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) return "";
        return user.getRole().getRoleName().trim().toUpperCase(Locale.ROOT).replaceFirst("^ROLE_", "");
    }

    private ReviewStatus reviewStatus(News news) {
        if (news.getReviewStatus() != null) return news.getReviewStatus();
        return isPublished(news) ? ReviewStatus.IDLE : ReviewStatus.PENDING;
    }

    private PendingAction pendingAction(News news) {
        if (reviewStatus(news) == ReviewStatus.IDLE) return null;
        return news.getPendingAction() == null ? PendingAction.PUBLISH : news.getPendingAction();
    }

    private boolean isPublished(News news) {
        return Boolean.TRUE.equals(news.getIsPublished());
    }

    private void submit(News news, PendingAction action) {
        news.setPendingAction(action);
        news.setReviewStatus(ReviewStatus.PENDING);
        news.setReviewNote(null);
    }

    private void clearReview(News news) {
        news.setPendingAction(null);
        news.setReviewStatus(ReviewStatus.IDLE);
        news.setReviewNote(null);
        news.setDraftTitle(null);
        news.setDraftSummary(null);
        news.setDraftContent(null);
        news.getDraftImageUrls().clear();
    }

    private void writeContent(News news, NewsAdminRequest request, List<String> images, boolean draft) {
        if (draft) {
            news.setDraftTitle(request.getTitle().trim());
            news.setDraftSummary(request.getSummary());
            news.setDraftContent(request.getContent());
            news.setDraftImageUrls(images);
            return;
        }
        news.setTitle(request.getTitle().trim());
        news.setSummary(request.getSummary());
        news.setContent(request.getContent());
        news.setImageUrls(images);
    }

    private List<String> imageUrls(NewsAdminRequest request, List<String> previous, List<MultipartFile> files) {
        List<String> images = new ArrayList<>(request.getImageUrls() != null ? request.getImageUrls()
                : Boolean.TRUE.equals(request.getReplaceImages()) ? List.of() : previous);
        images.removeIf(url -> url == null || url.isBlank());
        if (images.stream().anyMatch(url -> !previous.contains(url))) {
            throw new IllegalArgumentException("Hãy chọn tệp ảnh từ máy để thêm ảnh minh họa mới.");
        }
        List<MultipartFile> uploads = files == null ? List.of() : files.stream().filter(Objects::nonNull)
                .filter(file -> !file.isEmpty()).toList();
        if (images.size() + uploads.size() > 3) {
            throw new IllegalArgumentException("Mỗi bài viết chỉ được có tối đa 3 ảnh.");
        }
        List<Integer> positions = request.getImageFilePositions();
        int imageCount = images.size() + uploads.size();
        if (positions != null && (positions.size() != uploads.size()
                || positions.stream().distinct().count() != positions.size()
                || positions.stream().anyMatch(position -> position == null || position < 0 || position >= imageCount))) {
            throw new IllegalArgumentException("Vị trí ảnh của bài viết không hợp lệ.");
        }
        List<String> uploadedUrls = new ArrayList<>();
        try {
            for (MultipartFile file : uploads) uploadedUrls.add(cloudinaryService.uploadImage(file, "news"));
        } catch (IOException e) {
            throw new IllegalStateException("Không tải được ảnh tin tức. Vui lòng thử lại.", e);
        }
        if (positions == null) {
            images.addAll(uploadedUrls);
            return images;
        }
        List<String> ordered = new ArrayList<>(Collections.nCopies(imageCount, null));
        for (int i = 0; i < positions.size(); i++) ordered.set(positions.get(i), uploadedUrls.get(i));
        var retained = images.iterator();
        for (int i = 0; i < imageCount; i++) {
            if (ordered.get(i) == null) ordered.set(i, retained.next());
        }
        return ordered;
    }

    private void validateInlineImages(String content, String previousContent) {
        if (content == null || content.equals(previousContent)) return;
        List<String> retained = previousContent == null ? new ArrayList<>()
                : new ArrayList<>(INLINE_IMAGE.matcher(HtmlUtils.htmlUnescape(previousContent)).results()
                        .map(result -> result.group()).toList());
        var images = INLINE_IMAGE.matcher(HtmlUtils.htmlUnescape(content));
        while (images.find()) {
            if (!retained.remove(images.group())) {
                throw new IllegalArgumentException("Hãy chọn tệp trong phần Ảnh minh họa để thêm ảnh vào bài viết.");
            }
        }
    }

    private NewsAdminResponse response(User actor, News news) {
        boolean canSeeReview = !isPublished(news) || canEdit(actor, news) || canReview(actor, news) || canPublishDirectly(actor);
        PendingAction pending = canSeeReview ? pendingAction(news) : null;
        var revision = canSeeReview && news.getDraftTitle() != null
                ? new NewsAdminResponse.Revision(news.getDraftTitle(), news.getDraftSummary(),
                    news.getDraftContent(), news.getDraftImageUrls().stream().filter(Objects::nonNull).toList()) : null;
        return NewsAdminResponse.builder()
                .id(news.getId()).title(news.getTitle()).summary(news.getSummary()).content(news.getContent())
                .imageUrls(news.getImageUrls().stream().filter(Objects::nonNull).toList())
                .authorName(news.getAuthorName()).authorId(authorId(news))
                .isPublished(isPublished(news)).createdAt(news.getCreatedAt()).updatedAt(news.getUpdatedAt())
                .reviewStatus((canSeeReview ? reviewStatus(news) : ReviewStatus.IDLE).name())
                .pendingAction(pending == null ? null : pending.name())
                .reviewNote(canSeeReview ? news.getReviewNote() : null).revision(revision)
                .ownedByViewer(owns(actor, news))
                .canEdit(canEdit(actor, news) && (canSaveDirectly(actor, news) || pendingAction(news) != PendingAction.UNPUBLISH))
                .canDelete(canDelete(actor, news))
                .canPublishOnSave(canSaveDirectly(actor, news))
                .availableActions(actions(actor, news).stream().map(Action::name).toList())
                .build();
    }

    private News lock(Integer id) {
        return newsRepository.findForUpdate(id).orElseThrow(() -> missing(id));
    }

    private RuntimeException missing(Integer id) {
        return new RuntimeException("Không tìm thấy bài viết #" + id + ".");
    }

    private AccessDeniedException forbidden() {
        return new AccessDeniedException("Bạn không có quyền thực hiện thao tác này với bài viết.");
    }

    private User currentUser() {
        return userRepository.findByEmail(SecurityContextHolder.getContext().getAuthentication().getName())
                .orElseThrow(this::forbidden);
    }

    private String displayName(User user) {
        return user.getFullName() == null || user.getFullName().isBlank() ? user.getEmail() : user.getFullName().trim();
    }

    private void audit(String action, User actor, News news, String description) {
        Long recipient = owns(actor, news) ? null : authorId(news);
        String message = description + " «" + news.getTitle() + "».";
        String systemMessage = limitAuditMessage(displayName(actor) + " " + message);
        auditLogService.logTwoWay(action, "news", news.getId(), recipient, systemMessage,
                limitAuditMessage("Bạn " + message), recipient == null ? null : systemMessage);
    }

    private String limitAuditMessage(String value) {
        return value.codePointCount(0, value.length()) <= 500
                ? value : value.substring(0, value.offsetByCodePoints(0, 499)) + "…";
    }
}
