package danang_coffee_api.service.staff.StaffAttendance;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import danang_coffee_api.service.OrderSocketNotifications;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.TableStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.service.staff.TakeawayFulfillmentService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class WaiterServingService {

    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderSocketNotifications orderSocket;
    private final WaiterSupport support;
    private final TakeawayFulfillmentService takeawayFulfillment;
    @PersistenceContext private EntityManager entityManager;

    @Transactional
    public void confirmItemServed(Integer itemId, Long waiterId) {
        confirmItemServed(itemId, null, waiterId);
    }

    @Transactional
    public void confirmItemServed(Integer itemId, String source, Long waiterId) {
        User waiter = support.checkWaiterAttendance(waiterId);

        CoffeeTable table = null;
        String itemDisplayName = "";
        Long customerIdToNotify = null;
        User assignedStaff = waiter;

        boolean forceDetail = "ORDER_DETAIL".equalsIgnoreCase(source);
        boolean forceTable = "ORDER_TABLE".equalsIgnoreCase(source);

        OrderTableItem resolvedTableItem = null;
        OrderDetailItem resolvedDetailItem = null;

        if (forceDetail) {
            resolvedDetailItem = orderDetailItemRepository.findById(itemId)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy món hóa đơn ID: " + itemId));
        } else if (forceTable) {
            resolvedTableItem = orderTableItemRepository.findById(itemId)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy món tại bàn ID: " + itemId));
        } else {
            Optional<OrderTableItem> tOpt = orderTableItemRepository.findById(itemId);
            Optional<OrderDetailItem> dOpt = orderDetailItemRepository.findById(itemId);

            if (tOpt.filter(item -> item.getStatus() == OrderItemStatus.COMPLETED).isPresent()
                    && dOpt.filter(item -> item.getStatus() == OrderItemStatus.COMPLETED).isPresent()) {
                throw new IllegalArgumentException("Vui lòng chọn nguồn của món để xác nhận đúng hóa đơn.");
            }
            if (tOpt.filter(item -> item.getStatus() == OrderItemStatus.COMPLETED).isPresent()) {
                resolvedTableItem = tOpt.get();
            } else if (dOpt.filter(item -> item.getStatus() == OrderItemStatus.COMPLETED).isPresent()) {
                resolvedDetailItem = dOpt.get();
            } else if (tOpt.isPresent()) {
                resolvedTableItem = tOpt.get();
            } else if (dOpt.isPresent()) {
                resolvedDetailItem = dOpt.get();
            } else {
                throw new RuntimeException("Không tìm thấy món ID: " + itemId);
            }
        }

        if (resolvedTableItem != null) {
            OrderTable ot = resolvedTableItem.getOrderTable();
            if (ot != null && ot.getOrderType() == OrderType.TAKEAWAY) {
                throw new IllegalStateException("Đơn mang về chưa thanh toán.");
            }
            if (ot != null) lockTableSession(ot.getTable(), ot.getStartTime());
            entityManager.refresh(resolvedTableItem, LockModeType.PESSIMISTIC_WRITE);
            if (resolvedTableItem.getStatus() == OrderItemStatus.SERVED) return;
            requirePrepared(resolvedTableItem.getStatus());
            resolvedTableItem.setStatus(OrderItemStatus.SERVED);
            orderTableItemRepository.save(resolvedTableItem);

            if (ot != null) {
                if (ot.getServer() == null) {
                    ot.setServer(waiter);
                    orderTableRepository.save(ot);
                }
                assignedStaff = ot.getServer();
                table = ot.getTable();
                customerIdToNotify = ot.getCustomer() != null ? ot.getCustomer().getId() : null;
            }
            itemDisplayName = support.resolveItemDisplayName(resolvedTableItem.getProduct(), resolvedTableItem.getCombo());
        } else {
            OrderDetail od = resolvedDetailItem.getOrderDetail();
            List<OrderDetailItem> takeawayItems = null;
            if (takeawayFulfillment.lockItemIfTakeaway(resolvedDetailItem)) {
                if (resolvedDetailItem.getStatus() == OrderItemStatus.SERVED) return;
                takeawayItems = takeawayFulfillment.requireReadyToServe(od);
            } else {
                if (od != null && od.getOrderType() == OrderType.BOOKING) {
                    throw new IllegalStateException("Khách chưa check-in nhận bàn.");
                }
                if (od != null) lockTableSession(od.getTable(), od.getStartTime());
                entityManager.refresh(resolvedDetailItem, LockModeType.PESSIMISTIC_WRITE);
            }
            if (resolvedDetailItem.getStatus() == OrderItemStatus.SERVED) return;
            requirePrepared(resolvedDetailItem.getStatus());
            resolvedDetailItem.setStatus(OrderItemStatus.SERVED);
            orderDetailItemRepository.save(resolvedDetailItem);

            if (od != null) {
                if (od.getWaiter() == null) {
                    od.setWaiter(waiter);
                    orderDetailRepository.save(od);
                }
                assignedStaff = od.getWaiter();
                table = od.getTable();
                customerIdToNotify = od.getCustomer() != null ? od.getCustomer().getId() : null;
            }
            if (takeawayItems != null) takeawayFulfillment.archiveIfDelivered(od, takeawayItems);
            itemDisplayName = support.resolveItemDisplayName(resolvedDetailItem.getProduct(), resolvedDetailItem.getCombo());
        }

        if (table != null && table.getId() != null) {
            try {
                Map<String, Object> payload = new HashMap<>();
                payload.put("type", "ITEM_SERVED");
                payload.put("itemId", itemId);
                payload.put("tableId", table.getId());
                payload.put("productName", itemDisplayName);
                payload.put("status", "SERVED");
                payload.put("waiterId", assignedStaff != null ? assignedStaff.getId() : waiter.getId());
                payload.put("waiterName", support.resolveStaffName(assignedStaff != null ? assignedStaff : waiter));
                payload.put("message", "☕ Món [" + itemDisplayName + "] đã được phục vụ. Chúc quý khách ngon miệng!");

                orderSocket.publishTableActivity("DINE_IN_ITEM_SERVED", null, table.getId(),
                        table.getTableName() + " đã được phục vụ " + itemDisplayName + ".");
                orderSocket.convertAndSend("/topic/table/" + table.getId(), payload);
                orderSocket.convertAndSend("/topic/bartender", payload);
                orderSocket.convertAndSend("/topic/waiters", payload);
                orderSocket.convertAndSend("/topic/cashiers", payload);
                if (customerIdToNotify != null) {
                    orderSocket.convertAndSend("/topic/user/" + customerIdToNotify, payload);
                }
            } catch (Exception e) {
                log.warn("Lỗi gửi WebSocket confirm served: {}", e.getMessage());
            }
        }
    }

    private void requirePrepared(OrderItemStatus status) {
        if (status != OrderItemStatus.COMPLETED) throw new IllegalStateException("Chỉ xác nhận đã bưng món pha xong.");
    }

    private void lockTableSession(CoffeeTable table, java.time.LocalDateTime orderStart) {
        if (table == null) return;
        entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        if ((table.getStatus() != TableStatus.OCCUPIED && table.getStatus() != TableStatus.PAYMENT_REQUESTED)
                || table.getSessionStartTime() == null || orderStart == null
                || orderStart.isBefore(table.getSessionStartTime().minusSeconds(5))) {
            throw new IllegalStateException("Món không thuộc phiên đang phục vụ tại bàn.");
        }
    }
}
