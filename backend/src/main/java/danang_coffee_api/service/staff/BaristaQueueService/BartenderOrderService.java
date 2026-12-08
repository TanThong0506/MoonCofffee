package danang_coffee_api.service.staff.BaristaQueueService;

import danang_coffee_api.dto.response.staff.BaristaBillResponse;
import danang_coffee_api.dto.response.staff.BaristaComboSubItemResponse;
import danang_coffee_api.dto.response.staff.BaristaItemResponse;
import danang_coffee_api.dto.response.staff.BaristaToppingResponse;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.service.customer.BookingSupport;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class BartenderOrderService {

    private final OrderTableItemRepository orderTableItemRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final BookingRepository bookingRepository;
    private static final String SOURCE_DETAIL = "ORDER_DETAIL";
    private static final String SOURCE_TABLE = "ORDER_TABLE";
    private final BartenderService.BartenderSupport support;

    @Transactional(readOnly = true)
    public List<BaristaItemResponse> getPendingAndPreparingItems(Long baristaId) {
        support.checkBaristaAttendance(baristaId);

        List<BaristaItemResponse> combinedList = new ArrayList<>();

        List<OrderItemStatus> activeStatuses = List.of(
                OrderItemStatus.PENDING,
                OrderItemStatus.PREPARING,
                OrderItemStatus.COMPLETED
        );

        // 1. Lấy món & combo từ order_detail_items
        List<OrderDetailItem> detailItems = orderDetailItemRepository.findItemsInActiveBills(activeStatuses);
        List<Integer> detailItemIds = detailItems.stream()
                .map(OrderDetailItem::getId)
                .filter(Objects::nonNull)
                .toList();
        Map<Integer, List<BaristaToppingResponse>> detailToppingsMap = support.loadDetailItemToppings(detailItemIds);

        // 2. Lấy món & combo từ order_table_items
        List<OrderTableItem> tableItems = orderTableItemRepository.findItemsInActiveBills(activeStatuses);
        List<Integer> tableItemIds = tableItems.stream()
                .map(OrderTableItem::getId)
                .filter(Objects::nonNull)
                .toList();
        Map<Integer, List<BaristaToppingResponse>> tableToppingsMap = support.loadTableItemToppings(tableItemIds);

        // 3. Gom toàn bộ comboId xuất hiện trong hàng đợi để load món con 1 lần duy nhất
        Set<Integer> allComboIds = new HashSet<>();
        for (OrderDetailItem item : detailItems) {
            if (item.getCombo() != null && item.getCombo().getId() != null) {
                allComboIds.add(item.getCombo().getId());
            }
        }
        for (OrderTableItem item : tableItems) {
            if (item.getCombo() != null && item.getCombo().getId() != null) {
                allComboIds.add(item.getCombo().getId());
            }
        }
        Map<Integer, List<BaristaComboSubItemResponse>> comboSubItemsTemplateMap = support.loadComboSubItemsTemplate(allComboIds);

        // Build danh sách từ order_detail_items
        for (OrderDetailItem item : detailItems) {
            if (item.getOrderDetail() == null) continue;
            OrderDetail order = item.getOrderDetail();
            if (order.getOrderType() == OrderType.DELIVERY) continue;
            if (order.getOrderType() == OrderType.TAKEAWAY && order.getPaymentStatus() != PaymentStatus.PAID) continue;
            CoffeeTable table = order.getTable();

            Booking linkedBooking = bookingRepository.findByOrderDetailId(order.getId()).orElse(null);
            boolean isPreOrder = linkedBooking != null;
            if (!isPreOrder && order.getOrderType() == null && table == null && order.getPaymentStatus() != PaymentStatus.PAID) continue;
            if (isPreOrder && !BookingSupport.canPreparePreorder(linkedBooking)) continue;
            if (isPreOrder && order.getOrderType() == OrderType.DINE_IN && table != null
                    && (table.getStatus() == TableStatus.EMPTY || table.getSessionStartTime() == null
                    || (order.getStartTime() != null && order.getStartTime().isBefore(table.getSessionStartTime().minusSeconds(5))))) continue;

            LocalDateTime orderTime = order.getStartTime() != null ? order.getStartTime() : order.getPaymentTime();

            if (!isPreOrder) {
                if (table != null) {
                    if (table.getStatus() == TableStatus.EMPTY) {
                        continue;
                    }
                    // Bỏ qua hóa đơn của lượt khách cũ trước thời điểm mở bàn hiện tại
                    if (table.getSessionStartTime() != null && orderTime != null
                            && orderTime.isBefore(table.getSessionStartTime().minusSeconds(5))) {
                        continue;
                    }
                }
            }

            String resolvedOrderType = isPreOrder
                    ? OrderType.BOOKING.name()
                    : support.resolveOrderType(order.getOrderType(), table);

            String customerName = null;
            if (linkedBooking != null && linkedBooking.getCustomerName() != null && !linkedBooking.getCustomerName().isBlank()) {
                customerName = linkedBooking.getCustomerName();
            } else if (order.getCustomer() != null) {
                customerName = order.getCustomer().getFullName();
            }

            List<BaristaToppingResponse> itemToppings = detailToppingsMap.getOrDefault(item.getId(), Collections.emptyList());

            combinedList.add(support.buildBaristaResponse(
                    item.getId(),
                    SOURCE_DETAIL,
                    order.getId(),
                    resolvedOrderType,
                    order.getPaymentStatus() != null ? order.getPaymentStatus().name() : PaymentStatus.UNPAID.name(),
                    isPreOrder,
                    linkedBooking != null ? linkedBooking.getId() : null,
                    linkedBooking != null ? linkedBooking.getBookingTime() : null,
                    linkedBooking != null && linkedBooking.getStatus() != null ? linkedBooking.getStatus().name() : null,
                    customerName,
                    table,
                    item.getProduct(),
                    item.getCombo(),
                    comboSubItemsTemplateMap,
                    item.getSizeName(),
                    item.getQuantity(),
                    itemToppings,
                    item.getNote(),
                    item.getStatus(),
                    item.getBarista(),
                    orderTime
            ));
        }

        // Đơn mang về chỉ vào hàng đợi từ hóa đơn đã thanh toán.
        for (OrderTableItem item : tableItems) {
            if (item.getOrderTable() == null) continue;
            OrderTable order = item.getOrderTable();
            if (order.getOrderType() == OrderType.TAKEAWAY || order.getOrderType() == OrderType.DELIVERY) continue;
            CoffeeTable table = order.getTable();
            if (table == null) continue;

            if (table.getStatus() == TableStatus.EMPTY || table.getStatus() == TableStatus.RESERVED
                    || (table.getSessionStartTime() != null && order.getStartTime() != null
                    && order.getStartTime().isBefore(table.getSessionStartTime().minusSeconds(5)))) {
                continue;
            }

            String resolvedOrderType = support.resolveOrderType(order.getOrderType(), table);
            String customerName = order.getCustomer() != null ? order.getCustomer().getFullName() : null;
            List<BaristaToppingResponse> itemToppings = tableToppingsMap.getOrDefault(item.getId(), Collections.emptyList());

            combinedList.add(support.buildBaristaResponse(
                    item.getId(),
                    SOURCE_TABLE,
                    order.getId(),
                    resolvedOrderType,
                    PaymentStatus.UNPAID.name(),
                    false,
                    null,
                    null,
                    null,
                    customerName,
                    table,
                    item.getProduct(),
                    item.getCombo(),
                    comboSubItemsTemplateMap,
                    item.getSizeName(),
                    item.getQuantity(),
                    itemToppings,
                    item.getNote(),
                    item.getStatus(),
                    item.getBarista(),
                    order.getStartTime()
            ));
        }

        Set<String> openBills = new HashSet<>();
        for (BaristaItemResponse item : combinedList) {
            if (!OrderItemStatus.SERVED.name().equals(item.getStatus()) && !OrderItemStatus.CANCELLED.name().equals(item.getStatus())) {
                openBills.add(billKey(item));
            }
        }
        combinedList.removeIf(item -> !openBills.contains(billKey(item)));
        combinedList.sort(Comparator.comparing(
                BaristaItemResponse::getOrderTime,
                Comparator.nullsLast(Comparator.naturalOrder())
        ));

        return combinedList;
    }

    private String billKey(BaristaItemResponse item) {
        return item.getSource() + "_" + item.getOrderId();
    }

    @Transactional(readOnly = true)
    public List<BaristaBillResponse> getPendingBills(Long baristaId) {
        List<BaristaItemResponse> flatItems = getPendingAndPreparingItems(baristaId);
        Map<String, BaristaBillResponse> billMap = new LinkedHashMap<>();

        for (BaristaItemResponse item : flatItems) {
            String key = billKey(item);
            BaristaBillResponse bill = billMap.computeIfAbsent(key, k -> BaristaBillResponse.builder()
                    .orderId(item.getOrderId())
                    .source(item.getSource())
                    .orderType(item.getOrderType())
                    .orderTypeLabel(item.getOrderTypeLabel())
                    .paymentStatus(item.getPaymentStatus())
                    .isPreOrder(item.getIsPreOrder())
                    .bookingId(item.getBookingId())
                    .bookingTime(item.getBookingTime())
                    .bookingStatus(item.getBookingStatus())
                    .customerName(item.getCustomerName())
                    .tableId(item.getTableId())
                    .tableName(item.getTableName())
                    .areaName(item.getAreaName())
                    .orderTime(item.getOrderTime())
                    .totalItemsCount(0)
                    .pendingCount(0)
                    .preparingCount(0)
                    .completedCount(0)
                    .items(new ArrayList<>())
                    .build()
            );

            bill.getItems().add(item);
            bill.setTotalItemsCount(bill.getTotalItemsCount() + 1);

            String st = item.getStatus();
            if (OrderItemStatus.PENDING.name().equals(st)) {
                bill.setPendingCount(bill.getPendingCount() + 1);
            } else if (OrderItemStatus.PREPARING.name().equals(st)) {
                bill.setPreparingCount(bill.getPreparingCount() + 1);
            } else if (OrderItemStatus.COMPLETED.name().equals(st)) {
                bill.setCompletedCount(bill.getCompletedCount() + 1);
            }
        }

        return new ArrayList<>(billMap.values());
    }
}
