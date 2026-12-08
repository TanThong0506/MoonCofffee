package danang_coffee_api.service.staff.BaristaQueueService;

import danang_coffee_api.service.ProductStockService;

import danang_coffee_api.enums.OrderType;
import danang_coffee_api.dto.response.staff.BaristaComboSubItemResponse;
import danang_coffee_api.dto.response.staff.BaristaItemResponse;
import danang_coffee_api.dto.response.staff.BaristaToppingResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.service.staff.TakeawayFulfillmentService;
import lombok.RequiredArgsConstructor;
import danang_coffee_api.service.OrderSocketNotifications;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BartenderComboService {

    private final BookingRepository bookingRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderSocketNotifications orderSocket;
    private static final String SOURCE_DETAIL = "ORDER_DETAIL";
    private static final String SOURCE_TABLE = "ORDER_TABLE";
    private final BartenderService.BartenderSupport support;
    private final TakeawayFulfillmentService takeawayFulfillment;
    private final ProductStockService stock;

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public BaristaItemResponse toggleComboSubItem(
            Integer itemId,
            Integer comboItemId,
            Long baristaId,
            String source
    ) {
        User barista = support.checkBaristaAttendance(baristaId);
        LocalDateTime now = LocalDateTime.now();

        boolean tryDetail = source == null || source.isBlank() || SOURCE_DETAIL.equalsIgnoreCase(source);
        boolean tryTable = source == null || source.isBlank() || SOURCE_TABLE.equalsIgnoreCase(source);

        OrderDetailItem detailItem = tryDetail ? orderDetailItemRepository.findById(itemId).orElse(null) : null;
        if (detailItem != null) {
            boolean takeaway = takeawayFulfillment.lockItemIfTakeaway(detailItem);
            if (!takeaway) {
                support.lockTableOrderChange(detailItem.getOrderDetail() == null ? null : detailItem.getOrderDetail().getTable(), detailItem);
            }
            requirePaidTakeaway(detailItem.getOrderDetail());
            Combo combo = detailItem.getCombo();
            if (combo == null || combo.getId() == null) {
                throw new RuntimeException("Món ID " + itemId + " không phải là Combo!");
            }
            validateComboItemEditableStatus(detailItem.getStatus());

            Map<Integer, List<BaristaComboSubItemResponse>> subMap = support.loadComboSubItemsTemplate(Set.of(combo.getId()));
            List<BaristaComboSubItemResponse> subTemplates = subMap.getOrDefault(combo.getId(), Collections.emptyList());
            BaristaComboSubItemResponse targetSub = subTemplates.stream()
                    .filter(s -> Objects.equals(s.getComboItemId(), comboItemId))
                    .findFirst()
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy món thành phần ID: " + comboItemId + " trong combo [" + combo.getName() + "]!"));

            Set<Integer> doneIds = support.parseCompletedComboItemIds(detailItem.getNote());
            if (doneIds.contains(comboItemId)) {
                doneIds.remove(comboItemId);
            } else {
                doneIds.add(comboItemId);
            }

            boolean allSubItemsCompleted = !subTemplates.isEmpty() && subTemplates.stream()
                    .allMatch(s -> doneIds.contains(s.getComboItemId()));

            OrderItemStatus nextStatus = allSubItemsCompleted
                    ? OrderItemStatus.COMPLETED
                    : OrderItemStatus.PREPARING;

            String cleanNote = support.stripComboDoneTag(detailItem.getNote());
            String updatedNote = buildNoteWithComboDoneTag(cleanNote, doneIds);

            if (nextStatus == OrderItemStatus.COMPLETED) {
                stock.consume(List.of(ProductStockService.Line.of(null, combo, detailItem.getQuantity())),
                        detailItem.getOrderDetail().getId());
            }
            detailItem.setNote(updatedNote);
            detailItem.setStatus(nextStatus);
            if (detailItem.getBarista() == null) {
                detailItem.setBarista(barista);
            }
            if (detailItem.getPreparationStartTime() == null) {
                detailItem.setPreparationStartTime(now);
            }
            OrderDetailItem saved = orderDetailItemRepository.save(detailItem);

            OrderDetail order = saved.getOrderDetail();
            CoffeeTable table = order != null ? order.getTable() : null;
            User customer = order != null ? order.getCustomer() : null;
            String orderType = support.resolveOrderType(order != null ? order.getOrderType() : null, table);


            String comboFullName = support.buildFullProductName(combo.getName(), saved.getSizeName());
            if (allSubItemsCompleted && takeaway) {
                takeawayFulfillment.preparationUpdated(order);
            } else if (allSubItemsCompleted) {
                support.broadcastItemCompleted(saved.getId(), order != null ? order.getId() : 0, orderType, table, customer, comboFullName);
            } else {
                broadcastComboSubItemUpdated(
                        saved.getId(),
                        SOURCE_DETAIL,
                        order != null ? order.getId() : 0,
                        orderType,
                        table,
                        customer,
                        comboFullName,
                        targetSub.getProductName(),
                        doneIds.contains(comboItemId),
                        barista
                );
            }

            List<BaristaToppingResponse> toppings = support.loadDetailItemToppings(List.of(saved.getId()))
                    .getOrDefault(saved.getId(), Collections.emptyList());
            LocalDateTime orderTime = order != null && order.getStartTime() != null
                    ? order.getStartTime()
                    : (order != null ? order.getPaymentTime() : null);

            return support.buildBaristaResponse(
                    saved.getId(),
                    SOURCE_DETAIL,
                    order != null ? order.getId() : null,
                    orderType,
                    order != null && order.getPaymentStatus() != null ? order.getPaymentStatus().name() : PaymentStatus.UNPAID.name(),
                    false,
                    null,
                    null,
                    null,
                    order != null && order.getCustomer() != null ? order.getCustomer().getFullName() : null,
                    table,
                    saved.getProduct(),
                    combo,
                    subMap,
                    saved.getSizeName(),
                    saved.getQuantity(),
                    toppings,
                    saved.getNote(),
                    saved.getStatus(),
                    saved.getBarista(),
                    orderTime
            );
        }

        OrderTableItem tableItem = tryTable ? orderTableItemRepository.findById(itemId).orElse(null) : null;
        if (tableItem != null) {
            support.lockTableOrderChange(tableItem.getOrderTable() == null ? null : tableItem.getOrderTable().getTable(), tableItem);
            requirePaidTakeaway(tableItem.getOrderTable());
            Combo combo = tableItem.getCombo();
            if (combo == null || combo.getId() == null) {
                throw new RuntimeException("Món ID " + itemId + " không phải là Combo!");
            }
            validateComboItemEditableStatus(tableItem.getStatus());

            Map<Integer, List<BaristaComboSubItemResponse>> subMap = support.loadComboSubItemsTemplate(Set.of(combo.getId()));
            List<BaristaComboSubItemResponse> subTemplates = subMap.getOrDefault(combo.getId(), Collections.emptyList());
            BaristaComboSubItemResponse targetSub = subTemplates.stream()
                    .filter(s -> Objects.equals(s.getComboItemId(), comboItemId))
                    .findFirst()
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy món thành phần ID: " + comboItemId + " trong combo [" + combo.getName() + "]!"));

            Set<Integer> doneIds = support.parseCompletedComboItemIds(tableItem.getNote());
            if (doneIds.contains(comboItemId)) {
                doneIds.remove(comboItemId);
            } else {
                doneIds.add(comboItemId);
            }

            boolean allSubItemsCompleted = !subTemplates.isEmpty() && subTemplates.stream()
                    .allMatch(s -> doneIds.contains(s.getComboItemId()));

            OrderItemStatus nextStatus = allSubItemsCompleted
                    ? OrderItemStatus.COMPLETED
                    : OrderItemStatus.PREPARING;

            String cleanNote = support.stripComboDoneTag(tableItem.getNote());
            String updatedNote = buildNoteWithComboDoneTag(cleanNote, doneIds);

            if (nextStatus == OrderItemStatus.COMPLETED) {
                stock.consume(List.of(ProductStockService.Line.of(null, combo, tableItem.getQuantity())),
                        tableItem.getOrderTable().getId());
            }
            tableItem.setNote(updatedNote);
            tableItem.setStatus(nextStatus);
            if (tableItem.getBarista() == null) {
                tableItem.setBarista(barista);
            }
            if (tableItem.getPreparationStartTime() == null) {
                tableItem.setPreparationStartTime(now);
            }
            OrderTableItem saved = orderTableItemRepository.save(tableItem);

            OrderTable order = saved.getOrderTable();
            CoffeeTable table = order != null ? order.getTable() : null;
            User customer = order != null ? order.getCustomer() : null;
            String orderType = support.resolveOrderType(order != null ? order.getOrderType() : null, table);


            String comboFullName = support.buildFullProductName(combo.getName(), saved.getSizeName());
            if (allSubItemsCompleted) {
                support.broadcastItemCompleted(saved.getId(), order != null ? order.getId() : 0, orderType, table, customer, comboFullName);
            } else {
                broadcastComboSubItemUpdated(
                        saved.getId(),
                        SOURCE_TABLE,
                        order != null ? order.getId() : 0,
                        orderType,
                        table,
                        customer,
                        comboFullName,
                        targetSub.getProductName(),
                        doneIds.contains(comboItemId),
                        barista
                );
            }

            List<BaristaToppingResponse> toppings = support.loadTableItemToppings(List.of(saved.getId()))
                    .getOrDefault(saved.getId(), Collections.emptyList());

            return support.buildBaristaResponse(
                    saved.getId(),
                    SOURCE_TABLE,
                    order != null ? order.getId() : null,
                    orderType,
                    PaymentStatus.UNPAID.name(),
                    false,
                    null,
                    null,
                    null,
                    order != null && order.getCustomer() != null ? order.getCustomer().getFullName() : null,
                    table,
                    saved.getProduct(),
                    combo,
                    subMap,
                    saved.getSizeName(),
                    saved.getQuantity(),
                    toppings,
                    saved.getNote(),
                    saved.getStatus(),
                    saved.getBarista(),
                    order != null ? order.getStartTime() : null
            );
        }

        throw new RuntimeException("Không tìm thấy Combo ID: " + itemId + " trong hàng đợi pha chế!");
    }

    private void validateComboItemEditableStatus(OrderItemStatus status) {
        if (OrderItemStatus.isWaitingToPrepare(status)) {
            throw new IllegalStateException("Hãy chờ phục vụ xác nhận và bắt đầu pha trước khi hoàn thành món trong combo.");
        }
        if (status == null || status == OrderItemStatus.CANCELLED) {
            throw new RuntimeException("Combo này đã bị hủy!");
        }
        if (status == OrderItemStatus.IN_CART) {
            throw new RuntimeException("Combo này đang nằm trong giỏ nháp của khách!");
        }
        if (status == OrderItemStatus.COMPLETED || status == OrderItemStatus.SERVED) {
            throw new RuntimeException("Toàn bộ Combo này đã hoàn thành trước đó rồi!");
        }
    }

    private String buildNoteWithComboDoneTag(String cleanNote, Set<Integer> doneIds) {
        String base = cleanNote != null ? cleanNote.trim() : "";
        if (doneIds == null || doneIds.isEmpty()) {
            return base.length() > 255 ? base.substring(0, 255) : base;
        }
        String joinedIds = doneIds.stream()
                .map(String::valueOf)
                .collect(Collectors.joining(","));
        String tag = "[CB_DONE:" + joinedIds + "]";
        if (base.isEmpty()) {
            return tag.length() > 255 ? tag.substring(0, 255) : tag;
        }
        int maxBaseLen = 255 - tag.length() - 1;
        if (maxBaseLen <= 0) {
            return tag.substring(0, Math.min(255, tag.length()));
        }
        String safeBase = base.length() > maxBaseLen ? base.substring(0, maxBaseLen) : base;
        return safeBase + " " + tag;
    }

    private void broadcastComboSubItemUpdated(
            Integer itemId,
            String source,
            Integer orderId,
            String orderType,
            CoffeeTable table,
            User customer,
            String comboFullName,
            String subItemName,
            boolean isCompleted,
            User barista
    ) {
        String destLabel = support.resolveDisplayDestination(orderType, table);
        String actionText = isCompleted ? "đã hoàn thành" : "đang chuẩn bị lại";
        Map<String, Object> payload = Map.of(
                "type", "COMBO_SUB_ITEM_UPDATED",
                "itemId", itemId,
                "source", source,
                "orderId", orderId,
                "orderType", orderType,
                "tableId", table != null ? table.getId() : 0,
                "comboName", comboFullName,
                "subItemName", subItemName,
                "isCompleted", isCompleted,
                "message", "🧩 Pha chế " + barista.getFullName() + " " + actionText + " món [" + subItemName + "] trong [" + comboFullName + "] (" + destLabel + ")"
        );

        try {
            orderSocket.convertAndSend("/topic/bartender", payload);
            orderSocket.convertAndSend("/topic/waiters", payload);
            orderSocket.convertAndSend("/topic/cashiers", payload);
            if (table != null && table.getId() != null) {
                orderSocket.convertAndSend("/topic/table/" + table.getId(), payload);
            }
            if (customer != null && customer.getId() != null) {
                orderSocket.convertAndSend("/topic/customer/" + customer.getId(), payload);
            }
        } catch (Exception e) {
            System.err.println("Lỗi gửi WebSocket combo sub-item: " + e.getMessage());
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
