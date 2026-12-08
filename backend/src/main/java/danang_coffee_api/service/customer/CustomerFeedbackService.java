package danang_coffee_api.service.customer;

import danang_coffee_api.config.StoreBrand;

import danang_coffee_api.dto.request.customer.FeedbackRequestDTO;
import danang_coffee_api.dto.response.admin.ReviewableProductSearchResponse;
import danang_coffee_api.dto.response.customer.FeedbackResponseDTO;
import danang_coffee_api.dto.response.customer.ProductFeedbackSummaryDTO;
import danang_coffee_api.entity.Feedback;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.repository.FeedbackRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.public_api.CloudinaryService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CustomerFeedbackService {

    private static final List<OrderItemStatus> REVIEW_READY_STATUSES = List.of(OrderItemStatus.SERVED, OrderItemStatus.COMPLETED);

    private final FeedbackRepository feedbackRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final UserRepository userRepository;
    private final EntityManager entityManager;
    private final AuditLogService auditLogService;
    private final CloudinaryService cloudinaryService;

    private String resolveFeedbackImage(FeedbackRequestDTO request, MultipartFile imageFile, String currentUrl) {
        if (imageFile != null && !imageFile.isEmpty()) {
            try {
                return cloudinaryService.uploadImage(imageFile, "feedbacks");
            } catch (IOException e) {
                throw new IllegalStateException("Không thể tải ảnh đánh giá. Vui lòng thử lại.", e);
            }
        }
        if (Boolean.TRUE.equals(request.getRemoveImage())) return null;
        if (request.getImageUrl() == null) return currentUrl;
        return request.getImageUrl().isBlank() ? null : request.getImageUrl().trim();
    }

    private String getUserDisplayName(User user) {
        if (user == null) return "Khách hàng";
        if (user.getFullName() != null && !user.getFullName().trim().isEmpty()) {
            return user.getFullName().trim();
        }
        if (user.getUsername() != null && !user.getUsername().trim().isEmpty()) {
            return user.getUsername().trim();
        }
        return user.getEmail() != null ? user.getEmail() : "Khách hàng";
    }

    private String getRoleDisplayLabel(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) {
            return "Khách hàng";
        }
        String raw = user.getRole().getRoleName().trim().toUpperCase();
        if (raw.startsWith("ROLE_")) raw = raw.substring(5);
        return switch (raw) {
            case "ADMIN" -> "Admin";
            case "OWNER" -> "Chủ quán";
            case "MANAGER" -> "Quản lý";
            case "CASHIER" -> "Thu ngân";
            case "BARISTA" -> "Pha chế";
            case "WAITER" -> "Phục vụ";
            case "CUSTOMER" -> "Khách hàng";
            default -> "Người dùng";
        };
    }

    private String truncateText(String value, int maxLength) {
        if (value == null) return "";
        return value.length() <= maxLength ? value : value.substring(0, maxLength) + "...";
    }

    // =========================================================================
    // 1. GỬI FEEDBACK MỚI (BẮT BUỘC ĐĂNG NHẬP + ĐÃ THANH TOÁN + ĐÃ PHỤC VỤ)
    // =========================================================================
    @Transactional
    public FeedbackResponseDTO createFeedback(FeedbackRequestDTO request) {
        return createFeedback(request, null);
    }

    @Transactional
    public FeedbackResponseDTO createFeedback(FeedbackRequestDTO request, MultipartFile imageFile) {
        return createFeedback(request, imageFile, getAuthenticatedUser(request.getCustomerId()), false);
    }

    @Transactional
    public FeedbackResponseDTO createFeedbackForManagement(FeedbackRequestDTO request) {
        return createFeedbackForManagement(request, null);
    }

    @Transactional
    public FeedbackResponseDTO createFeedbackForManagement(FeedbackRequestDTO request, MultipartFile imageFile) {
        return createFeedback(request, imageFile, getAuthenticatedUser(null), true);
    }

    private FeedbackResponseDTO createFeedback(FeedbackRequestDTO request, MultipartFile imageFile, User actor, boolean management) {
        if (request.getOrderDetailId() == null) {
            throw new RuntimeException("Thiếu mã đơn hàng cần đánh giá!");
        }
        if (request.getOrderItemId() == null || request.getOrderItemId() < 1) {
            throw new IllegalArgumentException("Vui lòng chọn sản phẩm cần đánh giá.");
        }
        if (request.getRating() == null || request.getRating() < 1 || request.getRating() > 5) {
            throw new RuntimeException("Số sao đánh giá phải từ 1 đến 5!");
        }
        if (request.getContent() == null || request.getContent().trim().isEmpty()) {
            throw new RuntimeException("Vui lòng nhập nội dung đánh giá!");
        }

        OrderDetail order = orderDetailRepository.findById(request.getOrderDetailId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn hàng #" + request.getOrderDetailId()));
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);

        User customer = management ? order.getCustomer() : actor;
        if (customer == null) throw new IllegalArgumentException("Hóa đơn này chưa có tài khoản khách hàng.");
        List<OrderDetailItem> items = feedbackRepository.findItemsByOrderDetailId(order.getId());
        String eligibilityError = validateOrderEligibility(order, customer.getId(), items);
        if (eligibilityError != null) {
            throw new RuntimeException(eligibilityError);
        }

        ReviewableItem target = reviewableItems(items).stream()
                .filter(item -> item.id().equals(request.getOrderItemId()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Sản phẩm không thuộc hóa đơn hoặc chưa đủ điều kiện đánh giá."));

        Feedback feedback = new Feedback();
        feedback.setOrderDetail(order);
        feedback.setProductId(target.productId());
        feedback.setComboId(target.comboId());
        feedback.setRating(request.getRating());
        feedback.setContent(request.getContent().trim());
        feedback.setImageUrl(resolveFeedbackImage(request, imageFile, null));
        feedback.setEmail(
                (!management && request.getEmail() != null && !request.getEmail().trim().isEmpty())
                        ? request.getEmail().trim()
                        : customer.getEmail()
        );

        Feedback saved = feedbackRepository.save(feedback);

        String actorName = getUserDisplayName(actor);
        String preview = truncateText(saved.getContent(), 120);

        auditLogService.logTwoWay(
                "CREATE_FEEDBACK",
                "feedbacks",
                saved.getId(),
                null,
                getRoleDisplayLabel(actor) + " (" + actorName + ") đã gửi đánh giá " + saved.getRating()
                        + " sao cho " + target.name() + " trong đơn hàng #" + order.getId() + ": \"" + preview + "\"",
                "Bạn đã gửi đánh giá " + saved.getRating() + " sao cho " + target.name() + " trong đơn hàng #" + order.getId(),
                null
        );

        return mapToResponseDTO(saved, false);
    }

    // =========================================================================
    // 1B. CẬP NHẬT / SỬA ĐÁNH GIÁ CỦA CHÍNH KHÁCH HÀNG ĐÃ GỬI
    // =========================================================================
    @Transactional
    public FeedbackResponseDTO updateFeedback(Integer feedbackId, FeedbackRequestDTO request) {
        return updateFeedback(feedbackId, request, null);
    }

    @Transactional
    public FeedbackResponseDTO updateFeedback(Integer feedbackId, FeedbackRequestDTO request, MultipartFile imageFile) {
        return updateFeedback(feedbackId, request, imageFile, getAuthenticatedUser(request.getCustomerId()), false);
    }

    @Transactional
    public FeedbackResponseDTO updateFeedbackForManagement(Integer feedbackId, FeedbackRequestDTO request) {
        return updateFeedbackForManagement(feedbackId, request, null);
    }

    @Transactional
    public FeedbackResponseDTO updateFeedbackForManagement(Integer feedbackId, FeedbackRequestDTO request, MultipartFile imageFile) {
        return updateFeedback(feedbackId, request, imageFile, getAuthenticatedUser(null), true);
    }

    private FeedbackResponseDTO updateFeedback(Integer feedbackId, FeedbackRequestDTO request, MultipartFile imageFile, User actor,
            boolean management) {
        if (feedbackId == null) {
            throw new RuntimeException("Thiếu mã đánh giá cần chỉnh sửa!");
        }
        if (request.getRating() == null || request.getRating() < 1 || request.getRating() > 5) {
            throw new RuntimeException("Số sao đánh giá phải từ 1 đến 5!");
        }
        if (request.getContent() == null || request.getContent().trim().isEmpty()) {
            throw new RuntimeException("Vui lòng nhập nội dung đánh giá!");
        }

        Feedback feedback = feedbackRepository.findById(feedbackId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đánh giá #" + feedbackId));

        OrderDetail order = feedback.getOrderDetail();
        if (!management && (order == null || order.getCustomer() == null || !order.getCustomer().getId().equals(actor.getId()))) {
            throw new RuntimeException("Bạn chỉ có thể chỉnh sửa đánh giá do chính tài khoản của mình đã gửi!");
        }

        feedback.setRating(request.getRating());
        feedback.setContent(request.getContent().trim());
        feedback.setImageUrl(resolveFeedbackImage(request, imageFile, feedback.getImageUrl()));
        if (!management && request.getEmail() != null && !request.getEmail().trim().isEmpty()) {
            feedback.setEmail(request.getEmail().trim());
        }

        Feedback updated = feedbackRepository.save(feedback);

        String actorName = getUserDisplayName(actor);
        String preview = truncateText(updated.getContent(), 120);
        String orderLabel = order == null ? "" : " (Đơn hàng #" + order.getId() + ")";

        auditLogService.logTwoWay(
                "UPDATE_FEEDBACK",
                "feedbacks",
                updated.getId(),
                null,
                getRoleDisplayLabel(actor) + " (" + actorName + ") đã chỉnh sửa đánh giá #" + updated.getId()
                        + orderLabel + " thành " + updated.getRating()
                        + " sao: \"" + preview + "\"",
                "Bạn đã cập nhật đánh giá #" + updated.getId() + " (" + updated.getRating() + " sao)",
                null
        );

        return mapToResponseDTO(updated, false);
    }

    @Transactional
    public void deleteOwnFeedback(Integer feedbackId) {
        User actor = getAuthenticatedUser(null);
        Feedback feedback = feedbackRepository.findById(feedbackId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đánh giá cần xóa."));
        OrderDetail order = feedback.getOrderDetail();
        if (order == null || order.getCustomer() == null || !actor.getId().equals(order.getCustomer().getId())) {
            throw new org.springframework.security.access.AccessDeniedException("Bạn chỉ được xóa đánh giá của mình.");
        }
        feedbackRepository.delete(feedback);
        auditLogService.logTwoWay("DELETE_FEEDBACK", "feedbacks", feedbackId, null,
                getUserDisplayName(actor) + " đã xóa đánh giá #" + feedbackId,
                "Bạn đã xóa đánh giá #" + feedbackId, null);
    }

    // =========================================================================
    // 2. KIỂM TRA 1 ĐƠN HÀNG CÓ ĐỦ ĐIỀU KIỆN ĐÁNH GIÁ HAY KHÔNG
    // =========================================================================
    @Transactional(readOnly = true)
    public Map<String, Object> checkOrderEligibility(Integer orderDetailId, Long customerId) {
        User loggedInUser = getAuthenticatedUser(customerId);

        Map<String, Object> result = new HashMap<>();
        result.put("orderDetailId", orderDetailId);

        OrderDetail order = orderDetailRepository.findById(orderDetailId).orElse(null);
        if (order == null) {
            result.put("eligible", false);
            result.put("reason", "Không tìm thấy đơn hàng.");
            return result;
        }

        String error = validateOrderEligibility(order, loggedInUser.getId(), feedbackRepository.findItemsByOrderDetailId(orderDetailId));
        result.put("eligible", error == null);
        result.put("reason", error == null ? "Đơn hàng đủ điều kiện đánh giá." : error);
        return result;
    }

    public record ReviewableItem(Integer id, Integer productId, Integer comboId, String name, String sizeName) {}

    @Transactional(readOnly = true)
    public ReviewableProductSearchResponse searchReviewableProductsForManagement(String keyword, int page) {
        if (keyword == null || keyword.isBlank()) return new ReviewableProductSearchResponse(List.of(), false);
        String pattern = "%" + keyword.strip().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
        var matches = feedbackRepository.searchReviewableProducts(pattern, REVIEW_READY_STATUSES, PageRequest.of(page, 20));
        return new ReviewableProductSearchResponse(matches.getContent(), matches.hasNext());
    }

    private List<ReviewableItem> reviewableItems(List<OrderDetailItem> items) {
        return items.stream().filter(item -> isServed(item) && (item.getProduct() != null || item.getCombo() != null))
                .map(item -> item.getCombo() != null
                        ? new ReviewableItem(item.getId(), null, item.getCombo().getId(), item.getCombo().getName(), item.getSizeName())
                        : new ReviewableItem(item.getId(), item.getProduct().getId(), null, item.getProduct().getName(), item.getSizeName()))
                .toList();
    }

    // =========================================================================
    // 4. LẤY FEEDBACK THEO SẢN PHẨM (PUBLIC - CHE BỚT SĐT KHÁCH HÀNG)
    // =========================================================================
    @Transactional(readOnly = true)
    public ProductFeedbackSummaryDTO getFeedbacksByProduct(Integer productId) {
        List<Feedback> feedbackList = feedbackRepository.findFeedbacksByProductId(productId);
        List<FeedbackResponseDTO> dtoList = feedbackList.stream()
                .map(f -> mapToResponseDTO(f, true))
                .toList();

        long total = dtoList.size();
        long five = dtoList.stream().filter(f -> f.getRating() == 5).count();
        long four = dtoList.stream().filter(f -> f.getRating() == 4).count();
        long three = dtoList.stream().filter(f -> f.getRating() == 3).count();
        long two = dtoList.stream().filter(f -> f.getRating() == 2).count();
        long one = dtoList.stream().filter(f -> f.getRating() == 1).count();

        double avg = 0.0;
        if (total > 0) {
            double sum = dtoList.stream().mapToInt(FeedbackResponseDTO::getRating).sum();
            avg = BigDecimal.valueOf(sum / total).setScale(1, RoundingMode.HALF_UP).doubleValue();
        }

        ProductFeedbackSummaryDTO summary = new ProductFeedbackSummaryDTO();
        summary.setProductId(productId);
        summary.setAverageRating(avg);
        summary.setTotalReviews(total);
        summary.setFiveStarCount(five);
        summary.setFourStarCount(four);
        summary.setThreeStarCount(three);
        summary.setTwoStarCount(two);
        summary.setOneStarCount(one);
        summary.setFeedbacks(dtoList);

        return summary;
    }

    @Transactional(readOnly = true)
    public FeedbackResponseDTO getFeedbackByOrder(Integer orderDetailId) {
        User actor = getAuthenticatedUser(null);
        Feedback feedback = feedbackRepository.findByOrderDetailId(orderDetailId)
                .filter(review -> review.getOrderDetail().getCustomer() != null
                        && actor.getId().equals(review.getOrderDetail().getCustomer().getId()))
                .orElseThrow(() -> new RuntimeException("Đơn hàng #" + orderDetailId + " chưa có đánh giá!"));
        return mapToResponseDTO(feedback, false);
    }

    // =========================================================================
    // HELPER: XÁC THỰC ĐĂNG NHẬP & PHÂN QUYỀN
    // =========================================================================
    private User getAuthenticatedUser(Long requestedCustomerId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            throw new RuntimeException("Bạn phải đăng nhập mới có thể thực hiện chức năng đánh giá!");
        }

        User currentUser = resolveUserFromAuth(auth);
        if (currentUser == null) {
            throw new RuntimeException("Phiên đăng nhập không hợp lệ, vui lòng đăng nhập lại!");
        }

        if (requestedCustomerId != null && !currentUser.getId().equals(requestedCustomerId)) {
            throw new RuntimeException("Tài khoản đăng nhập không khớp với thông tin người gửi đánh giá!");
        }

        return currentUser;
    }

    private User resolveUserFromAuth(Authentication auth) {
        Object principal = auth.getPrincipal();
        if (principal instanceof User u) {
            return userRepository.findById(u.getId()).orElse(u);
        }

        String emailOrUsername = auth.getName();
        if (emailOrUsername != null && !emailOrUsername.isBlank()) {
            List<User> users = entityManager.createQuery(
                    "SELECT u FROM User u LEFT JOIN FETCH u.role WHERE u.email = :email",
                    User.class
            ).setParameter("email", emailOrUsername).getResultList();

            if (!users.isEmpty()) {
                return users.get(0);
            }
        }
        return null;
    }

    // =========================================================================
    // HELPER: KIỂM TRA 4 ĐIỀU KIỆN ĐƠN HÀNG ĐƯỢC PHÉP FEEDBACK
    // =========================================================================
    private String validateOrderEligibility(OrderDetail order, Long customerId, List<OrderDetailItem> items) {
        if (order.getCustomer() == null || !order.getCustomer().getId().equals(customerId)) {
            return "Bạn chỉ có thể đánh giá đơn hàng do chính tài khoản của bạn đã đặt!";
        }

        if (feedbackRepository.existsByOrderDetailId(order.getId())) {
            return "Bạn đã gửi đánh giá cho đơn hàng này trước đó rồi!";
        }

        String paymentStatus = String.valueOf(order.getPaymentStatus()).toUpperCase();
        if (!"PAID".equals(paymentStatus)) {
            return "Đơn hàng chưa hoàn tất thanh toán (PAID), chưa thể gửi đánh giá!";
        }

        if (items == null || items.isEmpty()) {
            return "Đơn hàng không có sản phẩm nào để đánh giá!";
        }

        for (OrderDetailItem item : items) {
            if (item.getStatus() != OrderItemStatus.CANCELLED && !isServed(item)) {
                return "Sản phẩm trong đơn hàng chưa được phục vụ xong, vui lòng đợi nhận đủ món trước khi đánh giá!";
            }
        }

        if (reviewableItems(items).isEmpty()) {
            return "Đơn hàng không có sản phẩm đã phục vụ để đánh giá!";
        }

        return null;
    }

    private static boolean isServed(OrderDetailItem item) {
        var status = item.getStatus();
        return status != null && REVIEW_READY_STATUSES.contains(status);
    }

    private FeedbackResponseDTO mapToResponseDTO(Feedback feedback, boolean maskContact) {
        OrderDetail order = feedback.getOrderDetail();
        User customer = order != null ? order.getCustomer() : null;

        String rawPhone = customer != null ? customer.getPhone() : null;
        String rawEmail = (feedback.getEmail() != null && !feedback.getEmail().isBlank())
                ? feedback.getEmail()
                : (customer != null ? customer.getEmail() : null);

        FeedbackResponseDTO dto = new FeedbackResponseDTO();
        dto.setId(feedback.getId());
        dto.setOrderDetailId(order != null ? order.getId() : null);
        dto.setProductId(feedback.getProductId());
        dto.setComboId(feedback.getComboId());
        dto.setCustomerId(customer != null ? customer.getId() : null);
        dto.setCustomerName(customer != null && customer.getFullName() != null ? customer.getFullName() : "Khách hàng " + StoreBrand.NAME);
        dto.setCustomerPhone(maskContact ? maskPhone(rawPhone) : rawPhone);
        dto.setEmail(maskContact ? maskEmail(rawEmail) : rawEmail);
        dto.setCustomerAvatar(customer != null ? customer.getAvatar() : null);
        dto.setRating(feedback.getRating());
        dto.setNegativeReview(feedback.getRating() != null && feedback.getRating() <= 3);
        dto.setContent(feedback.getContent());
        dto.setImageUrl(feedback.getImageUrl());
        dto.setCreatedAt(feedback.getCreatedAt());
        dto.setOrderType(order != null && order.getOrderType() != null ? String.valueOf(order.getOrderType()) : null);

        if (order != null) {
            List<OrderDetailItem> items = feedbackRepository.findItemsByOrderDetailId(order.getId());
            if (feedback.getProductId() != null) {
                items = items.stream().filter(item -> item.getProduct() != null && feedback.getProductId().equals(item.getProduct().getId())).toList();
            } else if (feedback.getComboId() != null) {
                items = items.stream().filter(item -> item.getCombo() != null && feedback.getComboId().equals(item.getCombo().getId())).toList();
            }
            dto.setOrderedItems(formatItemNames(items));
        } else {
            dto.setOrderedItems(List.of());
        }

        return dto;
    }

    private String maskPhone(String phone) {
        if (phone == null || phone.length() < 7) return null;
        return phone.substring(0, 4) + "***" + phone.substring(phone.length() - 3);
    }

    private String maskEmail(String email) {
        if (email == null || !email.contains("@")) return null;
        String[] parts = email.split("@");
        if (parts[0].length() <= 2) return "***@" + parts[1];
        return parts[0].substring(0, 2) + "***@" + parts[1];
    }

    private List<String> formatItemNames(List<OrderDetailItem> items) {
        List<String> names = new ArrayList<>();
        if (items == null) return names;

        for (OrderDetailItem item : items) {
            String status = String.valueOf(item.getStatus()).toUpperCase();
            if ("CANCELLED".equals(status)) continue;

            String productName = (item.getCombo() != null && item.getCombo().getName() != null)
                    ? item.getCombo().getName()
                    : ((item.getProduct() != null && item.getProduct().getName() != null)
                        ? item.getProduct().getName()
                        : "Sản phẩm");
            String sizePart = (item.getSizeName() != null && !item.getSizeName().isBlank())
                    ? " (" + item.getSizeName() + ")"
                    : "";
            names.add(productName + sizePart + " x" + item.getQuantity());
        }
        return names;
    }
}
