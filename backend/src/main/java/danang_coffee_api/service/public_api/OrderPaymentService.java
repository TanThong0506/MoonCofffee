package danang_coffee_api.service.public_api;

import danang_coffee_api.exception.TableAlreadyBookedException;

import danang_coffee_api.config.StoreBrand;

import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.service.staff.CashierOrderService.CashierInvoiceService;
import danang_coffee_api.service.staff.CashierOrderService.CashierShiftService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import java.util.Set;
import java.util.LinkedHashMap;
import java.util.Objects;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.paypal.core.PayPalHttpClient;
import com.paypal.orders.AmountWithBreakdown;
import com.paypal.orders.ApplicationContext;
import com.paypal.orders.LinkDescription;
import com.paypal.orders.Order;
import com.paypal.orders.OrderRequest;
import com.paypal.orders.OrdersCaptureRequest;
import com.paypal.orders.OrdersCreateRequest;
import com.paypal.orders.OrdersGetRequest;
import com.paypal.orders.PurchaseUnitRequest;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.InvoicePricingSnapshot;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.ManagementActivityNotifications;
import danang_coffee_api.service.customer.BookingSupport;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;

@Service
@RequiredArgsConstructor
public class OrderPaymentService {

    private final BookingRepository bookingRepository;
    private final CoffeeTableRepository coffeeTableRepository;
    private final UserRepository userRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final VoucherRepository voucherRepository;
    private final SimpMessagingTemplate messagingTemplate;
    private final OrderSocketNotifications orderSocket;
    private final AuditLogService auditLogService;
    private final PayPalHttpClient payPalHttpClient;
    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    @Value("${paypal.exchange.rate:25000}")
    private double exchangeRate;
    @Value("${app.backend.url:http://localhost:8080}")
    private String backendUrl;
    @Value("${app.frontend.url:http://localhost:5173}")
    private String frontendUrl;
    private final PublicOrderSupport orderSupport;
    private final BookingSupport bookingSupport;
    private final AttendanceRepository attendanceRepository;
    private final CashierInvoiceService invoiceService;
    private final CashierShiftService cashierShifts;
    private final org.springframework.transaction.PlatformTransactionManager transactionManager;
    private final TakeawayAccess takeawayAccess;
    private final ManagementActivityNotifications managementActivity;

    @PersistenceContext
    private EntityManager entityManager;

    private static final Set<String> CASH_ROLES = Set.of("WAITER", "CASHIER", "ADMIN", "MANAGER", "OWNER");
    private static final Set<String> MANAGEMENT_ROLES = Set.of("ADMIN", "MANAGER", "OWNER");

    private static String roleName(User actor) {
        if (actor == null || actor.getRole() == null || actor.getRole().getRoleName() == null) return "";
        return actor.getRole().getRoleName().trim().toUpperCase(java.util.Locale.ROOT).replaceFirst("^ROLE_", "");
    }

    // Không tin cashierId/waiterId do frontend truyền. JWT là nguồn danh tính.
    @Transactional(readOnly = true)
    public User resolveCashPaymentActor() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            throw new AccessDeniedException("Vui lòng đăng nhập bằng tài khoản nhân viên!");
        }
        User actor = userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("Không tìm thấy tài khoản nhân viên!"));
        String role = roleName(actor);
        if (!Boolean.TRUE.equals(actor.getIsActive()) || !CASH_ROLES.contains(role)) {
            throw new AccessDeniedException("Tài khoản không có quyền xác nhận tiền mặt!");
        }
        if ("CASHIER".equals(role)) {
            cashierShifts.requireOpenShift(actor);
        } else if (!MANAGEMENT_ROLES.contains(role)
                && !attendanceRepository.existsByUserIdAndCheckOutIsNull(actor.getId())) {
            throw new AccessDeniedException("Bạn chưa chấm công vào ca!");
        }
        return actor;
    }

    /** Chỉ nhận ID của OrderDetail, không đoán ID từ OrderTable. */
    @Transactional
    public InvoiceResponse confirmCashPayment(Integer orderId, Long customerId,
                                              String customerEmail, String customerPhone,
                                              BigDecimal cashReceived, BigDecimal expectedAmount) {
        return confirmCashPayment(orderId, customerId, customerEmail, customerPhone, cashReceived, expectedAmount, null);
    }

    @Transactional
    public InvoiceResponse confirmCashPayment(Integer orderId, Long customerId,
                                              String customerEmail, String customerPhone,
                                              BigDecimal cashReceived, BigDecimal expectedAmount,
                                              String replacedPayPalOrderId) {
        User actor = resolveCashPaymentActor();
        if ("WAITER".equals(roleName(actor))) {
            throw new AccessDeniedException("Phục vụ có thể gửi yêu cầu thu tiền. Thu ngân hoặc quản trị xác nhận khoản đã thu.");
        }
        if (orderId == null) throw new IllegalArgumentException("Thiếu ID hóa đơn!");
        OrderDetail order = entityManager.find(OrderDetail.class, orderId);
        if (order == null) throw new IllegalArgumentException("Không tìm thấy hóa đơn #" + orderId);

        // Thứ tự khóa: bàn -> hóa đơn -> khách -> voucher. Refresh để đọc trạng thái mới
        // kể cả khi entity đã được load từ facade trong cùng transaction.
        CoffeeTable table = order.getTable();
        if (table != null) entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
        if (order.getPaymentStatus() == PaymentStatus.PAID) {
            if (order.getPaymentMethod() != PaymentMethod.CASH) {
                throw new IllegalStateException("Hóa đơn đã thanh toán bằng phương thức khác!");
            }
            if (cashierShifts.isCashier(actor)) {
                return invoiceService.getInvoiceByOrderId(orderId, actor.getId(), "ORDER_DETAIL");
            }
            return invoiceService.generateInvoice(order); // retry an toàn, không cộng tiền lần nữa
        }
        boolean switchingPayPal = replacedPayPalOrderId != null;
        if (order.getPaymentStatus() != PaymentStatus.UNPAID) {
            throw new IllegalStateException("Chỉ xác nhận hóa đơn chưa thanh toán!");
        }
        if (switchingPayPal) {
            if (replacedPayPalOrderId.isBlank() || order.getPaymentMethod() != PaymentMethod.PAYPAL
                    || order.getPaypalCaptureId() != null || !replacedPayPalOrderId.equals(order.getPaypalOrderId())) {
                throw new IllegalStateException("Mã PayPal đã thay đổi. Mở lại hóa đơn để kiểm tra.");
            }
        } else {
            if (order.getPaypalOrderId() != null || order.getPaypalCaptureId() != null) {
                throw new IllegalStateException("Đơn còn giao dịch PayPal. Mở lại đơn để kiểm tra trước khi xác nhận tiền mặt.");
            }
            boolean canSelectCash = order.getPaymentMethod() == null
                    && (table != null || order.getOrderType() == OrderType.TAKEAWAY || order.getTakeawayAccessHash() != null);
            boolean legacyTableCheckout = order.getPaymentMethod() == PaymentMethod.PAYPAL && table != null;
            if (order.getPaymentMethod() != PaymentMethod.CASH && !canSelectCash && !legacyTableCheckout) {
                throw new IllegalStateException("Đơn chưa sẵn sàng để thu tiền mặt.");
            }
        }
        Booking booking = bookingRepository.findByOrderDetailId(orderId).orElse(null);
        if (booking != null && booking.getStatus() != BookingStatus.COMPLETED) {
            throw new IllegalStateException("Khách đặt bàn phải check-in trước khi thanh toán CASH!");
        }
        if (order.getOrderType() == OrderType.BOOKING && booking == null) {
            throw new IllegalStateException("Hóa đơn booking không còn liên kết đặt bàn!");
        }
        if (table != null && table.getStatus() != TableStatus.OCCUPIED
                && table.getStatus() != TableStatus.PAYMENT_REQUESTED) {
            throw new IllegalStateException("Bàn không có phiên đang phục vụ!");
        }
        if (table != null && table.getSessionStartTime() != null && order.getStartTime() != null
                && order.getStartTime().isBefore(table.getSessionStartTime().minusSeconds(5))
                && booking == null) {
            throw new IllegalStateException("Hóa đơn không thuộc phiên bàn hiện tại!");
        }
        List<OrderDetailItem> items = orderDetailItemRepository.findByOrderDetail_Id(orderId).stream()
                .filter(i -> i.getStatus() != OrderItemStatus.CANCELLED && i.getStatus() != OrderItemStatus.IN_CART)
                .collect(Collectors.toList());
        if (items.isEmpty()) throw new IllegalStateException("Hóa đơn không có món hợp lệ!");

        User customer = order.getCustomer();
        if (order.getOrderType() == OrderType.DINE_IN && booking == null && customer != null
                && !orderSupport.isCustomerRole(customer)) {
            customer = null;
            order.setCustomer(null);
        }
        User selected = resolvePaymentCustomer(customerId, customerEmail, customerPhone);
        if (selected != null) {
            if (booking != null && booking.getCustomer() != null
                    && !Objects.equals(booking.getCustomer().getId(), selected.getId())) {
                throw new IllegalArgumentException("Không thể đổi khách của hóa đơn booking đã check-in!");
            }
            customer = selected;
        }
        if (customer == null && booking != null) customer = booking.getCustomer();
        if (customer != null) {
            if (!orderSupport.isCustomerRole(customer)) throw new IllegalStateException("Tài khoản hóa đơn không phải khách hàng!");
            entityManager.refresh(customer, LockModeType.PESSIMISTIC_WRITE);
            order.setCustomer(customer);
        }

        BigDecimal total = BigDecimal.ZERO;
        BigDecimal eligible = BigDecimal.ZERO;
        Voucher voucher = order.getVoucher();
        if (voucher != null) entityManager.refresh(voucher, LockModeType.PESSIMISTIC_WRITE);
        for (OrderDetailItem item : items) {
            BigDecimal price = item.getPrice() == null ? BigDecimal.ZERO : item.getPrice();
            BigDecimal line = price.add(orderSupport.calculateDetailItemToppingsUnitPrice(item))
                    .multiply(BigDecimal.valueOf(item.getQuantity() == null ? 1 : item.getQuantity()));
            total = total.add(line);
            if (Voucher.appliesTo(voucher, item.getProduct(), item.getCombo())) eligible = eligible.add(line);
        }
        if (total.signum() < 0) throw new IllegalStateException("Tổng tiền hóa đơn không hợp lệ!");
        BigDecimal discount = BigDecimal.ZERO;
        BigDecimal percent = BigDecimal.ZERO;
        if (voucher != null) {
            if (!orderSupport.isVoucherEligibleForCustomer(voucher, customer)
                    || eligible.signum() <= 0
                    || (voucher.getMinOrderAmount() != null && eligible.compareTo(voucher.getMinOrderAmount()) < 0)
                    || (voucher.getUsageLimit() != null && voucher.getUsedCount() != null && voucher.getUsedCount() >= voucher.getUsageLimit())) {
                throw new IllegalStateException("Voucher không còn đủ điều kiện. Kiểm tra lại hóa đơn trước khi thu tiền!");
            }
            BigDecimal value = voucher.getDiscountValue() == null ? BigDecimal.ZERO : voucher.getDiscountValue();
            String kind = voucher.getDiscountType() == null ? "" : voucher.getDiscountType().name();
            if (kind.contains("PERCENT") || kind.contains("PHAN_TRAM")) {
                percent = value;
                discount = eligible.multiply(value).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                if (voucher.getMaxDiscountAmount() != null && voucher.getMaxDiscountAmount().signum() > 0)
                    discount = discount.min(voucher.getMaxDiscountAmount());
            } else discount = value;
            discount = discount.max(BigDecimal.ZERO).min(eligible);
        }
        BigDecimal finalAmount = total.subtract(discount).max(BigDecimal.ZERO);
        if (expectedAmount != null && expectedAmount.compareTo(finalAmount) != 0) {
            throw new IllegalStateException("Tổng tiền hóa đơn đã thay đổi. Vui lòng tải lại trước khi thu tiền.");
        }
        if (cashReceived == null || cashReceived.signum() < 0 || cashReceived.stripTrailingZeros().scale() > 2
                || cashReceived.compareTo(new BigDecimal("999999999999.99")) > 0) {
            throw new IllegalArgumentException("Vui lòng nhập số tiền khách đưa hợp lệ.");
        }
        if (cashReceived.compareTo(finalAmount) < 0) {
            throw new IllegalArgumentException("Số tiền khách đưa chưa đủ thanh toán hóa đơn.");
        }
        if (switchingPayPal) {
            // Capture and cash confirmation share the table/bill lock. Late callbacks must match the current token.
            verifyUncapturedPayPalAttempt(order);
            clearPayPalAttempt(order, booking);
        }
        if (voucher != null) {
            voucher.setUsedCount(voucher.getUsedCount() == null ? 1 : voucher.getUsedCount() + 1);
            voucherRepository.save(voucher);
        }
        order.setTotalAmount(total);
        order.setDiscountPercent(percent);
        order.setFinalAmount(finalAmount);
        order.setInvoicePricing(InvoicePricingSnapshot.capture(order, items, null));
        order.setCashReceived(cashReceived);
        order.setCashChange(cashReceived.subtract(finalAmount));
        order.setPaymentStatus(PaymentStatus.PAID);
        order.setPaymentMethod(PaymentMethod.CASH);
        order.setCashRequested(false);
        order.setPaymentTime(LocalDateTime.now());
        // Schema hiện tại chỉ có cashier_id để lưu người chốt tiền. Không ghi đè waiter_id.
        order.setCashier(actor);
        orderDetailRepository.save(order);
        if (booking != null) {
            booking.setPaymentStatus(PaymentStatus.PAID);
            booking.setPaymentMethod(PaymentMethod.CASH);
            booking.setTotalAmount(total);
            booking.setDiscountAmount(discount);
            booking.setFinalAmount(order.getFinalAmount());
            if (booking.getCustomer() == null && customer != null) booking.setCustomer(customer);
            bookingRepository.save(booking);
        }
        recordCustomerSpending(order);
        if (table != null) refreshTableStatusAfterPayment(table, orderId);
        InvoiceResponse invoice = invoiceService.generateInvoice(order);
        schedulePaidNotifications(order, table, items);
        return invoice;
    }

    public User resolvePaymentCustomer(Long customerId, String customerEmail, String customerPhone) {
        String email = customerEmail == null ? "" : customerEmail.trim();
        String phone = customerPhone == null ? "" : customerPhone.trim();
        if (customerId == null && email.isEmpty() && phone.isEmpty()) return null;

        User customer = customerId != null ? userRepository.findById(customerId).orElse(null)
                : !email.isEmpty() ? userRepository.findByEmail(email).orElse(null)
                : userRepository.findByPhone(phone).orElse(null);
        if (customer == null || !orderSupport.isCustomerRole(customer)) {
            String identifier = customerId != null ? "ID" : !email.isEmpty() ? "email" : "số điện thoại";
            throw new IllegalArgumentException("Không tìm thấy tài khoản khách hàng theo " + identifier
                    + " đã nhập. Kiểm tra lại hoặc để trống nếu là khách vãng lai.");
        }
        if (!Boolean.TRUE.equals(customer.getIsActive()))
            throw new IllegalArgumentException("Tài khoản khách hàng đã ngừng hoạt động. Vui lòng kiểm tra lại.");
        if (!email.isEmpty() && !email.equalsIgnoreCase(customer.getEmail()))
            throw new IllegalArgumentException("Email không khớp với tài khoản khách hàng đã chọn.");
        if (!phone.isEmpty() && !phone.equals(customer.getPhone()))
            throw new IllegalArgumentException("Số điện thoại không khớp với tài khoản khách hàng đã chọn.");
        return customer;
    }

    private void schedulePaidNotifications(OrderDetail order, CoffeeTable table, List<OrderDetailItem> items) {
        Integer tableId = table == null ? null : table.getId();
        String tableName = table == null ? (order.getOrderType() == OrderType.BOOKING ? "Đặt bàn" : "Mang về") : orderSupport.getFullTableName(table);
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("type", "ORDER_PAID");
        payload.put("orderId", order.getId());
        payload.put("source", "ORDER_DETAIL");
        payload.put("tableId", tableId == null ? 0 : tableId);
        payload.put("tableName", tableName);
        payload.put("paymentMethod", order.getPaymentMethod().name());
        payload.put("paymentStatus", "PAID");
        payload.put("amount", order.getFinalAmount());
        payload.put("message", "Hóa đơn #" + order.getId() + " đã thanh toán " + order.getPaymentMethod().name() + ".");
        Map<String, Object> legacy = new LinkedHashMap<>(payload);
        legacy.put("type", "TABLE_PAID");
        Map<String, Object> tablePayload = new LinkedHashMap<>(payload);
        tablePayload.put("type", "PAYMENT_SUCCESS");
        Map<String, Object> kitchen = new LinkedHashMap<>(payload);
        kitchen.put("type", "NEW_TAKEAWAY_ORDER");
        kitchen.put("customerName", orderSupport.getCustomerDisplayName(order.getCustomer(), order.getId()));
        kitchen.put("itemsSummary", items.stream().map(i -> i.getQuantity() + "x "
                + (i.getCombo() != null ? i.getCombo().getName() : i.getProduct() != null ? i.getProduct().getName() : "Sản phẩm"))
                .collect(Collectors.joining(", ")));
        boolean takeaway = order.getOrderType() == OrderType.TAKEAWAY;
        if (takeaway) {
            managementActivity.publish("TAKEAWAY_PAID", order.getId(), "Đơn mang về #" + order.getId() + " đã thanh toán.");
        } else if (tableId != null && order.getOrderType() == OrderType.DINE_IN) {
            orderSocket.publishTableActivity("DINE_IN_PAID", order.getId(), tableId,
                    tableName + " đã thanh toán hóa đơn #" + order.getId() + ".");
        }
        boolean paypal = order.getPaymentMethod() == PaymentMethod.PAYPAL;
        Long customerId = order.getCustomer() == null ? null : order.getCustomer().getId();
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                sendPaymentEvent("/topic/cashiers", paypal || tableId == null ? payload : legacy);
                sendPaymentEvent("/topic/waiters", paypal || tableId == null ? payload : legacy);
                if (tableId != null) {
                    sendPaymentEvent("/topic/table/" + tableId, paypal ? payload : tablePayload);
                    sendPaymentEvent("/topic/bartender", payload);
                }
                if (customerId != null) {
                    sendPaymentEvent("/topic/customer/" + customerId, payload);
                    sendPaymentEvent("/topic/user/" + customerId, payload);
                }
                if (takeaway) {
                    sendPaymentEvent("/topic/bartender", kitchen);
                    sendPaymentEvent("/topic/order/" + order.getId(), Map.of("type", "ORDER_PAID"));
                }
            }
        });
    }

    private void sendPaymentEvent(String topic, Map<String, Object> payload) {
        try { messagingTemplate.convertAndSend(topic, payload); }
        catch (Exception e) { System.err.println("Lỗi gửi WS thanh toán " + topic + ": " + e.getMessage()); }
    }


    public void publishTakeawayEvent(OrderDetail order, String type, String message, String itemsSummary) {
        Integer orderId = order.getId();
        managementActivity.publish(type, orderId, message);
        Map<String, Object> payload = Map.of(
                "type", type, "orderId", orderId, "source", "ORDER_DETAIL", "tableId", 0,
                "tableName", "Mang về", "customerName", orderSupport.getCustomerDisplayName(order.getCustomer(), orderId),
                "itemsSummary", itemsSummary, "message", message);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                sendPaymentEvent("/topic/cashiers", payload);
                sendPaymentEvent("/topic/waiters", payload);
                if (type.equals("TAKEAWAY_READY") || type.equals("TAKEAWAY_ITEM_COMPLETED") || type.equals("TAKEAWAY_COMPLETED")) {
                    sendPaymentEvent("/topic/bartender", payload);
                }
                sendPaymentEvent("/topic/order/" + orderId, Map.of("type", type));
            }
        });
    }

    @Transactional
    public CustomerOrderResponse requestTakeawayCash(Integer orderId, String accessToken) {
        OrderDetail order = lockPayPalBill(orderId);
        if (order.getOrderType() != OrderType.TAKEAWAY || order.getTakeawayAccessHash() == null) {
            throw new IllegalArgumentException("Đơn này không hỗ trợ yêu cầu thu tiền mặt từ trang mang về.");
        }
        takeawayAccess.requireOrderAccess(order, accessToken);
        if (order.getPaymentStatus() != PaymentStatus.UNPAID || order.getPaypalOrderId() != null
                || orderDetailItemRepository.findByOrderDetail_Id(orderId).stream().noneMatch(i -> i.getStatus() == OrderItemStatus.PENDING)) {
            throw new IllegalStateException("Đơn không còn chờ thanh toán hoặc đang có giao dịch PayPal.");
        }
        if (order.getPaymentMethod() != PaymentMethod.CASH) {
            order.setPaymentMethod(PaymentMethod.CASH);
            publishTakeawayEvent(order, "PAYMENT_REQUESTED", "Đơn mang về #" + orderId + " chờ thu tiền mặt.", "");
        }
        return orderSupport.mapDetailToResponse(order);
    }

    @Transactional(readOnly = true)
    public void requireTakeawayOrderAccess(Integer orderId, String accessToken) {
        orderDetailRepository.findById(orderId).ifPresent(order -> takeawayAccess.requireOrderAccess(order, accessToken));
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> requestPayment(Integer tableId, PaymentMethod paymentMethod, String email) throws Exception {
        return requestPayment(tableId, paymentMethod, email, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> requestPayment(Integer tableId, PaymentMethod paymentMethod, String email, String returnUrl) throws Exception {
        return requestPayment(tableId, paymentMethod, email, returnUrl, null, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> requestPayment(Integer tableId, PaymentMethod paymentMethod, String email, String returnUrl,
                                             Integer orderId, String source) throws Exception {
        CoffeeTable table = coffeeTableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + tableId));

        entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        if (table.getStatus() != TableStatus.OCCUPIED && table.getStatus() != TableStatus.PAYMENT_REQUESTED) {
            throw new IllegalStateException("Bàn không có phiên đang phục vụ.");
        }
        PaymentMethod selectedMethod = (paymentMethod != null) ? paymentMethod : PaymentMethod.CASH;
        if (selectedMethod != PaymentMethod.CASH && selectedMethod != PaymentMethod.PAYPAL)
            throw new IllegalArgumentException("Chỉ hỗ trợ CASH hoặc PAYPAL!");
        String fullTableName = orderSupport.getFullTableName(table);

        User currentOperator = null;
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getName())) {
            currentOperator = userRepository.findByEmail(auth.getName()).orElse(null);
        }

        OrderTable activeTableOrder = orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId()).orElse(null);
        List<OrderDetail> unpaidBills = orderSupport.findCurrentUnpaidBills(table);
        OrderDetail existingUnpaidOrder;
        if (orderId == null) {
            if (unpaidBills.size() > 1) throw new IllegalStateException("Có nhiều hóa đơn. Vui lòng chọn hóa đơn cần thanh toán.");
            existingUnpaidOrder = unpaidBills.isEmpty() ? null : unpaidBills.get(0);
        } else if ("ORDER_TABLE".equals(source)) {
            if (activeTableOrder == null || !Objects.equals(activeTableOrder.getId(), orderId)
                    || table.getSessionStartTime() == null || activeTableOrder.getStartTime() == null
                    || activeTableOrder.getStartTime().isBefore(table.getSessionStartTime().minusSeconds(5))) {
                throw new IllegalStateException("Hóa đơn vừa thay đổi hoặc không thuộc phiên của bàn này.");
            }
            existingUnpaidOrder = null;
        } else if ("ORDER_DETAIL".equals(source)) {
            existingUnpaidOrder = unpaidBills.stream().filter(bill -> Objects.equals(bill.getId(), orderId))
                    .findFirst().orElseThrow(() -> new IllegalStateException("Hóa đơn không thuộc phiên bàn hoặc đã thanh toán."));
            activeTableOrder = null;
        } else {
            throw new IllegalArgumentException("Cần chọn nguồn hóa đơn hợp lệ.");
        }
        if (unpaidBills.stream().anyMatch(bill -> bill != existingUnpaidOrder && bill.getPaypalOrderId() != null)) {
            throw new IllegalStateException("Bàn đang có giao dịch PayPal. Vui lòng hoàn tất giao dịch đó trước.");
        }

        if (existingUnpaidOrder != null && bookingRepository.findByOrderDetailId(existingUnpaidOrder.getId())
                .map(b -> b.getStatus() != BookingStatus.COMPLETED).orElse(false))
            throw new IllegalStateException("Hóa đơn đặt trước chưa check-in; hãy thanh toán tại trang booking.");
        if (existingUnpaidOrder != null && orderDetailItemRepository.findByOrderDetail_Id(existingUnpaidOrder.getId()).stream()
                .noneMatch(item -> item.getStatus() != OrderItemStatus.CANCELLED && item.getStatus() != OrderItemStatus.IN_CART)) {
            throw new IllegalStateException("Đơn đã hết món cần thanh toán. Bạn có thể chọn món khác.");
        }
        if (selectedMethod == PaymentMethod.PAYPAL) {
            OrderDetail bill = existingUnpaidOrder;
            if (activeTableOrder != null && bill == null) {
                if (currentOperator != null && orderSupport.isCustomerRole(currentOperator)) {
                    activeTableOrder.setCustomer(currentOperator);
                }
                bill = orderSupport.syncOrderDetailFromOrderTable(table, activeTableOrder, null, PaymentMethod.PAYPAL);
                List<OrderTableItem> tempItems = orderTableItemRepository.findByOrderTable_Id(activeTableOrder.getId());
                orderTableItemRepository.deleteAll(tempItems);
                orderTableRepository.delete(activeTableOrder);
                orderTableRepository.flush();
            }
            if (bill == null) throw new IllegalStateException("Bàn chưa có hóa đơn để thanh toán!");
            if (orderId == null && activeTableOrder != null && orderTableRepository.findFirstByTableIdOrderByIdDesc(tableId).isPresent()
                    && bookingRepository.findByOrderDetailId(bill.getId()).isEmpty())
                throw new IllegalStateException("Có nhiều nguồn đơn chưa thanh toán. Hãy kiểm tra bill cũ trước!");
            String customerName = orderSupport.getCustomerDisplayName(bill.getCustomer(), bill.getId());
            Map<String, Object> qr = createPayPalQrForOrder(bill.getId(), returnUrl);
            orderSocket.convertAndSend("/topic/bartender", Map.of("type", "ORDER_UPDATED"));
            orderSocket.convertAndSend("/topic/table/" + tableId, Map.of("type", "TABLE_UPDATED"));
            return Map.of("status", "SUCCESS", "paymentMethod", "PAYPAL", "orderId", bill.getId(),
                    "customerName", customerName, "data", qr);
        }

        if (existingUnpaidOrder != null && existingUnpaidOrder.getPaypalOrderId() != null) {
            throw new IllegalStateException("Đang có giao dịch PayPal chưa hoàn tất. Hãy xử lý giao dịch đó trước!");
        }
        // NHÁNH B: YÊU CẦU THANH TOÁN TIỀN MẶT (CHỐT BILL & KHÓA BÀN)
        OrderDetail finalCashOrder;

        if (activeTableOrder != null && existingUnpaidOrder == null) {
            if (currentOperator != null && orderSupport.isCustomerRole(currentOperator)) {
                activeTableOrder.setCustomer(currentOperator);
            }

            List<OrderTableItem> tableItems = orderTableItemRepository.findByOrderTable_Id(activeTableOrder.getId());
            finalCashOrder = orderSupport.syncOrderDetailFromOrderTable(table, activeTableOrder, existingUnpaidOrder, PaymentMethod.CASH);


            orderTableItemRepository.deleteAll(tableItems);
            orderTableRepository.delete(activeTableOrder);
        } else if (existingUnpaidOrder != null) {
            if (currentOperator != null && orderSupport.isCustomerRole(currentOperator)) {
                existingUnpaidOrder.setCustomer(currentOperator);
            }
            existingUnpaidOrder.setPaymentMethod(PaymentMethod.CASH);
            finalCashOrder = orderDetailRepository.save(existingUnpaidOrder);
        } else {
            throw new RuntimeException("Bàn chưa có đơn hàng nào cần thanh toán!");
        }

        if (table.getSessionStartTime() == null) {
            table.setSessionStartTime(finalCashOrder.getStartTime() != null ? finalCashOrder.getStartTime() : LocalDateTime.now());
        }
        finalCashOrder.setCashRequested(true);
        if (table.getStatus() != TableStatus.PAYMENT_REQUESTED) {
            table.setStatus(TableStatus.PAYMENT_REQUESTED);
        }
        coffeeTableRepository.save(table);

        String customerName = orderSupport.getCustomerDisplayName(finalCashOrder.getCustomer(), finalCashOrder.getId());

        Map<String, Object> cashPayload = Map.of(
                "type", "PAYMENT_REQUESTED",
                "source", "ORDER_DETAIL",
                "orderId", finalCashOrder.getId(),
                "tableId", table.getId(),
                "tableName", fullTableName,
                "customerName", customerName,
                "amount", finalCashOrder.getFinalAmount(),
                "paymentMethod", "CASH",
                "message", "💰 " + fullTableName + " (" + customerName + ") yêu cầu tính tiền mặt."
        );
        orderSocket.publishTableActivity("DINE_IN_PAYMENT_REQUESTED", finalCashOrder.getId(), table.getId(),
                fullTableName + " yêu cầu tính tiền mặt.");
        orderSocket.convertAndSend("/topic/cashiers", cashPayload);
        orderSocket.convertAndSend("/topic/waiters", cashPayload);
        orderSocket.convertAndSend("/topic/bartender", Map.of("type", "ORDER_UPDATED"));
        orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of("type", "TABLE_UPDATED"));

        return Map.of(
                "status", "SUCCESS",
                "paymentMethod", "CASH",
                "orderId", finalCashOrder.getId(),
                "customerName", customerName,
                "message", "Đã gửi yêu cầu thanh toán tiền mặt. Vui lòng đợi thu ngân duyệt."
        );
    }

    @Transactional
    public CustomerOrderResponse cancelPaymentRequest(Integer tableId) {
        return cancelPaymentRequest(tableId, null);
    }

    @Transactional
    public CustomerOrderResponse cancelPaymentRequest(Integer tableId, Integer orderId) {
        CoffeeTable table = coffeeTableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + tableId));

        entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        OrderTable existingActiveOrder = orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId()).orElse(null);
        List<OrderDetail> unpaidBills = orderSupport.findCurrentUnpaidBills(table);
        if (orderId == null && unpaidBills.size() > 1) throw new IllegalStateException("Có nhiều bill; vui lòng chọn đúng hóa đơn cần hủy!");
        OrderDetail unpaidOrder = orderId == null ? (unpaidBills.isEmpty() ? null : unpaidBills.get(0))
                : unpaidBills.stream().filter(bill -> Objects.equals(bill.getId(), orderId)).findFirst()
                .orElseThrow(() -> new IllegalStateException("Hóa đơn không thuộc phiên bàn hoặc đã thanh toán."));

        String fullTableName = orderSupport.getFullTableName(table);
        if (unpaidOrder != null && unpaidOrder.getPaymentMethod() == PaymentMethod.PAYPAL) {
            checkPayPalAccess(unpaidOrder);
            if (unpaidOrder.getPaypalOrderId() != null) {
                cancelOrderPayment(unpaidOrder.getId(), "Khách hủy yêu cầu thanh toán tại bàn");
            }
            // Không xóa bill trong cùng lần hủy; có thể thanh toán lại qua QR hoặc CASH.
            return orderSupport.mapDetailToResponse(unpaidOrder);
        }
        if (unpaidOrder != null && (orderId != null || bookingRepository.findByOrderDetailId(unpaidOrder.getId()).isPresent())) {
            cancelTableCashRequest(table, unpaidOrder);
            return orderSupport.mapDetailToResponse(unpaidOrder);
        }

        if (existingActiveOrder != null) {
            if (unpaidOrder != null) {
                throw new IllegalStateException("Có bill riêng chưa thanh toán; không xóa hoặc gộp nhầm món!");
            }
            if (table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
                table.setStatus(TableStatus.OCCUPIED);
                coffeeTableRepository.save(table);
            }

            broadcastPaymentCancelled(table, existingActiveOrder.getId(), fullTableName);
            return orderSupport.mapTableToResponse(existingActiveOrder);
        }

        if (unpaidOrder == null) {
            throw new IllegalStateException("Hóa đơn đã được thanh toán hoàn tất hoặc không còn yêu cầu thanh toán!");
        }

        OrderTable restoredOrder = orderSupport.restoreOrderTableFromUnpaidDetail(table, unpaidOrder);


        orderSupport.safeDeleteUnpaidDraftOrder(unpaidOrder);

        table.setStatus(TableStatus.OCCUPIED);
        coffeeTableRepository.save(table);

        broadcastPaymentCancelled(table, restoredOrder.getId(), fullTableName);
        return orderSupport.mapTableToResponse(restoredOrder);
    }

    @Transactional
    public void cancelStaffCashRequest(Integer tableId, Integer orderId) {
        resolveCashPaymentActor();
        CoffeeTable table = coffeeTableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bàn."));
        entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        OrderDetail order = orderSupport.findCurrentUnpaidBills(table).stream()
                .filter(bill -> Objects.equals(bill.getId(), orderId))
                .findFirst().orElseThrow(() -> new IllegalStateException("Đơn không thuộc phiên bàn hoặc đã thanh toán."));
        cancelTableCashRequest(table, order);
    }

    private void cancelTableCashRequest(CoffeeTable table, OrderDetail order) {
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
        if (table.getStatus() != TableStatus.PAYMENT_REQUESTED || !order.hasCashPaymentRequest()) {
            throw new IllegalStateException("Đơn này không còn yêu cầu thu tiền mặt.");
        }
        order.setCashRequested(false);
        refreshTableStatusAfterPayment(table, order.getId());
        String label = orderSupport.getFullTableName(table);
        broadcastPaymentCancelled(table, order.getId(), label);
        orderSocket.publishTableActivity("DINE_IN_PAYMENT_CANCELLED", order.getId(), table.getId(),
                label + " đã hủy yêu cầu thanh toán tiền mặt.");
    }

    private void broadcastPaymentCancelled(CoffeeTable table, Integer orderId, String fullTableName) {
        try {
            Map<String, Object> payload = Map.of(
                    "type", "PAYMENT_REQUEST_CANCELLED",
                    "tableId", table.getId(),
                    "tableName", fullTableName,
                    "orderId", orderId,
                    "message", "↩️ " + fullTableName + " đã hủy yêu cầu thanh toán."
            );
            orderSocket.convertAndSend("/topic/cashiers", payload);
            orderSocket.convertAndSend("/topic/waiters", payload);
            orderSocket.convertAndSend("/topic/bartender", Map.of("type", "ORDER_UPDATED"));
            orderSocket.convertAndSend("/topic/table/" + table.getId(), payload);
        } catch (Exception ignored) {
        }
    }

    private void approveVerifiedBooking(Booking booking, OrderDetail bill) {
        booking.setStatus(BookingStatus.APPROVED);
        booking.setIsPrepaid(true);
        booking.setIsLocked(true);
        booking.setPaymentStatus(PaymentStatus.PAID);
        booking.setCancelReason(null);
        booking.setPaypalOrderId(bill.getPaypalOrderId());
        bookingRepository.save(booking);
        if (booking.belongsToGroup()) {
            LocalDateTime acceptedAt = LocalDateTime.now();
            for (Booking member : bookingSupport.groupMembers(booking)) {
                if (member.getId().equals(booking.getId())) continue;
                member.setStatus(BookingStatus.APPROVED);
                member.setPaymentStatus(PaymentStatus.PAID);
                member.setIsPrepaid(true);
                member.setIsLocked(true);
                CoffeeTable reserved = member.getTable();
                if (reserved.getStatus() == TableStatus.EMPTY
                        && !member.getBookingTime().isAfter(acceptedAt.plusMinutes(BookingSupport.ORDER_LOCK_MINUTES))) {
                    reserved.setStatus(TableStatus.RESERVED);
                }
            }
        }
        CoffeeTable table = booking.getTable();
        LocalDateTime now = LocalDateTime.now();
        if (table != null && booking.getBookingTime() != null && table.getStatus() == TableStatus.EMPTY
                && !booking.getBookingTime().isAfter(now.plusMinutes(30))
                && !booking.getBookingTime().plusMinutes(30).isBefore(now)) {
            table.setStatus(TableStatus.RESERVED);
            coffeeTableRepository.save(table);
        }
        auditLogService.logTwoWay("CONFIRM_BOOKING_PAYPAL", "bookings", booking.getId(), null,
                "Đơn đặt bàn #" + booking.getId() + " đã thanh toán PayPal và tự động duyệt",
                "Bạn đã thanh toán thành công đơn đặt bàn #" + booking.getId(), null);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> createPayPalQrForOrder(Integer orderId) throws Exception {
        return createPayPalQrForOrder(orderId, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> createPayPalQrForOrder(Integer orderId, String returnUrl) throws Exception {
        return createPayPalQrForOrder(orderId, returnUrl, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> createPayPalQrForOrder(Integer orderId, String returnUrl, String accessToken) throws Exception {
        return createPayPalQr(orderId, returnUrl, accessToken, null);
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String, Object> createStaffPayPalQrForOrder(Integer orderId) throws Exception {
        return createPayPalQr(orderId, null, null, resolveCashPaymentActor());
    }

    private Map<String, Object> createPayPalQr(Integer orderId, String returnUrl, String accessToken, User staffRequester) throws Exception {
        OrderDetail order = lockPayPalBill(orderId);
        if (order.getTakeawayAccessHash() != null) takeawayAccess.requireOrderAccess(order, accessToken);
        else checkPayPalAccess(order);
        if (order.getPaymentStatus() != PaymentStatus.UNPAID)
            throw new IllegalStateException("Chỉ tạo PayPal cho hóa đơn chưa thanh toán!");
        Booking booking = bookingRepository.findByOrderDetailId(orderId).orElse(null);
        validatePayPalBookingBeforeCapture(order, booking);
        List<OrderDetailItem> items = orderDetailItemRepository.findByOrderDetail_Id(orderId);
        if (items.stream().noneMatch(i ->
                i.getStatus() != OrderItemStatus.CANCELLED && i.getStatus() != OrderItemStatus.IN_CART))
            throw new IllegalStateException("Hóa đơn không có món hợp lệ!");
        BigDecimal vnd = order.getFinalAmount() != null ? order.getFinalAmount() : order.getTotalAmount();
        if (vnd == null || vnd.signum() <= 0 || !Double.isFinite(exchangeRate) || exchangeRate <= 0)
            throw new IllegalStateException("Số tiền hoặc tỷ giá không hợp lệ!");
        if (order.getPaypalOrderId() != null) {
            Order remote = getPayPalOrder(order.getPaypalOrderId());
            verifyPayPalReference(order, remote);
            if (isPayPalBookingDraft(booking) && isDefinitivelyFailed(remote)) {
                clearPayPalAttempt(order, booking);
            } else if ("CREATED".equalsIgnoreCase(remote.status()) || "PAYER_ACTION_REQUIRED".equalsIgnoreCase(remote.status())) {
                if (vnd.compareTo(order.getPaypalExpectedVnd()) != 0)
                    throw new IllegalStateException("Hóa đơn đã thay đổi; cần đối soát giao dịch cũ!");
                return qrPayload(order, order.getPaypalApproveUrl());
            } else {
                throw new IllegalStateException("Giao dịch PayPal đang chờ xử lý hoặc đã hoàn tất. Vui lòng tải lại kết quả, không tạo giao dịch mới!");
            }
        }
        if (order.getTable() != null && (booking == null || booking.getStatus() == BookingStatus.COMPLETED)) {
            CoffeeTable table = order.getTable();
            if (table.getStatus() != TableStatus.OCCUPIED && table.getStatus() != TableStatus.PAYMENT_REQUESTED)
                throw new IllegalStateException("Bàn không có phiên đang hoạt động!");
            // Không tạo QR trực tiếp trên bản mirror cũ của order_table.
            if (staffRequester == null && booking == null && orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId()).isPresent())
                throw new IllegalStateException("Vui lòng chốt đúng bill tại bàn trước khi tạo QR PayPal!");
            if (staffRequester != null && booking == null && table.getSessionStartTime() != null
                    && (order.getStartTime() == null || order.getStartTime().isBefore(table.getSessionStartTime().minusSeconds(5)))) {
                throw new IllegalStateException("Hóa đơn không thuộc phiên bàn hiện tại!");
            }
            table.setStatus(TableStatus.PAYMENT_REQUESTED);
            coffeeTableRepository.save(table);
        }
        BigDecimal usd = vnd.divide(BigDecimal.valueOf(exchangeRate), 2, RoundingMode.HALF_UP);
        if (usd.signum() <= 0) throw new IllegalArgumentException("Số tiền quy đổi PayPal quá nhỏ!");
        order.setInvoicePricing(InvoicePricingSnapshot.capture(order, items, staffRequester));
        String encoded = returnUrl != null && !returnUrl.isBlank()
                ? "&returnUrl=" + URLEncoder.encode(returnUrl.trim(), StandardCharsets.UTF_8) : "";
        OrderRequest payload = new OrderRequest();
        payload.checkoutPaymentIntent("CAPTURE");
        payload.applicationContext(new ApplicationContext().brandName(StoreBrand.NAME)
                .landingPage("LOGIN").userAction("PAY_NOW")
                .returnUrl(backendUrl + "/api/v1/public/paypal/success?orderId=" + orderId + encoded)
                .cancelUrl(backendUrl + "/api/v1/public/paypal/cancel?orderId=" + orderId + encoded));
        payload.purchaseUnits(List.of(new PurchaseUnitRequest().referenceId("ORDER_" + orderId)
                .description("Thanh toan hoa don #" + orderId)
                .amountWithBreakdown(new AmountWithBreakdown().currencyCode("USD").value(usd.toPlainString()))));
        Order created = payPalHttpClient.execute(new OrdersCreateRequest().requestBody(payload)).result();
        String approve = created.links().stream().filter(l -> "approve".equalsIgnoreCase(l.rel()))
                .map(LinkDescription::href).findFirst()
                .orElseThrow(() -> new IllegalStateException("Không lấy được link PayPal!"));
        if (created.id() == null || created.id().isBlank()) throw new IllegalStateException("PayPal không trả về mã giao dịch!");
        order.setPaymentMethod(PaymentMethod.PAYPAL);
        order.setCashRequested(false);
        order.setPaypalOrderId(created.id());
        order.setPaypalExpectedVnd(vnd);
        order.setPaypalExpectedUsd(usd);
        order.setPaypalApproveUrl(approve);
        order.setPaypalCreatedAt(LocalDateTime.now());
        orderDetailRepository.saveAndFlush(order);
        if (booking != null) {
            booking.setPaypalOrderId(created.id());
            bookingRepository.save(booking);
        }
        if (order.getTable() != null && (booking == null || booking.getStatus() == BookingStatus.COMPLETED)) {
            schedulePayPalTableEvent(order, "PAYPAL_REQUESTED", "Đang chờ khách thanh toán PayPal.");
        }
        return qrPayload(order, approve);
    }

    private Map<String, Object> qrPayload(OrderDetail bill, String approve) throws Exception {
        if (approve == null || approve.isBlank()) throw new IllegalStateException("Không có đường dẫn PayPal!");
        return Map.of("orderId", bill.getId(), "paypalOrderId", bill.getPaypalOrderId(),
                "vndAmount", bill.getPaypalExpectedVnd(), "usdAmount", bill.getPaypalExpectedUsd(),
                "approveUrl", approve, "qrCodeBase64", generateQrBase64(approve, 300, 300));
    }

    private OrderDetail lockPayPalBill(Integer orderId) {
        if (orderId == null) throw new IllegalArgumentException("Thiếu ID hóa đơn!");
        OrderDetail bill = entityManager.find(OrderDetail.class, orderId);
        if (bill == null) throw new IllegalArgumentException("Không tìm thấy hóa đơn #" + orderId);
        Booking group = bill.getOrderType() == OrderType.BOOKING
                ? bookingRepository.findByOrderDetailId(orderId).filter(Booking::belongsToGroup).orElse(null) : null;
        List<Booking> members = group == null ? List.of() : bookingSupport.groupMembers(group);
        if (group != null) bookingSupport.lockGroupTables(members);
        else if (bill.getTable() != null) entityManager.refresh(bill.getTable(), LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(bill, LockModeType.PESSIMISTIC_WRITE);
        members.forEach(member -> entityManager.refresh(member, LockModeType.PESSIMISTIC_WRITE));
        return bill;
    }

    private void checkPayPalAccess(OrderDetail bill) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean staff = auth != null && auth.isAuthenticated() && auth.getAuthorities().stream()
                .anyMatch(a -> CASH_ROLES.contains(a.getAuthority().replaceFirst("^ROLE_", "")));
        if (staff) return;
        if (bill.getCustomer() != null && (auth == null || !auth.isAuthenticated()
                || !Objects.equals(bill.getCustomer().getEmail(), auth.getName())))
            throw new AccessDeniedException("Không có quyền thanh toán hóa đơn của khách khác!");
        // Khách vãng lai: giữ tương thích QR public; cần session token để ràng buộc bàn ở bản bảo mật tiếp theo.
    }

    private void validatePayPalBookingBeforeCapture(OrderDetail bill, Booking booking) {
        if (booking == null) {
            if (bill.getOrderType() == OrderType.BOOKING) throw new IllegalStateException("Thiếu liên kết booking!");
            return;
        }
        if (booking.getStatus() == BookingStatus.COMPLETED) return; // Đã check-in, thanh toán như tại bàn
        if (booking.getStatus() != BookingStatus.PENDING || booking.getPaymentMethod() != PaymentMethod.PAYPAL)
            throw new IllegalStateException("Booking không ở trạng thái chờ PayPal!");
        if (booking.getBookingTime() == null || !booking.getBookingTime().isAfter(LocalDateTime.now()))
            throw new IllegalStateException("Đã quá giờ đặt bàn!");
        List<Booking> group = booking.belongsToGroup() ? bookingSupport.groupMembers(booking) : List.of(booking);
        for (Booking member : group) {
            CoffeeTable table = member.getTable();
            if (member.getStatus() != BookingStatus.PENDING || table == null || !table.isActive()
                    || table.getStatus() == TableStatus.OUT_OF_SERVICE) {
                throw new IllegalStateException(table == null ? "Lịch đặt chưa có bàn." : table.getTableName() + " không còn khả dụng.");
            }
            if (bookingSupport.isTableBookingConflict(table.getId(), member.getBookingTime(), member.getId())) {
                throw TableAlreadyBookedException.forBooking(table.getTableName());
            }
        }
    }

    private Order getPayPalOrder(String token) throws Exception {
        return payPalHttpClient.execute(new OrdersGetRequest(token)).result();
    }

    private void verifyPayPalReference(OrderDetail bill, Order remote) {
        if (remote == null || !Objects.equals(bill.getPaypalOrderId(), remote.id())
                || remote.purchaseUnits() == null || remote.purchaseUnits().size() != 1
                || !Objects.equals("ORDER_" + bill.getId(), remote.purchaseUnits().get(0).referenceId()))
            throw new IllegalStateException("Giao dịch PayPal không thuộc hóa đơn này!");
    }

    private boolean isDefinitivelyFailed(Order remote) {
        var payments = remote.purchaseUnits().get(0).payments();
        if (payments == null || payments.captures() == null || payments.captures().isEmpty())
            return "VOIDED".equalsIgnoreCase(remote.status());
        return payments.captures().stream().allMatch(c -> "DECLINED".equalsIgnoreCase(c.status())
                || "FAILED".equalsIgnoreCase(c.status()));
    }

    private String verifyCompletedCapture(OrderDetail bill, Order remote) {
        verifyPayPalReference(bill, remote);
        if (!"COMPLETED".equalsIgnoreCase(remote.status()))
            throw new IllegalStateException("PayPal chưa xác nhận hoàn tất!");
        var payments = remote.purchaseUnits().get(0).payments();
        if (payments == null || payments.captures() == null || payments.captures().size() != 1)
            throw new IllegalStateException("Không có đúng một giao dịch capture PayPal!");
        var capture = payments.captures().get(0);
        if (!"COMPLETED".equalsIgnoreCase(capture.status()) || capture.id() == null || capture.id().isBlank()
                || capture.amount() == null || !"USD".equalsIgnoreCase(capture.amount().currencyCode())
                || bill.getPaypalExpectedUsd() == null
                || new BigDecimal(capture.amount().value()).compareTo(bill.getPaypalExpectedUsd()) != 0)
            throw new IllegalStateException("Capture chưa hoàn tất hoặc số tiền PayPal không khớp!");
        return capture.id();
    }

    @Transactional(rollbackFor = Exception.class, isolation = Isolation.READ_COMMITTED)
    public boolean captureOrder(String paypalToken, Integer orderId) throws Exception {
        OrderDetail order = lockPayPalBill(orderId);
        requireCurrentPayPalAttempt(order, paypalToken);
        if (order.getPaymentStatus() == PaymentStatus.PAID) return true;
        requirePayPalAmountUnchanged(order);
        Order remote = getPayPalOrder(paypalToken);
        verifyPayPalReference(order, remote);
        return captureVerifiedPayPalOrder(order, remote);
    }

    /** Completes an approved checkout if the browser cannot reach the return callback. */
    @Transactional(rollbackFor = Exception.class, isolation = Isolation.READ_COMMITTED)
    public PayPalPaymentCheck checkPublicPayPalPayment(Integer orderId, String paypalOrderId, String accessToken) throws Exception {
        OrderDetail order = lockPayPalBill(orderId);
        if (order.getTakeawayAccessHash() != null) takeawayAccess.requireOrderAccess(order, accessToken);
        else checkPayPalAccess(order);
        requireCurrentPayPalAttempt(order, paypalOrderId);
        if (order.getPaymentStatus() == PaymentStatus.PAID) return paidPayPalResult(orderId);

        requirePayPalAmountUnchanged(order);
        Order remote = getPayPalOrder(paypalOrderId);
        verifyPayPalReference(order, remote);
        if (isDefinitivelyFailed(remote) || "APPROVED".equalsIgnoreCase(remote.status())
                || "COMPLETED".equalsIgnoreCase(remote.status())) {
            return captureVerifiedPayPalOrder(order, remote) ? paidPayPalResult(orderId)
                    : new PayPalPaymentCheck(PaymentStatus.UNPAID, false, true);
        }
        return new PayPalPaymentCheck(PaymentStatus.UNPAID, false, false);
    }

    private PayPalPaymentCheck paidPayPalResult(Integer orderId) {
        return new PayPalPaymentCheck(PaymentStatus.PAID, isPaidBookingReviewRequired(orderId), false);
    }

    public record PayPalPaymentCheck(PaymentStatus paymentStatus, boolean bookingReviewRequired, boolean failed) {}

    private void requireCurrentPayPalAttempt(OrderDetail order, String paypalToken) {
        if (order.getPaymentMethod() != PaymentMethod.PAYPAL || paypalToken == null
                || !Objects.equals(paypalToken, order.getPaypalOrderId())) {
            throw new IllegalArgumentException("Token PayPal không thuộc hóa đơn này!");
        }
    }

    private void requirePayPalAmountUnchanged(OrderDetail order) {
        if (order.getPaymentStatus() != PaymentStatus.UNPAID || order.getPaypalExpectedVnd() == null
                || order.getFinalAmount() == null || order.getFinalAmount().compareTo(order.getPaypalExpectedVnd()) != 0) {
            throw new IllegalStateException("Hóa đơn không hợp lệ hoặc đã thay đổi. Cần đối soát trước khi thanh toán!");
        }
    }

    private boolean captureVerifiedPayPalOrder(OrderDetail order, Order remote) throws Exception {
        Integer orderId = order.getId();
        String paypalToken = order.getPaypalOrderId();
        Booking booking = bookingRepository.findByOrderDetailId(orderId).orElse(null);
        if (isDefinitivelyFailed(remote)) {
            recordFailedPayPalAttempt(order, booking, "PayPal từ chối hoặc hủy giao dịch");
            return false;
        }
        User customer = order.getCustomer();
        if (customer != null) entityManager.refresh(customer, LockModeType.PESSIMISTIC_WRITE);
        Voucher voucher = order.getVoucher();
        if (voucher != null) entityManager.refresh(voucher, LockModeType.PESSIMISTIC_WRITE);
        if (!"COMPLETED".equalsIgnoreCase(remote.status())) {
            if (!"APPROVED".equalsIgnoreCase(remote.status())) {
                if ("VOIDED".equalsIgnoreCase(remote.status())) {
                    recordFailedPayPalAttempt(order, booking, "PayPal đã hủy giao dịch");
                    return false;
                }
                throw new IllegalStateException("PayPal chưa sẵn sàng capture. Vui lòng kiểm tra lại giao dịch!");
            }
            validatePayPalBookingBeforeCapture(order, booking);
            if (voucher != null && voucher.getUsageLimit() != null
                    && (voucher.getUsedCount() == null ? 0 : voucher.getUsedCount()) >= voucher.getUsageLimit()) {
                throw new IllegalStateException("Hết ưu đãi. Voucher không còn lượt để thanh toán hóa đơn này.");
            }
            var amount = remote.purchaseUnits().get(0).amountWithBreakdown();
            if (amount == null || !"USD".equalsIgnoreCase(amount.currencyCode())
                    || new BigDecimal(amount.value()).compareTo(order.getPaypalExpectedUsd()) != 0)
                throw new IllegalStateException("Số tiền PayPal không khớp trước capture!");
            OrdersCaptureRequest request = new OrdersCaptureRequest(paypalToken);
            request.requestBody(new OrderRequest());
            // GET trước mỗi lần capture giúp khôi phục khi PayPal đã thu tiền nhưng DB chưa commit.
            payPalHttpClient.execute(request);
            remote = getPayPalOrder(paypalToken); // lấy đầy đủ purchase_units và capture
        }
        verifyPayPalReference(order, remote);
        if (isDefinitivelyFailed(remote)) {
            recordFailedPayPalAttempt(order, booking, "PayPal từ chối hoặc hủy giao dịch");
            return false;
        }
        String captureId = verifyCompletedCapture(order, remote);
        boolean bookingPrepaid = booking != null && booking.getStatus() != BookingStatus.COMPLETED;
        String bookingFailure = null;
        if (bookingPrepaid) {
            try { validatePayPalBookingBeforeCapture(order, booking); }
            catch (IllegalStateException e) { bookingFailure = e.getMessage(); }
        }
        boolean bookingNeedsReview = bookingFailure != null;
        order.setPaypalCaptureId(captureId);
        order.setPaymentStatus(PaymentStatus.PAID);
        order.setPaymentTime(LocalDateTime.now());
        orderDetailRepository.save(order);
        if (voucher != null) {
            voucher.setUsedCount(voucher.getUsedCount() == null ? 1 : voucher.getUsedCount() + 1);
            voucherRepository.save(voucher);
        }
        recordCustomerSpending(order);
        if (bookingNeedsReview) {
            // PayPal đã thu tiền: không mất dấu giao dịch vì lịch hẹn đã hết/trùng.
            booking.setStatus(BookingStatus.CANCELLED);
            booking.setPaymentStatus(PaymentStatus.PAID);
            booking.setIsPrepaid(true);
            booking.setIsLocked(true);
            booking.setCancelReason("Đã thu PayPal nhưng không thể duyệt lịch; cần đối soát/hoàn tiền.");
            cancelOtherGroupMembers(booking);
            order.setTable(null);
            orderDetailRepository.save(order);
            booking.setPaypalOrderId(paypalToken);
            bookingRepository.save(booking);
        } else if (bookingPrepaid) approveVerifiedBooking(booking, order);
        else if (booking != null) {
            booking.setPaymentStatus(PaymentStatus.PAID);
            booking.setPaymentMethod(PaymentMethod.PAYPAL);
            booking.setPaypalOrderId(paypalToken);
            bookingRepository.save(booking);
        }
        CoffeeTable table = order.getTable();
        if (!bookingPrepaid && table != null && table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
            refreshTableStatusAfterPayment(table, orderId);
        }
        // Không xóa OrderTable mới nhất. Bill đã được chốt trước khi tạo QR.
        List<OrderDetailItem> items = orderDetailItemRepository.findByOrderDetail_Id(orderId);
        schedulePaidNotifications(order, bookingPrepaid ? null : table, items);
        if (bookingNeedsReview) {
            bookingSupport.notifyBookingStatus(booking, "BOOKING_PAYMENT_REVIEW",
                    "Lịch đặt #" + booking.getId() + " đã thu PayPal nhưng cần đối soát. " + bookingFailure);
        } else if (bookingPrepaid) {
            bookingSupport.notifyBookingStatus(booking, "BOOKING_PAID_APPROVED",
                    "Lịch đặt #" + booking.getId() + " tại " + booking.getTable().getTableName()
                            + " đã thanh toán PayPal và được xác nhận.");
        }
        return true;
    }

    private void refreshTableStatusAfterPayment(CoffeeTable table, Integer paidOrderId) {
        boolean anotherRequest = orderSupport.findCurrentUnpaidBills(table).stream()
                .anyMatch(other -> !Objects.equals(other.getId(), paidOrderId)
                        && (other.hasCashPaymentRequest() || other.getPaypalOrderId() != null));
        table.setStatus(anotherRequest ? TableStatus.PAYMENT_REQUESTED : TableStatus.OCCUPIED);
        coffeeTableRepository.save(table);
    }

    @Transactional
    public void cancelPublicDraft(Integer orderId, String token, String accessToken, boolean keepTakeaway) {
        OrderDetail order = lockPayPalBill(orderId);
        if (order.getTakeawayAccessHash() == null) {
            cancelPayPalFromClient(orderId, "Khách đã yêu cầu hủy đơn chưa thanh toán", token);
            return;
        }
        takeawayAccess.requireOrderAccess(order, accessToken);
        if (order.getPaymentStatus() != PaymentStatus.UNPAID) throw new IllegalStateException("Đơn đã thanh toán.");
        verifyUncapturedPayPalAttempt(order);
        if (keepTakeaway) {
            if (order.getPaymentMethod() != PaymentMethod.PAYPAL) return;
            clearPayPalAttempt(order, null);
            order.setPaymentMethod(null);
            publishTakeawayEvent(order, "PAYMENT_CANCELLED", "", "");
        } else {
            retireUnpaidAttempt(order, null, "Khách hủy đơn mang về chưa thanh toán");
            publishTakeawayEvent(order, "TAKEAWAY_CANCELLED", "Khách đã hủy đơn mang về #" + orderId + ".", "");
        }
    }

    @Transactional
    public void cancelOrderPayment(Integer orderId, String reason) {
        if (orderId == null) return;
        OrderDetail order = lockPayPalBill(orderId);
        if (order.getPaymentStatus() == PaymentStatus.PAID)
            throw new IllegalStateException("Hóa đơn đã thanh toán; không thể hủy giao dịch!");
        if (order.getPaymentMethod() != PaymentMethod.PAYPAL) return;
        Booking booking = bookingRepository.findByOrderDetailId(orderId).orElse(null);
        verifyUncapturedPayPalAttempt(order);
        retireUnpaidAttempt(order, booking, reason);
    }

    @Transactional
    public void cancelStaffPayPalAttempt(Integer orderId, String paypalOrderId) {
        resolveCashPaymentActor();
        if (cancelPayPalCheckout(orderId, paypalOrderId)) {
            auditLogService.log("CANCEL_PAYPAL_PAYMENT", "order_detail", orderId,
                    "đã đóng phiên thanh toán PayPal của đơn #" + orderId + ".", null, null);
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public boolean cancelPayPalCheckout(Integer orderId, String paypalOrderId) {
        if (paypalOrderId == null || paypalOrderId.isBlank())
            throw new IllegalArgumentException("Thiếu mã giao dịch PayPal.");
        OrderDetail order = lockPayPalBill(orderId);
        if (order.getPaymentStatus() != PaymentStatus.UNPAID)
            throw new IllegalStateException("Đơn không còn ở trạng thái chưa thanh toán. Vui lòng kiểm tra lại.");
        if (order.getPaypalOrderId() == null) return false;
        if (!Objects.equals(paypalOrderId, order.getPaypalOrderId()))
            throw new IllegalArgumentException("Mã PayPal của đơn đã thay đổi. Vui lòng tải lại.");

        verifyUncapturedPayPalAttempt(order);
        Booking booking = bookingRepository.findByOrderDetailId(orderId).orElse(null);
        clearPayPalAttempt(order, booking);
        if (!isPayPalBookingDraft(booking)) order.setPaymentMethod(null);

        String message = "Đã đóng PayPal. Đơn #" + orderId + " vẫn chưa thanh toán.";
        CoffeeTable table = order.getTable();
        if (table != null && (booking == null || booking.getStatus() == BookingStatus.COMPLETED)) {
            if (table.getStatus() == TableStatus.PAYMENT_REQUESTED) refreshTableStatusAfterPayment(table, orderId);
            schedulePayPalTableEvent(order, "PAYPAL_FAILED", message);
        } else if (order.getOrderType() == OrderType.TAKEAWAY) {
            publishTakeawayEvent(order, "PAYMENT_CANCELLED", message, "");
        }
        return true;
    }

    private void verifyUncapturedPayPalAttempt(OrderDetail order) {
        if (order.getPaypalOrderId() != null) {
            try {
                Order remote = getPayPalOrder(order.getPaypalOrderId());
                verifyPayPalReference(order, remote);
                // APPROVED/COMPLETED hoặc trạng thái không rõ: không được xóa/đổi phương thức.
                var payments = remote.purchaseUnits().get(0).payments();
                boolean hasCapture = payments != null && payments.captures() != null && !payments.captures().isEmpty();
                if (!isDefinitivelyFailed(remote) && (hasCapture || !("CREATED".equalsIgnoreCase(remote.status())
                        || "VOIDED".equalsIgnoreCase(remote.status())
                        || "PAYER_ACTION_REQUIRED".equalsIgnoreCase(remote.status()))))
                    throw new IllegalStateException("Giao dịch đang chờ đối soát. Không hủy khi chưa biết kết quả PayPal!");
            } catch (Exception e) {
                throw new IllegalStateException("Chưa thể xác nhận giao dịch PayPal chưa thu tiền; giữ nguyên hóa đơn.", e);
            }
        }
    }

    @Transactional
    public void cancelPayPalFromClient(Integer orderId, String reason, String token) {
        OrderDetail bill = lockPayPalBill(orderId);
        if (token != null && !token.isBlank()) {
            if (!Objects.equals(token, bill.getPaypalOrderId()))
                throw new IllegalArgumentException("Token PayPal không thuộc hóa đơn!");
        } else {
            checkPayPalAccess(bill);
        }
        cancelOrderPayment(orderId, reason);
    }

    @Transactional(readOnly = true)
    public boolean isPaidBookingReviewRequired(Integer orderId) {
        return bookingRepository.findByOrderDetailId(orderId)
                .map(b -> b.getPaymentStatus() == PaymentStatus.PAID && b.getStatus() == BookingStatus.CANCELLED)
                .orElse(false);
    }

    private boolean isPayPalBookingDraft(Booking booking) {
        return booking != null && booking.getStatus() == BookingStatus.PENDING && booking.isUnpaidPayPalBooking();
    }

    private void recordFailedPayPalAttempt(OrderDetail bill, Booking booking, String reason) {
        if (bill.getTakeawayAccessHash() != null) {
            clearPayPalAttempt(bill, booking);
            bill.setPaymentMethod(null);
            publishTakeawayEvent(bill, "PAYMENT_FAILED", "", "");
        } else if (!isPayPalBookingDraft(booking)) {
            retireUnpaidAttempt(bill, booking, reason);
        }
    }

    private void clearPayPalAttempt(OrderDetail bill, Booking booking) {
        bill.setPaypalOrderId(null);
        bill.setInvoicePricing(null);
        bill.setPaypalExpectedUsd(null);
        bill.setPaypalExpectedVnd(null);
        bill.setPaypalApproveUrl(null);
        bill.setPaypalCreatedAt(null);
        if (booking != null) booking.setPaypalOrderId(null);
    }

    private void retireUnpaidAttempt(OrderDetail bill, Booking booking, String reason) {
        clearPayPalAttempt(bill, booking);
        if (booking != null && booking.getStatus() != BookingStatus.COMPLETED) {
            booking.setStatus(BookingStatus.CANCELLED);
            booking.setCancelReason(reason != null && reason.length() <= 500 ? reason : "Giao dịch PayPal chưa hoàn tất");
            booking.setIsLocked(false);
            cancelOtherGroupMembers(booking);
            bookingRepository.save(booking);
            bill.setTable(null); // không đưa hóa đơn đặt bàn thất bại vào phiên bàn của khách khác
        }
        if (bill.getOrderType() == OrderType.TAKEAWAY || (booking != null && booking.getStatus() == BookingStatus.CANCELLED)) {
            List<OrderDetailItem> items = orderDetailItemRepository.findByOrderDetail_Id(bill.getId());
            items.forEach(i -> i.setStatus(OrderItemStatus.CANCELLED));
            orderDetailItemRepository.saveAll(items);
        } else if (bill.getTable() != null) {
            // Hủy một lần thử PayPal, không tự tạo yêu cầu CASH. Giữ nguyên bill và món.
            if (booking != null) {
                bookingRepository.save(booking);
            }
            CoffeeTable table = bill.getTable();
            boolean otherRequests = orderSupport.findCurrentUnpaidBills(table).stream()
                    .anyMatch(other -> !Objects.equals(other.getId(), bill.getId())
                            && (other.getPaypalOrderId() != null || other.hasCashPaymentRequest()));
            if (!otherRequests && table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
                table.setStatus(TableStatus.OCCUPIED);
                coffeeTableRepository.save(table);
            }
            schedulePayPalTableEvent(bill, "PAYPAL_FAILED",
                    "Giao dịch PayPal chưa hoàn tất. Hóa đơn vẫn chưa thanh toán; không tự yêu cầu tiền mặt.");
        }
        orderDetailRepository.save(bill);
    }

    private void cancelOtherGroupMembers(Booking booking) {
        if (!booking.belongsToGroup()) return;
        for (Booking member : bookingSupport.groupMembers(booking)) {
            if (member.getId().equals(booking.getId())) continue;
            member.setStatus(BookingStatus.CANCELLED);
            member.setCancelReason(booking.getCancelReason());
            member.setIsLocked(false);
            member.setPaymentStatus(booking.getPaymentStatus());
        }
    }

    private void schedulePayPalTableEvent(OrderDetail bill, String type, String message) {
        Integer tableId = bill.getTable().getId();
        Map<String, Object> payload = Map.of(
                "type", type, "tableId", tableId, "orderId", bill.getId(),
                "source", "ORDER_DETAIL", "paymentMethod", "PAYPAL", "message", message);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCommit() {
                sendPaymentEvent("/topic/cashiers", payload);
                sendPaymentEvent("/topic/waiters", payload);
                sendPaymentEvent("/topic/table/" + tableId, payload);
            }
        });
    }

    private void recordCustomerSpending(OrderDetail order) {
        if (order == null || order.getCustomer() == null || order.getCustomer().getId() == null) {
            return;
        }

        BigDecimal paidAmount = order.getFinalAmount() != null
                ? order.getFinalAmount()
                : (order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO);

        if (paidAmount.compareTo(BigDecimal.ZERO) <= 0) {
            return;
        }

        User customer = userRepository.findById(order.getCustomer().getId()).orElse(null);
        if (customer == null) {
            return;
        }

        entityManager.refresh(customer, LockModeType.PESSIMISTIC_WRITE);
        BigDecimal currentSpent = customer.getTotalSpent() != null ? customer.getTotalSpent() : BigDecimal.ZERO;
        customer.setTotalSpent(currentSpent.add(paidAmount));

        userRepository.save(customer);
    }







    private String generateQrBase64(String text, int width, int height) throws Exception {
        QRCodeWriter qrCodeWriter = new QRCodeWriter();
        BitMatrix bitMatrix = qrCodeWriter.encode(text, BarcodeFormat.QR_CODE, width, height);
        ByteArrayOutputStream outputStream = new ByteArrayOutputStream();
        MatrixToImageWriter.writeToStream(bitMatrix, "PNG", outputStream);
        return "data:image/png;base64," + Base64.getEncoder().encodeToString(outputStream.toByteArray());
    }

    /** Đối soát tự động nếu khách đóng tab hoặc callback bị thất lạc. Không xóa giao dịch chưa rõ kết quả. */
    @org.springframework.scheduling.annotation.Scheduled(fixedDelay = 60000)
    public void reconcilePendingPayPalOrders() {
        var tx = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
        List<Integer> ids = tx.execute(status -> entityManager.createQuery(
                "SELECT o.id FROM OrderDetail o WHERE o.paymentStatus = :unpaid AND o.paypalOrderId IS NOT NULL "
                + "AND o.paypalCreatedAt <= :before ORDER BY o.paypalCreatedAt ASC", Integer.class)
                .setParameter("unpaid", PaymentStatus.UNPAID)
                .setParameter("before", LocalDateTime.now().minusMinutes(15))
                .setMaxResults(100).getResultList());
        if (ids == null) return;
        for (Integer id : ids) {
            try {
                tx.executeWithoutResult(status -> {
                    try {
                        OrderDetail bill = lockPayPalBill(id);
                        if (bill.getPaymentStatus() != PaymentStatus.UNPAID || bill.getPaypalOrderId() == null) return;
                        Order remote = getPayPalOrder(bill.getPaypalOrderId());
                        verifyPayPalReference(bill, remote);
                        if ("COMPLETED".equalsIgnoreCase(remote.status())) {
                            captureOrder(bill.getPaypalOrderId(), id);
                        } else if (isDefinitivelyFailed(remote) || "CREATED".equalsIgnoreCase(remote.status())
                                || "PAYER_ACTION_REQUIRED".equalsIgnoreCase(remote.status())) {
                            cancelOrderPayment(id, "Hết thời gian chờ thanh toán PayPal");
                        } else if ("APPROVED".equalsIgnoreCase(remote.status())) {
                            // Người mua đã duyệt, backend có thể hoàn tất capture nếu điều kiện booking còn hợp lệ.
                            captureOrder(bill.getPaypalOrderId(), id);
                        }
                    } catch (Exception e) { throw new IllegalStateException("Cần đối soát PayPal #" + id, e); }
                });
            } catch (RuntimeException e) {
                System.err.println("Đối soát PayPal chưa hoàn tất cho hóa đơn #" + id + ": " + e.getMessage());
            }
        }
    }

    @Transactional(readOnly = true)
    public Integer findBookingIdByOrderId(Integer orderId) {
        if (orderId == null) return null;
        return bookingRepository.findByOrderDetailId(orderId)
                .filter(booking -> booking.getStatus() != BookingStatus.COMPLETED)
                .map(Booking::getId)
                .orElse(null);
    }

    public String getFrontendUrl() {
        return frontendUrl;
    }
}
