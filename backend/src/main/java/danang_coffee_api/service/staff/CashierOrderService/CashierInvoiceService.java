package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.dto.response.staff.CashierShiftInvoicesResponse;
import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.annotation.Transactional;
import danang_coffee_api.service.staff.CashierOrderService.CashierService.CashierSupport;

@Service
@RequiredArgsConstructor
public class CashierInvoiceService {

    private static final String INVOICE_TIME = "COALESCE(o.paymentTime, o.startTime)";
    private static final String SHIFT_INVOICE_FILTER =
            "o.paymentStatus IN :fullyPaid AND " + INVOICE_TIME + " BETWEEN :opened AND :now";
    private static final String SHIFT_INVOICE_HEADERS = """
            SELECT o FROM OrderDetail o
            LEFT JOIN FETCH o.table t
            LEFT JOIN FETCH t.area
            LEFT JOIN FETCH o.customer
            LEFT JOIN FETCH o.cashier
            LEFT JOIN FETCH o.voucher
            WHERE
            """;
    // Staff payment polling can also look up an unsettled order assigned to this cashier.
    private static final String SHIFT_PENDING_ORDER_FILTER = """
            (o.paymentStatus IS NULL OR o.paymentStatus NOT IN :fullyPaid)
            AND ((waiter.id = :staff AND o.startTime BETWEEN :opened AND :now)
                 OR (cashier.id = :staff AND COALESCE(o.paypalCreatedAt, o.startTime) BETWEEN :opened AND :now))
            """;

    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderItemRepository;
    private final CashierSupport support;
    private final CashierShiftService cashierShifts;

    @PersistenceContext
    private EntityManager entityManager;

    public InvoiceResponse generateInvoice(OrderDetail order) {
        List<OrderDetailItem> items = order != null
                ? orderItemRepository.findByOrderDetail_Id(order.getId())
                : Collections.emptyList();
        return generateInvoice(order, items);
    }

    InvoiceResponse generateInvoice(OrderDetail order, List<OrderDetailItem> sourceItems) {
        List<InvoiceResponse.InvoiceItem> items = Collections.emptyList();
        if (sourceItems != null) {
            Map<Integer, List<TableMapResponse.ToppingItemResponse>> toppingMap = support.fetchDetailItemToppings(
                    sourceItems.stream().map(OrderDetailItem::getId).collect(Collectors.toList())
            );

            items = sourceItems.stream()
                    .filter(item -> item.getStatus() != OrderItemStatus.CANCELLED && item.getStatus() != OrderItemStatus.IN_CART)
                    .map(item -> {
                        String baseName = support.resolveItemDisplayName(item.getProduct(), item.getCombo());
                        String displayProduct = (item.getSizeName() != null && !item.getSizeName().isBlank())
                                ? baseName + " (" + item.getSizeName() + ")"
                                : baseName;

                        List<TableMapResponse.ToppingItemResponse> tops = toppingMap.getOrDefault(item.getId(), Collections.emptyList());
                        if (!tops.isEmpty()) {
                            String topSuffix = tops.stream()
                                    .map(t -> t.getToppingName() + (t.getQuantity() != null && t.getQuantity() > 1 ? " x" + t.getQuantity() : ""))
                                    .collect(Collectors.joining(", "));
                            displayProduct += " [+" + topSuffix + "]";
                        }

                        BigDecimal price = item.getPrice() != null ? item.getPrice() : BigDecimal.ZERO;
                        BigDecimal toppingUnit = tops.stream()
                                .map(t -> (t.getPrice() == null ? BigDecimal.ZERO : t.getPrice())
                                        .multiply(BigDecimal.valueOf(t.getQuantity() == null ? 1 : t.getQuantity())))
                                .reduce(BigDecimal.ZERO, BigDecimal::add);
                        int qty = item.getQuantity() != null ? item.getQuantity() : 1;
                        return InvoiceResponse.InvoiceItem.builder()
                                .itemId(item.getId())
                                .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                                .comboId(item.getCombo() != null ? item.getCombo().getId() : null)
                                .isCombo(item.getCombo() != null)
                                .productName(displayProduct)
                                .quantity(qty)
                                .price(price)
                                .subTotal(price.add(toppingUnit).multiply(BigDecimal.valueOf(qty)))
                                .status(item.getStatus() != null ? item.getStatus().name() : null)
                                .note(item.getNote())
                                .build();
                    })
                    .collect(Collectors.toList());
        }

        String displayTableName = "Mang đi";
        String areaName = null;
        if (order != null && order.getTable() != null) {
            displayTableName = order.getTable().getTableName() != null
                    ? order.getTable().getTableName()
                    : ("Bàn " + order.getTable().getId());
            if (order.getTable().getArea() != null) areaName = order.getTable().getArea().getAreaName();
        } else if (order != null && order.getOrderType() == OrderType.DELIVERY) {
            displayTableName = "Giao hàng";
        }

        String customerName = "Khách lẻ";
        if (order != null && order.getCustomer() != null) {
            customerName = (order.getCustomer().getFullName() != null && !order.getCustomer().getFullName().isBlank())
                    ? order.getCustomer().getFullName()
                    : (order.getCustomer().getEmail() != null ? order.getCustomer().getEmail() : order.getCustomer().getPhone());
        }

        String cashierName = (order != null && order.getCashier() != null && order.getCashier().getFullName() != null)
                ? order.getCashier().getFullName()
                : "Thu ngân";

        BigDecimal totalAmt = order != null && order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO;
        BigDecimal finalAmt = order != null && order.getFinalAmount() != null ? order.getFinalAmount() : totalAmt;

        return InvoiceResponse.builder()
                .orderId(order != null ? order.getId() : null)
                .source("ORDER_DETAIL")
                .tableName(displayTableName)
                .areaName(areaName)
                .cashierName(cashierName)
                .cashierId(order != null && order.getCashier() != null ? order.getCashier().getId() : null)
                .customerName(customerName)
                .startTime(order != null ? order.getStartTime() : null)
                .paymentTime(order != null ? order.getPaymentTime() : null)
                .totalAmount(totalAmt)
                .discountPercent(order != null ? order.getDiscountPercent() : BigDecimal.ZERO)
                .discountAmount(totalAmt.subtract(finalAmt).max(BigDecimal.ZERO))
                .voucherCode(order != null && order.getVoucher() != null ? order.getVoucher().getCode() : null)
                .finalAmount(finalAmt)
                .paymentMethod(order != null && order.getPaymentMethod() != null ? order.getPaymentMethod().name() : PaymentMethod.CASH.name())
                .paymentStatus(order != null && order.getPaymentStatus() != null ? order.getPaymentStatus().name() : PaymentStatus.UNPAID.name())
                .paymentReference(order != null && order.getPaymentMethod() == PaymentMethod.PAYPAL
                        && PaymentStatus.isFullyPaid(order.getPaymentStatus())
                        ? (order.getPaypalCaptureId() != null ? order.getPaypalCaptureId() : order.getPaypalOrderId()) : null)
                .cashReceived(order != null ? order.getCashReceived() : null)
                .cashChange(order != null ? order.getCashChange() : null)
                .items(items)
                .build();
    }

    @Transactional(readOnly = true)
    public InvoiceResponse getInvoiceByOrderId(Integer orderId, Long cashierId, String source) {
        if (!"ORDER_DETAIL".equals(source)) {
            throw new IllegalArgumentException("Nguồn hóa đơn không hợp lệ.");
        }
        User staff = support.resolveStaff(cashierId);
        LocalDateTime now = LocalDateTime.now();
        OrderDetail order = cashierShifts.isCashier(staff)
                ? shiftQuery("SELECT o FROM OrderDetail o WHERE " + SHIFT_INVOICE_FILTER + " AND o.id = :id",
                        cashierShifts.requireOpenShift(staff), now)
                        .setParameter("id", orderId)
                        .getResultStream().findFirst().orElseThrow(this::invoiceOutsideShift)
                : findOrderForStaff(orderId, staff);
        if (!PaymentStatus.isFullyPaid(order.getPaymentStatus())) {
            throw new IllegalArgumentException("Đơn này chưa thanh toán đầy đủ.");
        }
        return generateInvoice(order);
    }

    OrderDetail findOrderForStaff(Integer orderId, User staff) {
        if (cashierShifts.isCashier(staff)) {
            LocalDateTime now = LocalDateTime.now();
            Attendance shift = cashierShifts.requireOpenShift(staff);
            return shiftQuery("""
                    SELECT o FROM OrderDetail o LEFT JOIN o.waiter waiter LEFT JOIN o.cashier cashier
                    WHERE o.id = :id AND ((%s) OR (%s))
                    """.formatted(SHIFT_INVOICE_FILTER, SHIFT_PENDING_ORDER_FILTER), shift, now)
                    .setParameter("staff", staff.getId()).setParameter("id", orderId)
                    .getResultStream().findFirst().orElseThrow(this::invoiceOutsideShift);
        }
        return orderDetailRepository.findById(orderId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn hàng với ID: " + orderId));
    }

    @Transactional(readOnly = true)
    public CashierShiftInvoicesResponse getCurrentShiftInvoices() {
        User staff = support.resolveStaff(null);
        LocalDateTime now = LocalDateTime.now();
        Attendance shift = cashierShifts.requireOpenShift(staff);
        var schedule = shift.getStaffSchedule();
        return new CashierShiftInvoicesResponse(schedule == null ? null : schedule.getId(),
                schedule == null ? null : schedule.getShiftName(), shift.getCheckIn(), now,
                shiftOrders(shift, now).stream().map(order -> generateInvoice(order, null)).toList());
    }

    private AccessDeniedException invoiceOutsideShift() {
        return new AccessDeniedException("Hóa đơn không nằm trong khung giờ ca đang mở.");
    }

    private jakarta.persistence.TypedQuery<OrderDetail> shiftQuery(String jpql, Attendance shift, LocalDateTime now) {
        return entityManager.createQuery(jpql, OrderDetail.class)
                .setParameter("opened", shift.getCheckIn())
                .setParameter("now", now)
                .setParameter("fullyPaid", PaymentStatus.FULLY_PAID);
    }

    private List<OrderDetail> shiftOrders(Attendance shift, LocalDateTime now) {
        return shiftQuery(SHIFT_INVOICE_HEADERS + SHIFT_INVOICE_FILTER
                + " ORDER BY " + INVOICE_TIME + " DESC, o.id DESC", shift, now).getResultList();
    }

}
