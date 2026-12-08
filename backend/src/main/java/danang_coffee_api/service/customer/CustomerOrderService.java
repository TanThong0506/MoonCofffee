package danang_coffee_api.service.customer;

import danang_coffee_api.dto.response.customer.CustomerHistoryPage;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.FeedbackRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CustomerOrderService {

    private final OrderDetailRepository orderDetailRepository;
    private final UserRepository userRepository;
    private final PublicOrderSupport orderSupport;
    private final FeedbackRepository feedbackRepository;

    public enum ReviewFilter { ALL, REVIEWED, UNREVIEWED }

    // ========================================================================
    // 1. LẤY DANH SÁCH LỊCH SỬ HÓA ĐƠN CỦA TÀI KHOẢN
    // ========================================================================
    @Transactional(readOnly = true)
    public CustomerHistoryPage<CustomerOrderResponse> getMyOrders(
            String email, int page, ReviewFilter review, Integer highlightedId) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy thông tin tài khoản!"));

        Boolean reviewed = switch (review) {
            case ALL -> null;
            case REVIEWED -> true;
            case UNREVIEWED -> false;
        };
        var orders = orderDetailRepository.findCustomerHistory(
                user.getId(), PaymentStatus.FULLY_PAID, reviewed, highlightedId, CustomerHistoryPage.request(page));

        Map<Integer, Integer> ratings = new HashMap<>();
        if (orders.hasContent()) {
            var ids = orders.getContent().stream().map(OrderDetail::getId).toList();
            feedbackRepository.findRatingsForOrders(ids)
                    .forEach(entry -> ratings.put(entry.getOrderId(), entry.getRating()));
        }
        return CustomerHistoryPage.from(orders.map(order -> orderSupport.orderSummary(order)
                .feedbackRating(ratings.get(order.getId()))
                .build()));
    }

    // ========================================================================
    // 2. XEM CHI TIẾT 1 HÓA ĐƠN CỦA TÀI KHOẢN
    // ========================================================================
    @Transactional(readOnly = true)
    public CustomerOrderResponse getOrderDetailById(String email, Integer orderId) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy thông tin tài khoản!"));

        OrderDetail order = orderDetailRepository.findById(orderId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn có ID: " + orderId));

        if (order.getCustomer() == null || !order.getCustomer().getId().equals(user.getId())) {
            throw new RuntimeException("Bạn không có quyền truy cập thông tin hóa đơn này!");
        }
        if (!PaymentStatus.isFullyPaid(order.getPaymentStatus())) {
            throw new IllegalArgumentException("Đơn này chưa thanh toán đầy đủ.");
        }

        return orderSupport.mapDetailToResponse(order);
    }
}
