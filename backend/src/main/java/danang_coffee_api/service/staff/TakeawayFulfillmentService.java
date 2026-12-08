package danang_coffee_api.service.staff;

import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.TakeawayOrderHistory;
import danang_coffee_api.entity.TakeawayOrderHistoryItem;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.service.public_api.OrderPaymentService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class TakeawayFulfillmentService {
    private final EntityManager entityManager;
    private final OrderDetailItemRepository items;
    private final OrderPaymentService payment;

    public boolean lockIfTakeaway(OrderDetail order) {
        if (order == null || order.getOrderType() != OrderType.TAKEAWAY) return false;
        entityManager.lock(order, LockModeType.PESSIMISTIC_WRITE);
        return true;
    }

    public boolean lockItemIfTakeaway(OrderDetailItem item) {
        if (item == null || !lockIfTakeaway(item.getOrderDetail())) return false;
        entityManager.refresh(item, LockModeType.PESSIMISTIC_WRITE);
        return true;
    }

    public List<OrderDetailItem> requireReadyToServe(OrderDetail order) {
        lockIfTakeaway(order);
        if (order.getPaymentStatus() != PaymentStatus.PAID) {
            throw new IllegalStateException("Chỉ giao đơn mang về đã thanh toán.");
        }
        List<OrderDetailItem> orderItems = items.findForTakeawayFulfillment(order.getId());
        if (orderItems.isEmpty() || !allPrepared(orderItems)) {
            throw new IllegalStateException("Còn món chưa pha xong!");
        }
        return orderItems;
    }

    public void preparationUpdated(OrderDetail order) {
        List<OrderDetailItem> orderItems = items.findForTakeawayFulfillment(order.getId());
        boolean ready = allPrepared(orderItems) && orderItems.stream().anyMatch(item -> item.getStatus() == OrderItemStatus.COMPLETED);
        payment.publishTakeawayEvent(order, ready ? "TAKEAWAY_READY" : "TAKEAWAY_ITEM_COMPLETED",
                ready ? "Đơn mang về #" + order.getId() + " đã pha xong, vui lòng giao cho khách." : "", "");
    }

    public void notifyPreparationStarted(OrderDetail order, List<OrderDetailItem> startingItems,
                                         List<OrderDetailItem> orderItems) {
        if (orderItems.stream().filter(item -> !startingItems.contains(item)).anyMatch(item -> switch (item.getStatus()) {
            case PREPARING, COMPLETED, SERVED -> true;
            default -> false;
        })) return;
        payment.publishTakeawayEvent(order, "TAKEAWAY_PREPARING", "Pha chế đã bắt đầu làm đơn mang về #" + order.getId() + ".", "");
    }

    public void archiveIfDelivered(OrderDetail order, List<OrderDetailItem> orderItems) {
        boolean delivered = orderItems.stream().anyMatch(item -> item.getStatus() == OrderItemStatus.SERVED)
                && orderItems.stream().allMatch(item -> item.getStatus() == OrderItemStatus.SERVED || item.getStatus() == OrderItemStatus.CANCELLED);
        if (!delivered || entityManager.find(TakeawayOrderHistory.class, order.getId()) != null) return;
        TakeawayOrderHistory history = new TakeawayOrderHistory(order, LocalDateTime.now());
        entityManager.persist(history);
        for (OrderDetailItem item : orderItems) {
            entityManager.persist(new TakeawayOrderHistoryItem(history, item));
        }
        payment.publishTakeawayEvent(order, "TAKEAWAY_COMPLETED", "Đơn mang về #" + order.getId() + " đã giao cho khách.", "");
    }

    private boolean allPrepared(List<OrderDetailItem> orderItems) {
        return orderItems.stream().allMatch(item -> switch (item.getStatus()) {
            case COMPLETED, SERVED, CANCELLED -> true;
            default -> false;
        });
    }
}
