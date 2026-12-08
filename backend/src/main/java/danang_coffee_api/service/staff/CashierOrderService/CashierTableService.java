package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.UserRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import danang_coffee_api.service.staff.CashierOrderService.CashierService.CashierSupport;

@Service
@RequiredArgsConstructor
public class CashierTableService {

    private final CoffeeTableRepository tableRepository;
    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    private final OrderDetailItemRepository orderItemRepository;
    private final UserRepository userRepository;
    private final BookingRepository bookingRepository;
    private final CashierSupport support;
    private final CashierShiftService cashierShifts;

    @Transactional(readOnly = true)
    public Map<String, List<TableMapResponse>> getTableMapWithOrders(Long cashierId) {
        cashierShifts.requireOpenShiftIfCashier(support.resolveStaff(cashierId));
        return tableRepository.findByDeletedAtIsNull().stream()
                .map(this::buildTableSessionResponse)
                .collect(Collectors.groupingBy(TableMapResponse::getZone));
    }

    @Transactional(readOnly = true)
    public TableMapResponse getTableSessionDetail(Integer tableId, Long cashierId) {
        cashierShifts.requireOpenShiftIfCashier(support.resolveStaff(cashierId));
        CoffeeTable table = tableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn (ID: " + tableId + ")"));
        return buildTableSessionResponse(table);
    }

    TableMapResponse buildTableSessionResponse(CoffeeTable table) {
        String areaName = (table.getArea() != null) ? table.getArea().getAreaName() : "Khu vực chung";
        TableStatus tableStatus = table.getStatus() != null ? table.getStatus() : TableStatus.EMPTY;

        TableMapResponse.BookingSummaryResponse bookingSummary = buildActiveBookingSummaryForTable(table);

        TableMapResponse tableRes = TableMapResponse.builder()
                .id(table.getId())
                .name(table.getTableName())
                .tableName(table.getTableName())
                .zone(areaName)
                .areaName(areaName)
                .status(tableStatus.name())
                .sessionStartTime(table.getSessionStartTime())
                .bookingInfo(bookingSummary)
                .build();

        if (tableStatus == TableStatus.EMPTY) {
            tableRes.setTotalAmount(BigDecimal.ZERO);
            tableRes.setSessionTotalAmount(BigDecimal.ZERO);
            tableRes.setPaidAmount(BigDecimal.ZERO);
            tableRes.setUnpaidAmount(BigDecimal.ZERO);
            tableRes.setTotalBillsCount(0);
            tableRes.setUnpaidBillsCount(0);
            tableRes.setUnservedItemsCount(0);
            tableRes.setCanRelease(true);
            tableRes.setBills(new ArrayList<>());
            tableRes.setItems(new ArrayList<>());
            return tableRes;
        }

        List<TableMapResponse.TableBillResponse> sessionBills = new ArrayList<>();
        List<TableMapResponse.OrderItemResponse> flattenedItems = new ArrayList<>();
        int unpaidBillsCount = 0;
        int paidBillsCount = 0;
        int unservedItemsCount = 0;
        BigDecimal paidAmount = BigDecimal.ZERO;
        BigDecimal unpaidAmount = BigDecimal.ZERO;
        Integer primaryActiveOrderId = null;
        User sessionCustomer = null;
        User sessionWaiter = null;
        String activeVoucherCode = null;

        // 1. Bill tạm trên OrderTable (nếu có)
        Optional<OrderTable> activeTableOrderOpt = orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId());
        if (activeTableOrderOpt.isPresent()) {
            OrderTable order = activeTableOrderOpt.get();
            sessionCustomer = order.getCustomer();
            sessionWaiter = order.getServer();
            activeVoucherCode = order.getVoucher() != null ? order.getVoucher().getCode() : null;

            List<OrderTableItem> tableItems = orderTableItemRepository.findByOrderTable_Id(order.getId());
            Map<Integer, List<TableMapResponse.ToppingItemResponse>> topMap = support.fetchTableItemToppings(
                    tableItems.stream().map(OrderTableItem::getId).collect(Collectors.toList())
            );

            BigDecimal original = support.calculateTableItemsTotal(tableItems);
            BigDecimal finalAmt = support.calculateTableFinalAmount(order, tableItems);

            List<TableMapResponse.OrderItemResponse> billItemDtos = new ArrayList<>();
            int billUnserved = 0;
            boolean hasValidItems = false;

            for (OrderTableItem item : tableItems) {
                OrderItemStatus st = item.getStatus() != null ? item.getStatus() : OrderItemStatus.PENDING;
                if (st != OrderItemStatus.CANCELLED && st != OrderItemStatus.IN_CART) hasValidItems = true;
                if (support.isUnservedStatus(st)) {
                    billUnserved++;
                    unservedItemsCount++;
                }
                TableMapResponse.OrderItemResponse dto = support.mapTableItemToResponse(item, order.getId(), topMap);
                billItemDtos.add(dto);
                flattenedItems.add(dto);
            }

            if (hasValidItems) {
                unpaidBillsCount++;
                unpaidAmount = unpaidAmount.add(finalAmt);
                primaryActiveOrderId = order.getId();
            }

            if (!billItemDtos.isEmpty()) {
                sessionBills.add(TableMapResponse.TableBillResponse.builder()
                        .orderId(order.getId())
                        .source("ORDER_TABLE")
                        .orderType(order.getOrderType() != null ? order.getOrderType().name() : OrderType.DINE_IN.name())
                        .waiterId(order.getServer() != null ? order.getServer().getId() : null)
                        .waiterName(order.getServer() != null ? order.getServer().getFullName() : null)
                        .paymentStatus(PaymentStatus.UNPAID.name())
                        .originalTotalAmount(original)
                        .discountAmount(original.subtract(finalAmt).max(BigDecimal.ZERO))
                        .totalAmount(finalAmt)
                        .startTime(order.getStartTime())
                        .unservedCount(billUnserved)
                        .items(billItemDtos)
                        .build());
            }
        }

        // 2. Các bill chính thức trên OrderDetail trong phiên hiện tại
        for (OrderDetail order : support.fetchSessionOrderDetails(table)) {
            if (sessionCustomer == null) sessionCustomer = order.getCustomer();
            if (sessionWaiter == null) sessionWaiter = order.getWaiter();
            if (activeVoucherCode == null && order.getVoucher() != null) activeVoucherCode = order.getVoucher().getCode();

            PaymentStatus pStatus = order.getPaymentStatus() != null ? order.getPaymentStatus() : PaymentStatus.UNPAID;
            BigDecimal original = order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO;
            BigDecimal finalAmt = order.getFinalAmount() != null ? order.getFinalAmount() : original;

            List<OrderDetailItem> dItems = orderItemRepository.findByOrderDetail_Id(order.getId());
            Map<Integer, List<TableMapResponse.ToppingItemResponse>> topMap = support.fetchDetailItemToppings(
                    dItems.stream().map(OrderDetailItem::getId).collect(Collectors.toList())
            );

            List<TableMapResponse.OrderItemResponse> billItemDtos = new ArrayList<>();
            int billUnserved = 0;
            boolean hasValidItems = false;

            for (OrderDetailItem item : dItems) {
                OrderItemStatus st = item.getStatus() != null ? item.getStatus() : OrderItemStatus.PENDING;
                if (st != OrderItemStatus.CANCELLED && st != OrderItemStatus.IN_CART) hasValidItems = true;
                if (support.isUnservedStatus(st)) {
                    billUnserved++;
                    unservedItemsCount++;
                }
                TableMapResponse.OrderItemResponse dto = support.mapDetailItemToResponse(item, order.getId(), pStatus.name(), topMap);
                billItemDtos.add(dto);
                flattenedItems.add(dto);
            }

            if (PaymentStatus.isFullyPaid(pStatus)) {
                paidBillsCount++;
                paidAmount = paidAmount.add(finalAmt);
            } else if (hasValidItems) {
                unpaidBillsCount++;
                unpaidAmount = unpaidAmount.add(finalAmt);
                if (primaryActiveOrderId == null) primaryActiveOrderId = order.getId();
            }

            sessionBills.add(TableMapResponse.TableBillResponse.builder()
                    .orderId(order.getId())
                    .source("ORDER_DETAIL")
                    .orderType(order.getOrderType() != null ? order.getOrderType().name() : OrderType.DINE_IN.name())
                    .waiterId(order.getWaiter() != null ? order.getWaiter().getId() : null)
                    .waiterName(order.getWaiter() != null ? order.getWaiter().getFullName() : null)
                    .paymentStatus(pStatus.name())
                    .paymentMethod(order.getPaymentMethod() != null ? order.getPaymentMethod().name() : null)
                    .cashRequested(order.hasCashPaymentRequest())
                    .paypalPending(pStatus == PaymentStatus.UNPAID && order.getPaypalOrderId() != null)
                    .paypalOrderId(pStatus == PaymentStatus.UNPAID ? order.getPaypalOrderId() : null)
                    .originalTotalAmount(original)
                    .discountAmount(original.subtract(finalAmt).max(BigDecimal.ZERO))
                    .totalAmount(finalAmt)
                    .startTime(order.getStartTime())
                    .paymentTime(order.getPaymentTime())
                    .unservedCount(billUnserved)
                    .items(billItemDtos)
                    .build());
        }

        if (primaryActiveOrderId == null && !sessionBills.isEmpty()) {
            primaryActiveOrderId = sessionBills.get(0).getOrderId();
        }

        if (sessionCustomer == null && bookingSummary != null && bookingSummary.getCustomerId() != null) {
            sessionCustomer = userRepository.findById(bookingSummary.getCustomerId()).orElse(null);
        }

        BigDecimal sessionTotalAmount = paidAmount.add(unpaidAmount);
        String aggregatedPaymentStatus = sessionBills.isEmpty() ? null
                : (unpaidBillsCount > 0 && paidAmount.compareTo(BigDecimal.ZERO) > 0) ? PaymentStatus.PARTIALLY_PAID.name()
                : (unpaidBillsCount > 0) ? PaymentStatus.UNPAID.name()
                : PaymentStatus.PAID.name();

        if (sessionWaiter != null) {
            tableRes.setWaiterId(sessionWaiter.getId());
            tableRes.setWaiterName(sessionWaiter.getFullName());
        }
        if (sessionCustomer != null) {
            tableRes.setCustomerId(sessionCustomer.getId());
            tableRes.setCustomerName(sessionCustomer.getFullName() != null && !sessionCustomer.getFullName().isBlank()
                    ? sessionCustomer.getFullName()
                    : (sessionCustomer.getEmail() != null ? sessionCustomer.getEmail() : sessionCustomer.getPhone()));
            tableRes.setCustomerPhone(sessionCustomer.getPhone());
            tableRes.setCustomerEmail(sessionCustomer.getEmail());
        }

        tableRes.setVoucherCode(activeVoucherCode);
        tableRes.setActiveOrderId(primaryActiveOrderId);
        tableRes.setTotalAmount(unpaidAmount.compareTo(BigDecimal.ZERO) > 0 ? unpaidAmount : sessionTotalAmount);
        tableRes.setSessionTotalAmount(sessionTotalAmount);
        tableRes.setPaidAmount(paidAmount);
        tableRes.setUnpaidAmount(unpaidAmount);
        tableRes.setPaymentStatus(aggregatedPaymentStatus);
        tableRes.setTotalBillsCount(paidBillsCount);
        tableRes.setUnpaidBillsCount(unpaidBillsCount);
        tableRes.setUnservedItemsCount(unservedItemsCount);
        tableRes.setCanRelease(unpaidBillsCount == 0 && unservedItemsCount == 0);
        tableRes.setReleaseBlockReason(unpaidBillsCount > 0
                ? "Bàn vẫn còn " + unpaidBillsCount + " đơn chưa thanh toán."
                : (unservedItemsCount > 0 ? "Hóa đơn đã thanh toán nhưng còn " + unservedItemsCount + " món chưa phục vụ xong." : null));
        tableRes.setBills(sessionBills);
        tableRes.setItems(flattenedItems);
        return tableRes;
    }

    private TableMapResponse.BookingSummaryResponse buildActiveBookingSummaryForTable(CoffeeTable table) {
        if (table == null || table.getId() == null) return null;
        LocalDateTime now = LocalDateTime.now();

        return bookingRepository.findAll().stream()
                .filter(b -> b.getTable() != null && Objects.equals(b.getTable().getId(), table.getId()))
                .filter(b -> !b.isUnpaidPayPalBooking())
                .filter(b -> b.getStatus() == BookingStatus.APPROVED || b.getStatus() == BookingStatus.PENDING)
                .filter(b -> b.getBookingTime() != null
                        && !b.getBookingTime().plusMinutes(30).isBefore(now)
                        && !b.getBookingTime().isAfter(now.plusHours(4)))
                .min(Comparator.comparing(Booking::getBookingTime))
                .map(b -> TableMapResponse.BookingSummaryResponse.builder()
                        .bookingId(b.getId())
                        .customerId(b.getCustomer() != null ? b.getCustomer().getId() : null)
                        .customerName(b.getCustomerName() != null ? b.getCustomerName()
                                : (b.getCustomer() != null ? b.getCustomer().getFullName() : "Khách đặt bàn"))
                        .customerPhone(b.getCustomerPhone() != null ? b.getCustomerPhone()
                                : (b.getCustomer() != null ? b.getCustomer().getPhone() : null))
                        .bookingTime(b.getBookingTime())
                        .holdUntilTime(b.getBookingTime().plusMinutes(30))
                        .numberOfPeople(b.getNumberOfPeople())
                        .status(b.getStatus().name())
                        .paymentMethod(b.getPaymentMethod() != null ? b.getPaymentMethod().name() : null)
                        .paymentStatus(b.getPaymentStatus() != null ? b.getPaymentStatus().name() : PaymentStatus.UNPAID.name())
                        .note(b.getNote())
                        .hasPreOrder(b.getOrderDetail() != null)
                        .orderDetailId(b.getOrderDetail() != null ? b.getOrderDetail().getId() : null)
                        .finalAmount(b.getFinalAmount() != null ? b.getFinalAmount() : BigDecimal.ZERO)
                        .build())
                .orElse(null);
    }
}
