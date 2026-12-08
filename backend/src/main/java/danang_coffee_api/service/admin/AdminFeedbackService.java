package danang_coffee_api.service.admin;

import danang_coffee_api.dto.response.admin.FeedbackGroupResponse;
import danang_coffee_api.dto.response.admin.FeedbackGroupResponse.ReviewItem;
import danang_coffee_api.dto.response.admin.FeedbackResponse;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.Feedback;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.FeedbackRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class AdminFeedbackService {

    private final FeedbackRepository feedbackRepository;
    private final BookingRepository bookingRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;

    private User getCurrentLoggedInUser() {
        String email = SecurityContextHolder.getContext().getAuthentication().getName();
        return userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy thông tin người dùng đang đăng nhập!"));
    }

    private String getUserDisplayName(User user) {
        if (user == null) return "Quản trị viên";
        if (user.getFullName() != null && !user.getFullName().trim().isEmpty()) {
            return user.getFullName().trim();
        }
        if (user.getUsername() != null && !user.getUsername().trim().isEmpty()) {
            return user.getUsername().trim();
        }
        return user.getEmail() != null ? user.getEmail() : "Quản trị viên";
    }

    private String getRoleDisplayLabel(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) {
            return "Quản trị viên";
        }
        return switch (user.getRole().getRoleName().trim().toUpperCase()) {
            case "ADMIN" -> "Admin";
            case "OWNER" -> "Chủ quán";
            case "MANAGER" -> "Quản lý";
            case "CASHIER" -> "Thu ngân";
            case "BARISTA" -> "Pha chế";
            case "WAITER" -> "Phục vụ";
            default -> "Nhân viên";
        };
    }

    @Transactional(readOnly = true)
    public List<FeedbackGroupResponse> getReviewGroups(LocalDateTime from, LocalDateTime until) {
        List<ReviewItem> rows = feedbackRepository.findReviewItems(from, until, null, null);
        Map<Integer, ReviewItem> reviewsWithoutItems = new LinkedHashMap<>();
        Set<Integer> reviewsWithItems = new HashSet<>();
        Map<ReviewGroup, Map<Integer, ReviewItem>> groups = new LinkedHashMap<>();

        for (ReviewItem row : rows) {
            if (row.productId() == null && row.comboId() == null) {
                reviewsWithoutItems.putIfAbsent(row.feedbackId(), row);
                continue;
            }
            reviewsWithItems.add(row.feedbackId());
            ReviewGroup group = row.productId() != null
                    ? new ReviewGroup("PRODUCT", row.productId(), row.productName() != null ? row.productName() : "Sản phẩm #" + row.productId())
                    : new ReviewGroup("COMBO", row.comboId(), row.comboName() != null ? row.comboName() : "Combo #" + row.comboId());
            groups.computeIfAbsent(group, ignored -> new LinkedHashMap<>()).putIfAbsent(row.feedbackId(), row);
        }
        reviewsWithoutItems.keySet().removeAll(reviewsWithItems);
        if (!reviewsWithoutItems.isEmpty()) {
            groups.put(new ReviewGroup("OTHER", null, "Hóa đơn khác"), reviewsWithoutItems);
        }
        return groups.entrySet().stream().map(entry -> {
            ReviewGroup group = entry.getKey();
            var reviews = entry.getValue().values();
            double average = reviews.stream().mapToInt(r -> r.rating() == null ? 0 : r.rating()).average().orElse(0);
            return new FeedbackGroupResponse(group.type(), group.itemId(), group.name(), reviews.size(),
                    Math.round(average * 10) / 10.0, reviews.iterator().next().createdAt());
        }).toList();
    }

    @Transactional(readOnly = true)
    public List<FeedbackResponse> getReviewGroupDetails(String type, Integer itemId, LocalDateTime from, LocalDateTime until) {
        List<Integer> feedbackIds = feedbackRepository.findReviewItems(from, until, type, itemId).stream()
                .map(ReviewItem::feedbackId).distinct().toList();
        if (feedbackIds.isEmpty()) return List.of();

        List<Feedback> feedbacks = feedbackRepository.findWithCustomers(feedbackIds);
        List<Integer> ordersWithoutPhone = feedbacks.stream().filter(f -> getCustomerPhone(f) == null)
                .map(f -> f.getOrderDetail().getId()).distinct().toList();
        Map<Integer, String> bookingPhones = new LinkedHashMap<>();
        if (!ordersWithoutPhone.isEmpty()) {
            for (Booking booking : bookingRepository.findByOrderDetail_IdIn(ordersWithoutPhone)) {
                if (booking.getCustomerPhone() != null && !booking.getCustomerPhone().isBlank()) {
                    bookingPhones.put(booking.getOrderDetail().getId(), booking.getCustomerPhone().trim());
                }
            }
        }
        return feedbacks.stream().map(feedback -> {
            FeedbackResponse response = mapToResponse(feedback);
            User customer = feedback.getOrderDetail().getCustomer();
            String phone = getCustomerPhone(feedback);
            response.setPhone(phone != null ? phone : bookingPhones.get(response.getOrderDetailId()));
            if ((response.getEmail() == null || response.getEmail().isBlank()) && customer != null) {
                response.setEmail(customer.getEmail());
            }
            return response;
        }).toList();
    }

    private String getCustomerPhone(Feedback feedback) {
        User customer = feedback.getOrderDetail().getCustomer();
        return customer == null || customer.getPhone() == null || customer.getPhone().isBlank()
                ? null : customer.getPhone().trim();
    }

    private record ReviewGroup(String type, Integer itemId, String name) {}

    @Transactional
    public void deleteFeedback(Integer feedbackId) {
        User currentUser = getCurrentLoggedInUser();
        Feedback feedback = feedbackRepository.findById(feedbackId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy nhận xét này!"));

        User customer = (feedback.getOrderDetail() != null) ? feedback.getOrderDetail().getCustomer() : null;
        int rating = feedback.getRating() != null ? feedback.getRating().intValue() : 0;
        String fallbackEmail = feedback.getEmail();

        feedbackRepository.delete(feedback);

        boolean isSelf = (customer == null || customer.getId().equals(currentUser.getId()));
        Long recipientId = isSelf ? null : customer.getId();

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String targetOwnerName = customer != null
                ? getUserDisplayName(customer)
                : (fallbackEmail != null && !fallbackEmail.isBlank() ? fallbackEmail : "Khách vãng lai");

        String actorMessage = "Bạn đã xóa đánh giá #" + feedbackId + " (" + rating + " sao) của " + targetOwnerName;
        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + actorName + ") đã xóa đánh giá #" + feedbackId + " (" + rating + " sao) của bạn";
        String systemDescription = roleLabel + " (" + actorName + ") đã xóa đánh giá #" + feedbackId
                + " (" + rating + " sao) của " + targetOwnerName;

        auditLogService.logTwoWay(
                "DELETE_FEEDBACK",
                "feedbacks",
                feedbackId,
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );
    }

    private FeedbackResponse mapToResponse(Feedback feedback) {
        // Lấy tên khách hàng từ OrderDetail (nếu có)
        String customerName = "Khách vãng lai";
        if (feedback.getOrderDetail() != null && feedback.getOrderDetail().getCustomer() != null) {
            customerName = feedback.getOrderDetail().getCustomer().getFullName(); 
        }

        return FeedbackResponse.builder()
                .id(feedback.getId())
                .orderDetailId(feedback.getOrderDetail().getId())
                .productId(feedback.getProductId())
                .comboId(feedback.getComboId())
                .customerName(customerName)
                .email(feedback.getEmail())
                .rating(feedback.getRating() != null ? feedback.getRating().intValue() : 0)
                .content(feedback.getContent())
                .imageUrl(feedback.getImageUrl())
                .createdAt(feedback.getCreatedAt())
                .build();
    }
}
