package danang_coffee_api.service.staff.BaristaQueueService;

import danang_coffee_api.service.ProductStockService;

import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.service.staff.TakeawayFulfillmentService;
import lombok.RequiredArgsConstructor;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.OrderCancellationNote;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class BartenderPreparationService {
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    private final OrderTableItemRepository orderTableItemRepository;
    private final OrderTableRepository orderTableRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final BookingRepository bookingRepository;
    private final OrderSocketNotifications orderSocket;
    private static final String SOURCE_DETAIL = "ORDER_DETAIL";
    private static final String SOURCE_TABLE = "ORDER_TABLE";
    private final BartenderService.BartenderSupport support;
    private final TakeawayFulfillmentService takeawayFulfillment;
    private final ProductStockService stock;

    @Transactional
    public void confirmOrder(Integer orderId, Long baristaId, String source) {
        User barista = support.checkBaristaAttendance(baristaId);
        LocalDateTime now = LocalDateTime.now();

        boolean tryDetail = source == null || source.isBlank() || SOURCE_DETAIL.equalsIgnoreCase(source);
        boolean tryTable = source == null || source.isBlank() || SOURCE_TABLE.equalsIgnoreCase(source);

        OrderDetail detailOrder = tryDetail ? orderDetailRepository.findById(orderId).orElse(null) : null;
        if (detailOrder != null) {
            if (!takeawayFulfillment.lockIfTakeaway(detailOrder)) {
                support.lockTableOrderChange(detailOrder.getTable(), detailOrder);
            }
            requirePaidTakeaway(detailOrder);
        }
        boolean isPreOrderDetail = detailOrder != null && bookingRepository.findByOrderDetailId(detailOrder.getId()).isPresent();

        if (detailOrder != null && (isPreOrderDetail || detailOrder.getTable() == null || detailOrder.getTable().getStatus() != TableStatus.EMPTY)) {
            List<OrderDetailItem> items = orderDetailItemRepository.findByOrderDetail_Id(detailOrder.getId());
            List<OrderDetailItem> startingItems = items.stream().filter(item -> item.getStatus() == OrderItemStatus.PENDING).toList();

            for (OrderDetailItem item : startingItems) {
                item.setStatus(OrderItemStatus.PREPARING);
                item.setBarista(barista);
                if (item.getPreparationStartTime() == null) {
                    item.setPreparationStartTime(now);
                }
            }

            if (!startingItems.isEmpty()) {
                orderDetailItemRepository.saveAll(startingItems);
                if (detailOrder.getOrderType() == OrderType.TAKEAWAY) {
                    takeawayFulfillment.notifyPreparationStarted(detailOrder, startingItems, items);
                }
                String orderType = isPreOrderDetail ? OrderType.BOOKING.name() : support.resolveOrderType(detailOrder.getOrderType(), detailOrder.getTable());
                broadcastOrderPreparing(detailOrder.getId(), orderType, detailOrder.getTable(), detailOrder.getCustomer(), barista);
                return;
            }
        }

        OrderTable tableOrder = tryTable ? orderTableRepository.findById(orderId).orElse(null) : null;
        if (tableOrder != null) {
            support.lockTableOrderChange(tableOrder.getTable(), tableOrder);
            requirePaidTakeaway(tableOrder);
        }
        if (tableOrder != null) {
            List<OrderTableItem> items = orderTableItemRepository.findByOrderTable_Id(tableOrder.getId());
            boolean hasPendingItems = false;

            for (OrderTableItem item : items) {
                if (item.getStatus() == OrderItemStatus.PENDING) {
                    item.setStatus(OrderItemStatus.PREPARING);
                    item.setBarista(barista);
                    if (item.getPreparationStartTime() == null) {
                        item.setPreparationStartTime(now);
                    }
                    hasPendingItems = true;
                }
            }

            if (hasPendingItems) {
                orderTableItemRepository.saveAll(items);
                String orderType = support.resolveOrderType(tableOrder.getOrderType(), tableOrder.getTable());
                broadcastOrderPreparing(tableOrder.getId(), orderType, tableOrder.getTable(), tableOrder.getCustomer(), barista);
                return;
            }
        }

        if (tableOrder == null && detailOrder == null) {
            throw new RuntimeException("Không tìm thấy bill / đơn hàng ID: " + orderId);
        }
        throw new RuntimeException("Đơn chưa có món nào sẵn sàng để bắt đầu pha.");
    }

    @Transactional
    public void startItem(Integer itemId, Long baristaId, String source) {
        User barista = support.checkBaristaAttendance(baristaId);
        LocalDateTime now = LocalDateTime.now();

        boolean tryDetail = source == null || source.isBlank() || SOURCE_DETAIL.equalsIgnoreCase(source);
        boolean tryTable = source == null || source.isBlank() || SOURCE_TABLE.equalsIgnoreCase(source);

        OrderDetailItem detailItem = tryDetail ? orderDetailItemRepository.findById(itemId).orElse(null) : null;
        if (detailItem != null) {
            if (!takeawayFulfillment.lockItemIfTakeaway(detailItem)) {
                support.lockTableOrderChange(detailItem.getOrderDetail() == null ? null : detailItem.getOrderDetail().getTable(), detailItem);
            }
            requirePaidTakeaway(detailItem.getOrderDetail());
        }
        if (detailItem != null && detailItem.getStatus() == OrderItemStatus.PENDING) {
            detailItem.setStatus(OrderItemStatus.PREPARING);
            detailItem.setBarista(barista);
            if (detailItem.getPreparationStartTime() == null) {
                detailItem.setPreparationStartTime(now);
            }
            orderDetailItemRepository.save(detailItem);

            OrderDetail order = detailItem.getOrderDetail();
            if (order != null && order.getOrderType() == OrderType.TAKEAWAY) {
                takeawayFulfillment.notifyPreparationStarted(order, List.of(detailItem), orderDetailItemRepository.findByOrderDetail_Id(order.getId()));
            }
            CoffeeTable table = order != null ? order.getTable() : null;
            User customer = order != null ? order.getCustomer() : null;
            String orderType = support.resolveOrderType(order != null ? order.getOrderType() : null, table);


            String fullProductName = support.buildFullProductName(
                    support.resolveItemDisplayName(detailItem.getProduct(), detailItem.getCombo()),
                    detailItem.getSizeName()
            );
            broadcastItemPreparing(detailItem.getId(), orderType, table, customer, fullProductName, barista);
            return;
        }

        OrderTableItem tableItem = tryTable ? orderTableItemRepository.findById(itemId).orElse(null) : null;
        if (tableItem != null) {
            support.lockTableOrderChange(tableItem.getOrderTable() == null ? null : tableItem.getOrderTable().getTable(), tableItem);
            requirePaidTakeaway(tableItem.getOrderTable());
        }
        if (tableItem != null && tableItem.getStatus() == OrderItemStatus.PENDING) {
            tableItem.setStatus(OrderItemStatus.PREPARING);
            tableItem.setBarista(barista);
            if (tableItem.getPreparationStartTime() == null) {
                tableItem.setPreparationStartTime(now);
            }
            orderTableItemRepository.save(tableItem);

            OrderTable order = tableItem.getOrderTable();
            CoffeeTable table = order != null ? order.getTable() : null;
            User customer = order != null ? order.getCustomer() : null;
            String orderType = support.resolveOrderType(order != null ? order.getOrderType() : null, table);


            String fullProductName = support.buildFullProductName(
                    support.resolveItemDisplayName(tableItem.getProduct(), tableItem.getCombo()),
                    tableItem.getSizeName()
            );
            broadcastItemPreparing(tableItem.getId(), orderType, table, customer, fullProductName, barista);
            return;
        }

        validateInvalidItemStatus(
                detailItem != null ? detailItem.getStatus() : (tableItem != null ? tableItem.getStatus() : null),
                itemId,
                "start"
        );
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void completeOrder(Integer orderId, Long baristaId, String source) {
        User barista = support.checkBaristaAttendance(baristaId);

        boolean tryDetail = source == null || source.isBlank() || SOURCE_DETAIL.equalsIgnoreCase(source);
        boolean tryTable = source == null || source.isBlank() || SOURCE_TABLE.equalsIgnoreCase(source);

        OrderDetail detailOrder = tryDetail ? orderDetailRepository.findById(orderId).orElse(null) : null;
        boolean takeaway = takeawayFulfillment.lockIfTakeaway(detailOrder);
        if (detailOrder != null) {
            if (!takeaway) support.lockTableOrderChange(detailOrder.getTable(), detailOrder);
            requirePaidTakeaway(detailOrder);
        }
        boolean isPreOrderDetail = detailOrder != null && bookingRepository.findByOrderDetailId(detailOrder.getId()).isPresent();

        if (detailOrder != null && (isPreOrderDetail || detailOrder.getTable() == null || detailOrder.getTable().getStatus() != TableStatus.EMPTY)) {
            List<OrderDetailItem> items = takeaway ? orderDetailItemRepository.findForTakeawayFulfillment(orderId)
                    : orderDetailItemRepository.findByOrderDetail_Id(detailOrder.getId());
            requireAllWorkStarted(items.stream().map(OrderDetailItem::getStatus).toList());
            List<OrderDetailItem> finished = items.stream()
                    .filter(item -> item.getStatus() == OrderItemStatus.PREPARING).toList();
            if (!finished.isEmpty()) {
                stock.consume(finished.stream().map(item -> ProductStockService.Line.of(
                        item.getProduct(), item.getCombo(), item.getQuantity())).toList(), detailOrder.getId());
                for (OrderDetailItem item : finished) {
                    item.setStatus(OrderItemStatus.COMPLETED);
                    if (item.getBarista() == null) item.setBarista(barista);
                }
                orderDetailItemRepository.saveAll(items);
                if (takeaway) {
                    takeawayFulfillment.preparationUpdated(detailOrder);
                    return;
                }
                String orderType = isPreOrderDetail ? OrderType.BOOKING.name() : support.resolveOrderType(detailOrder.getOrderType(), detailOrder.getTable());
                broadcastOrderCompleted(detailOrder.getId(), orderType, detailOrder.getTable(), detailOrder.getCustomer());
                return;
            }
        }

        OrderTable tableOrder = tryTable ? orderTableRepository.findById(orderId).orElse(null) : null;
        if (tableOrder != null) {
            support.lockTableOrderChange(tableOrder.getTable(), tableOrder);
            requirePaidTakeaway(tableOrder);
        }
        if (tableOrder != null) {
            List<OrderTableItem> items = orderTableItemRepository.findByOrderTable_Id(tableOrder.getId());
            requireAllWorkStarted(items.stream().map(OrderTableItem::getStatus).toList());
            List<OrderTableItem> finished = items.stream()
                    .filter(item -> item.getStatus() == OrderItemStatus.PREPARING).toList();
            if (!finished.isEmpty()) {
                stock.consume(finished.stream().map(item -> ProductStockService.Line.of(
                        item.getProduct(), item.getCombo(), item.getQuantity())).toList(), tableOrder.getId());
                for (OrderTableItem item : finished) {
                    item.setStatus(OrderItemStatus.COMPLETED);
                    if (item.getBarista() == null) item.setBarista(barista);
                }
                orderTableItemRepository.saveAll(items);
                String orderType = support.resolveOrderType(tableOrder.getOrderType(), tableOrder.getTable());
                broadcastOrderCompleted(tableOrder.getId(), orderType, tableOrder.getTable(), tableOrder.getCustomer());
                return;
            }
        }

        if (tableOrder == null && detailOrder == null) {
            throw new RuntimeException("Không tìm thấy bill / đơn hàng ID: " + orderId);
        }
        throw new RuntimeException("Không có món nào đang pha chế (PREPARING)! Vui lòng bấm 'Bắt đầu làm' trước.");
    }

    private void requireAllWorkStarted(List<OrderItemStatus> statuses) {
        if (statuses.contains(OrderItemStatus.PENDING)) {
            throw new IllegalStateException("Vẫn còn món đã được phục vụ xác nhận đang chờ pha. Vui lòng nhận hết trước khi hoàn thành cả bill.");
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void completeItem(Integer itemId, Long baristaId, String source) {
        User barista = support.checkBaristaAttendance(baristaId);

        boolean tryDetail = source == null || source.isBlank() || SOURCE_DETAIL.equalsIgnoreCase(source);
        boolean tryTable = source == null || source.isBlank() || SOURCE_TABLE.equalsIgnoreCase(source);

        OrderDetailItem detailItem = tryDetail ? orderDetailItemRepository.findById(itemId).orElse(null) : null;
        if (detailItem != null) {
            support.lockTableOrderChange(detailItem.getOrderDetail() == null ? null : detailItem.getOrderDetail().getTable(), detailItem);
            requirePaidTakeaway(detailItem.getOrderDetail());
        }
        boolean takeaway = takeawayFulfillment.lockItemIfTakeaway(detailItem);
        if (detailItem != null && detailItem.getStatus() == OrderItemStatus.PREPARING) {
            stock.consume(List.of(ProductStockService.Line.of(detailItem.getProduct(), detailItem.getCombo(), detailItem.getQuantity())),
                    detailItem.getOrderDetail().getId());
            detailItem.setStatus(OrderItemStatus.COMPLETED);
            if (detailItem.getBarista() == null) {
                detailItem.setBarista(barista);
            }
            orderDetailItemRepository.save(detailItem);

            OrderDetail order = detailItem.getOrderDetail();
            if (takeaway) {
                takeawayFulfillment.preparationUpdated(order);
                return;
            }
            CoffeeTable table = order != null ? order.getTable() : null;
            User customer = order != null ? order.getCustomer() : null;
            String orderType = support.resolveOrderType(order != null ? order.getOrderType() : null, table);


            String fullProductName = support.buildFullProductName(
                    support.resolveItemDisplayName(detailItem.getProduct(), detailItem.getCombo()),
                    detailItem.getSizeName()
            );
            support.broadcastItemCompleted(detailItem.getId(), order != null ? order.getId() : 0, orderType, table, customer, fullProductName);
            return;
        }

        OrderTableItem tableItem = tryTable ? orderTableItemRepository.findById(itemId).orElse(null) : null;
        if (tableItem != null) {
            support.lockTableOrderChange(tableItem.getOrderTable() == null ? null : tableItem.getOrderTable().getTable(), tableItem);
            requirePaidTakeaway(tableItem.getOrderTable());
        }
        if (tableItem != null && tableItem.getStatus() == OrderItemStatus.PREPARING) {
            stock.consume(List.of(ProductStockService.Line.of(tableItem.getProduct(), tableItem.getCombo(), tableItem.getQuantity())),
                    tableItem.getOrderTable().getId());
            tableItem.setStatus(OrderItemStatus.COMPLETED);
            if (tableItem.getBarista() == null) {
                tableItem.setBarista(barista);
            }
            orderTableItemRepository.save(tableItem);

            OrderTable order = tableItem.getOrderTable();
            CoffeeTable table = order != null ? order.getTable() : null;
            User customer = order != null ? order.getCustomer() : null;
            String orderType = support.resolveOrderType(order != null ? order.getOrderType() : null, table);


            String fullProductName = support.buildFullProductName(
                    support.resolveItemDisplayName(tableItem.getProduct(), tableItem.getCombo()),
                    tableItem.getSizeName()
            );
            support.broadcastItemCompleted(tableItem.getId(), order != null ? order.getId() : 0, orderType, table, customer, fullProductName);
            return;
        }

        validateInvalidItemStatus(
                detailItem != null ? detailItem.getStatus() : (tableItem != null ? tableItem.getStatus() : null),
                itemId,
                "complete"
        );
    }

    @Transactional
    public void cancelItem(Integer itemId, Long baristaId, String cancelReason, String source) {
        User barista = support.checkBaristaAttendance(baristaId);

        String cleanReason = OrderCancellationNote.requireReason(cancelReason);

        boolean tryDetail = source == null || source.isBlank() || SOURCE_DETAIL.equalsIgnoreCase(source);
        boolean tryTable = source == null || source.isBlank() || SOURCE_TABLE.equalsIgnoreCase(source);

        OrderDetailItem detailItem = tryDetail ? orderDetailItemRepository.findById(itemId).orElse(null) : null;
        if (detailItem != null) {
            OrderDetail order = detailItem.getOrderDetail();

            if (order != null) {
                if (order.getOrderType() == OrderType.TAKEAWAY) {
                    throw new IllegalStateException("Vui lòng xử lý yêu cầu hủy món mang về tại quầy thu ngân.");
                }
                entityManager.refresh(order, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
                if (order.getPaypalOrderId() != null && order.getPaymentStatus() != PaymentStatus.PAID)
                    throw new IllegalStateException("Bill đang thanh toán PayPal, chưa thể hủy món. Vui lòng đợi kết quả!");
            }
            if (order != null && order.getPaymentStatus() != null && order.getPaymentStatus() != PaymentStatus.UNPAID) {
                throw new RuntimeException("Không thể hủy vì đơn hàng đã được thanh toán!");
            }

            if (detailItem.getStatus() == OrderItemStatus.PENDING || detailItem.getStatus() == OrderItemStatus.PREPARING) {
                detailItem.setStatus(OrderItemStatus.CANCELLED);
                detailItem.setBarista(barista);

                String existingNote = support.stripComboDoneTag(detailItem.getNote());
                detailItem.setNote(OrderCancellationNote.withReason(existingNote, cleanReason));
                orderDetailItemRepository.save(detailItem);

                if (order != null) {
                    support.recalculateUnpaidOrderDetail(order);
                }

                CoffeeTable table = order != null ? order.getTable() : null;
                User customer = order != null ? order.getCustomer() : null;
                String orderType = support.resolveOrderType(order != null ? order.getOrderType() : null, table);


                String fullProductName = support.buildFullProductName(
                        support.resolveItemDisplayName(detailItem.getProduct(), detailItem.getCombo()),
                        detailItem.getSizeName()
                );
                broadcastItemCancelled(
                        detailItem.getId(),
                        SOURCE_DETAIL,
                        order != null ? order.getId() : 0,
                        orderType,
                        table,
                        customer,
                        fullProductName,
                        cleanReason
                );
                return;
            }
        }

        OrderTableItem tableItem = tryTable ? orderTableItemRepository.findById(itemId).orElse(null) : null;
        if (tableItem != null) {
            OrderTable order = tableItem.getOrderTable();
            CoffeeTable table = order != null ? order.getTable() : null;

            support.lockTableOrderChange(table, tableItem);
            requirePaidTakeaway(order);

            if (tableItem.getStatus() == OrderItemStatus.PENDING || tableItem.getStatus() == OrderItemStatus.PREPARING) {
                tableItem.setStatus(OrderItemStatus.CANCELLED);
                tableItem.setBarista(barista);

                String existingNote = support.stripComboDoneTag(tableItem.getNote());
                tableItem.setNote(OrderCancellationNote.withReason(existingNote, cleanReason));
                orderTableItemRepository.save(tableItem);


                User customer = order != null ? order.getCustomer() : null;
                String orderType = support.resolveOrderType(order != null ? order.getOrderType() : null, table);
                String fullProductName = support.buildFullProductName(
                        support.resolveItemDisplayName(tableItem.getProduct(), tableItem.getCombo()),
                        tableItem.getSizeName()
                );
                broadcastItemCancelled(
                        tableItem.getId(),
                        SOURCE_TABLE,
                        order != null ? order.getId() : 0,
                        orderType,
                        table,
                        customer,
                        fullProductName,
                        cleanReason
                );
                return;
            }
        }

        validateInvalidItemStatus(
                detailItem != null ? detailItem.getStatus() : (tableItem != null ? tableItem.getStatus() : null),
                itemId,
                "cancel"
        );
    }

    private void validateInvalidItemStatus(OrderItemStatus currentStatus, Integer itemId, String action) {
        if (currentStatus == null) {
            throw new RuntimeException("Không tìm thấy món ID: " + itemId);
        }
        if (currentStatus == OrderItemStatus.CANCELLED) {
            throw new RuntimeException("Món này đã bị hủy trước đó rồi!");
        }
        if (currentStatus == OrderItemStatus.IN_CART) {
            throw new RuntimeException("Món này khách chưa xác nhận đặt (đang nằm trong giỏ nháp)!");
        }
        if (currentStatus == OrderItemStatus.AWAITING_CONFIRMATION) {
            throw new IllegalStateException("Món đang chờ nhân viên phục vụ xác nhận.");
        }
        if ("start".equals(action)) {
            throw new RuntimeException("Chỉ có thể bắt đầu làm món đang ở trạng thái chờ (PENDING)!");
        }
        if ("complete".equals(action)) {
            if (currentStatus == OrderItemStatus.SERVED) {
                throw new RuntimeException("Món này đã được bưng ra bàn cho khách rồi!");
            }
            if (currentStatus == OrderItemStatus.COMPLETED) {
                throw new RuntimeException("Món này đã hoàn thành trước đó rồi!");
            }
            throw new RuntimeException("Món đang ở trạng thái chờ (PENDING), vui lòng bấm 'Bắt đầu làm' trước!");
        }
        if ("cancel".equals(action)) {
            if (currentStatus == OrderItemStatus.COMPLETED || currentStatus == OrderItemStatus.SERVED) {
                throw new RuntimeException("Món này đã làm xong hoặc đã phục vụ, không thể hủy!");
            }
        }
    }

    private void broadcastOrderPreparing(Integer orderId, String orderType, CoffeeTable table, User customer, User barista) {
        String destLabel = support.resolveDisplayDestination(orderType, table);
        String customerMsg = "👨‍🍳 Pha chế " + barista.getFullName() + " đã bắt đầu làm món, vui lòng đợi trong ít phút!";
        if (table != null && OrderType.DINE_IN.name().equals(orderType)) {
            orderSocket.publishTableActivity("DINE_IN_PREPARING", orderId, table.getId(),
                    "Pha chế đã bắt đầu làm món cho " + destLabel + ".");
        }
        try {
            if (table != null && table.getId() != null) {
                orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                        "type", "ORDER_PREPARING",
                        "orderId", orderId,
                        "orderType", orderType,
                        "message", customerMsg
                ));
            }
            if (customer != null && customer.getId() != null) {
                orderSocket.convertAndSend("/topic/customer/" + customer.getId(), Map.of(
                        "type", "ORDER_PREPARING",
                        "orderId", orderId,
                        "orderType", orderType,
                        "message", customerMsg
                ));
            }
            orderSocket.convertAndSend("/topic/waiters", Map.of(
                    "type", "ORDER_PREPARING",
                    "orderId", orderId,
                    "orderType", orderType,
                    "tableId", table != null ? table.getId() : 0,
                    "tableName", destLabel,
                    "message", "👨‍🍳 Pha chế đã bắt đầu làm đơn #" + orderId + " - " + destLabel
            ));
            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "ORDER_PREPARING",
                    "orderId", orderId,
                    "orderType", orderType,
                    "tableId", table != null ? table.getId() : 0
            ));
            orderSocket.convertAndSend("/topic/bartender", Map.of(
                    "type", "ORDER_PREPARING",
                    "orderId", orderId,
                    "orderType", orderType
            ));
        } catch (Exception e) {
            System.err.println("Lỗi gửi WebSocket confirm order: " + e.getMessage());
        }
    }

    private void broadcastItemPreparing(Integer itemId, String orderType, CoffeeTable table, User customer, String fullProductName, User barista) {
        String destLabel = support.resolveDisplayDestination(orderType, table);
        String customerMsg = "👨‍🍳 Pha chế " + barista.getFullName() + " đang làm món [" + fullProductName + "]!";
        try {
            if (table != null && table.getId() != null) {
                orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                        "type", "ITEM_PREPARING",
                        "itemId", itemId,
                        "orderType", orderType,
                        "productName", fullProductName,
                        "message", customerMsg
                ));
            }
            if (customer != null && customer.getId() != null) {
                orderSocket.convertAndSend("/topic/customer/" + customer.getId(), Map.of(
                        "type", "ITEM_PREPARING",
                        "itemId", itemId,
                        "orderType", orderType,
                        "productName", fullProductName,
                        "message", customerMsg
                ));
            }
            orderSocket.convertAndSend("/topic/waiters", Map.of(
                    "type", "ITEM_PREPARING",
                    "itemId", itemId,
                    "orderType", orderType,
                    "tableId", table != null ? table.getId() : 0,
                    "tableName", destLabel,
                    "message", "👨‍🍳 Pha chế đang làm món [" + fullProductName + "] cho " + destLabel
            ));
            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "ITEM_PREPARING",
                    "itemId", itemId,
                    "orderType", orderType,
                    "tableId", table != null ? table.getId() : 0
            ));
            orderSocket.convertAndSend("/topic/bartender", Map.of(
                    "type", "ITEM_PREPARING",
                    "itemId", itemId,
                    "orderType", orderType
            ));
        } catch (Exception e) {
            System.err.println("Lỗi gửi WebSocket start item: " + e.getMessage());
        }
    }

    private void broadcastOrderCompleted(Integer orderId, String orderType, CoffeeTable table, User customer) {
        String destLabel = support.resolveDisplayDestination(orderType, table);
        if (table != null && OrderType.DINE_IN.name().equals(orderType)) {
            orderSocket.publishTableActivity("DINE_IN_READY", orderId, table.getId(), "Món của " + destLabel + " đã pha xong.");
        }
        boolean isTakeawayOrDelivery = !"DINE_IN".equalsIgnoreCase(orderType);
        String customerMsg = isTakeawayOrDelivery
                ? "✨ Đơn hàng của bạn đã pha chế xong!"
                : "✨ Món của bạn đã pha chế xong! Nhân viên đang mang ra bàn.";
        try {
            orderSocket.convertAndSend("/topic/waiters", Map.of(
                    "type", "ORDER_COMPLETED",
                    "orderId", orderId,
                    "orderType", orderType,
                    "tableId", table != null ? table.getId() : 0,
                    "tableName", destLabel,
                    "message", "🍹 Đồ uống của " + destLabel + " (Đơn #" + orderId + ") đã hoàn thành!"
            ));
            if (table != null && table.getId() != null) {
                orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                        "type", "ORDER_READY",
                        "orderId", orderId,
                        "orderType", orderType,
                        "message", customerMsg
                ));
            }
            if (customer != null && customer.getId() != null) {
                orderSocket.convertAndSend("/topic/customer/" + customer.getId(), Map.of(
                        "type", "ORDER_READY",
                        "orderId", orderId,
                        "orderType", orderType,
                        "message", customerMsg
                ));
            }
            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "ORDER_COMPLETED",
                    "orderId", orderId,
                    "orderType", orderType,
                    "tableId", table != null ? table.getId() : 0
            ));
            orderSocket.convertAndSend("/topic/bartender", Map.of(
                    "type", "ORDER_COMPLETED",
                    "orderId", orderId,
                    "orderType", orderType
            ));
        } catch (Exception e) {
            System.err.println("Lỗi gửi WebSocket complete order: " + e.getMessage());
        }
    }

    private void broadcastItemCancelled(
            Integer itemId,
            String source,
            Integer orderId,
            String orderType,
            CoffeeTable table,
            User customer,
            String fullProductName,
            String cancelReason
    ) {
        String destLabel = support.resolveDisplayDestination(orderType, table);
        String customerMsg = "❌ Xin lỗi quý khách, món [" + fullProductName + "] đã bị hủy với lý do: " + cancelReason + ". Quý khách vui lòng chọn món khác nhé!";
        try {
            orderSocket.convertAndSend("/topic/waiters", Map.of(
                    "type", "ITEM_CANCELLED",
                    "itemId", itemId,
                    "source", source,
                    "orderId", orderId,
                    "orderType", orderType,
                    "tableId", table != null ? table.getId() : 0,
                    "tableName", destLabel,
                    "productName", fullProductName,
                    "reason", cancelReason,
                    "message", "⚠️ Pha chế ĐÃ HỦY món [" + fullProductName + "] của " + destLabel + ". Lý do: " + cancelReason
            ));

            if (table != null && table.getId() != null) {
                orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                        "type", "ITEM_CANCELLED",
                        "itemId", itemId,
                        "orderId", orderId,
                        "orderType", orderType,
                        "productName", fullProductName,
                        "reason", cancelReason,
                        "message", customerMsg
                ));
            }

            if (customer != null && customer.getId() != null) {
                orderSocket.convertAndSend("/topic/customer/" + customer.getId(), Map.of(
                        "type", "ITEM_CANCELLED",
                        "itemId", itemId,
                        "orderId", orderId,
                        "orderType", orderType,
                        "productName", fullProductName,
                        "reason", cancelReason,
                        "message", customerMsg
                ));
            }

            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "ITEM_CANCELLED",
                    "itemId", itemId,
                    "source", source,
                    "orderId", orderId,
                    "orderType", orderType,
                    "tableId", table != null ? table.getId() : 0,
                    "productName", fullProductName,
                    "reason", cancelReason,
                    "message", "⚠️ Cần cập nhật bill: Món [" + fullProductName + "] ở " + destLabel + " bị hủy. Lý do: " + cancelReason
            ));

            orderSocket.convertAndSend("/topic/bartender", Map.of(
                    "type", "ITEM_CANCELLED",
                    "itemId", itemId,
                    "source", source,
                    "orderId", orderId,
                    "orderType", orderType
            ));
        } catch (Exception e) {
            System.err.println("Lỗi gửi WebSocket cancel item: " + e.getMessage());
        }
    }
    private void requirePaidTakeaway(OrderDetail order) {
        if (order != null && bookingRepository.findByOrderDetailId(order.getId())
                .map(b -> !danang_coffee_api.service.customer.BookingSupport.canPreparePreorder(b)).orElse(false))
            throw new IllegalStateException("Chưa đến thời điểm pha chế món đặt trước.");
        if (order != null && order.getOrderType() == OrderType.TAKEAWAY
                && order.getPaymentStatus() != PaymentStatus.PAID)
            throw new IllegalStateException("Đơn mang về chưa thanh toán, không thể pha chế!");
    }

    private void requirePaidTakeaway(OrderTable order) {
        if (order != null && order.getOrderType() == OrderType.TAKEAWAY)
            throw new IllegalStateException("Đơn mang về chưa chốt hóa đơn, không thể pha chế!");
    }
}
