package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.dto.request.public_api.OrderRequest;
import danang_coffee_api.dto.request.customer.CartItemRequest;
import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.entity.*;
import danang_coffee_api.enums.*;
import danang_coffee_api.repository.*;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.TableCallService;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.OrderCancellationNote;
import danang_coffee_api.service.ProductStockService;
import danang_coffee_api.service.public_api.OrderPaymentService;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import danang_coffee_api.service.public_api.TakeawayOrderService;
import danang_coffee_api.service.staff.StaffAttendance.WaiterOrderService;
import danang_coffee_api.service.staff.StaffAttendance.WaiterServingService;
import jakarta.persistence.*;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.support.*;
import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class StaffActivityService {
    private final OrderPaymentService payment;
    private final CashierPaymentService cashierPayment;
    private final CashierInvoiceService invoices;
    private final CashierShiftService cashierShifts;
    private final CashierService.CashierSupport support;
    private final PublicOrderSupport publicSupport;
    private final WaiterOrderService orders;
    private final WaiterServingService serving;
    private final UserRepository users;
    private final VoucherRepository vouchers;
    private final BookingRepository bookings;
    private final OrderDetailItemRepository detailItems;
    private final OrderTableItemRepository tableItems;
    private final OrderTableRepository tableOrders;
    private final SimpMessagingTemplate messaging;
    private final TableCallService tableCalls;
    private final ProductStockService stock;
    private final OrderSocketNotifications orderSocket;
    private final AuditLogService auditLog;
    private final TakeawayOrderService takeaway;
    @PersistenceContext private EntityManager em;

    private User actor() {
        return payment.resolveCashPaymentActor();
    }
    private static void require(boolean ok, String msg) { if (!ok) throw new IllegalStateException(msg); }
    private static boolean paid(PaymentStatus s) { return s == PaymentStatus.PAID || s == PaymentStatus.PAID_ADVANCE; }
    private static boolean active(OrderItemStatus s) { return s != OrderItemStatus.CANCELLED && s != OrderItemStatus.IN_CART; }
    private User customer(Long id, String email, String phone) {
        if (id == null && (email == null || email.isBlank()) && (phone == null || phone.isBlank())) return null;
        User u = id != null ? users.findById(id).orElse(null) : email != null && !email.isBlank() ? users.findByEmail(email.trim()).orElse(null) : users.findByPhone(phone.trim()).orElse(null);
        require(u != null && Boolean.TRUE.equals(u.getIsActive()) && u.getRole() != null && "CUSTOMER".equals(String.valueOf(u.getRole().getRoleName()).toUpperCase(Locale.ROOT).replaceFirst("^ROLE_", "")), "Không tìm thấy khách hàng hoạt động!");
        require(email == null || email.isBlank() || email.trim().equalsIgnoreCase(u.getEmail()), "Email không khớp khách hàng!");
        require(phone == null || phone.isBlank() || phone.trim().equals(u.getPhone()), "SĐT không khớp khách hàng!");
        return u;
    }
    private CoffeeTable lockTable(Integer id) {
        CoffeeTable t = em.find(CoffeeTable.class, id, LockModeType.PESSIMISTIC_WRITE);
        require(t != null && t.isActive(), "Không tìm thấy bàn!");
        return t;
    }
    private void activeTable(CoffeeTable t) {
        if (t != null) require(t.getStatus() == TableStatus.OCCUPIED || t.getStatus() == TableStatus.PAYMENT_REQUESTED, "Bàn không có phiên hoạt động!");
    }
    private OrderTable temp(Integer id) {
        OrderTable t = em.find(OrderTable.class, id);
        require(t != null, "Đơn tạm không còn tồn tại, hãy tải lại!");
        if (t.getTable() != null) { em.refresh(t.getTable(), LockModeType.PESSIMISTIC_WRITE); activeTable(t.getTable()); }
        em.refresh(t, LockModeType.PESSIMISTIC_WRITE);
        return t;
    }
    private OrderDetail bill(Integer id) {
        OrderDetail d = em.find(OrderDetail.class, id);
        require(d != null, "Không tìm thấy hóa đơn!");
        if (d.getTable() != null) em.refresh(d.getTable(), LockModeType.PESSIMISTIC_WRITE);
        em.refresh(d, LockModeType.PESSIMISTIC_WRITE);
        return d;
    }
    private void editable(OrderDetail d) {
        require(d.getPaymentStatus() == PaymentStatus.UNPAID && d.getPaypalOrderId() == null, "Bill đã thanh toán hoặc đang có giao dịch PayPal!");
        activeTable(d.getTable());
        Booking b = bookings.findByOrderDetailId(d.getId()).orElse(null);
        require(b == null ? d.getOrderType() != OrderType.BOOKING : b.getStatus() == BookingStatus.COMPLETED, "Booking chưa check-in!");
        if (d.getTable() != null && d.getTable().getSessionStartTime() != null && b == null)
            require(d.getStartTime() != null && !d.getStartTime().isBefore(d.getTable().getSessionStartTime().minusSeconds(5)), "Bill không thuộc phiên bàn hiện tại!");
    }
    private void validateVoucher(Voucher v, User u) {
        if (v == null) return;
        LocalDateTime now = LocalDateTime.now();
        require(!Boolean.FALSE.equals(v.getIsActive()) && (v.getStartDate() == null || !now.isBefore(v.getStartDate())) && (v.getEndDate() == null || !now.isAfter(v.getEndDate())) && (v.getUsageLimit() == null || v.getUsedCount() == null || v.getUsedCount() < v.getUsageLimit()), "Voucher không còn hiệu lực!");
        publicSupport.validateVoucherEligibilityForCustomer(v, u);
    }
    private void event(String type, Integer tableId, Integer orderId) {
        var table = tableId == null ? null : em.find(CoffeeTable.class, tableId);
        String label = table == null ? "Đơn #" + orderId : table.getTableName();
        String description = switch (type) {
            case "PAYPAL_REQUESTED" -> "đang chờ thanh toán PayPal";
            case "PAYMENT_REQUESTED" -> "đang chờ thanh toán tiền mặt";
            case "INVOICE_APPROVED" -> "đã xác nhận yêu cầu thanh toán";
            case "TAKEAWAY_COMPLETED" -> "đã giao cho khách";
            case "ITEM_CANCELLED" -> "vừa hủy một món chưa pha";
            case "ITEM_EDITED" -> "vừa cập nhật số lượng hoặc ghi chú món";
            case "TAKEAWAY_UPDATED" -> "vừa cập nhật món mang về";
            default -> "vừa cập nhật đơn hàng";
        };
        Map<String,Object> e = new HashMap<>();
        e.put("type", type);
        e.put("message", label + " · " + description);
        if ("PAYMENT_REQUESTED".equals(type)) {
            e.put("source", "ORDER_DETAIL");
            e.put("paymentMethod", PaymentMethod.CASH.name());
        }
        if (table != null) e.put("tableName", table.getTableName());
        if (tableId != null) e.put("tableId", tableId); if (orderId != null) e.put("orderId", orderId);
        Runnable send = () -> { List<String> topics = new ArrayList<>(List.of("/topic/waiters", "/topic/cashiers", "/topic/bartender")); if (tableId != null) topics.add("/topic/table/" + tableId); for (String topic : topics) try { messaging.convertAndSend(topic, e); } catch (Exception ignored) {} };
        if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() { @Override public void afterCommit() { send.run(); } }); else send.run();
    }
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Map<String,Object> createOrder(Integer tableId, OrderRequest req) {
        User staff = actor();
        if (req.getCustomerId() != null) customer(req.getCustomerId(), null, null);
        OrderTable t = tableId == null ? orders.orderForTakeaway(req, staff.getId()) : orders.orderForTable(tableId, req, staff.getId());
        if (req.getVoucherCode() != null && !req.getVoucherCode().isBlank() && t.getVoucher() != null) {
            validateVoucher(t.getVoucher(), t.getCustomer());
            requireVoucherAmount(t.getVoucher(), support.tableVoucherTotals(tableItems.findByOrderTable_Id(t.getId())).eligible(t.getVoucher()));
        }
        return Map.of("id", t.getId(), "orderId", t.getId(), "source", "ORDER_TABLE", "paymentStatus", "UNPAID");
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void appendTakeaway(Integer orderId, String source, OrderRequest request) {
        actor();
        List<OrderRequest.OrderItemRequest> items = request == null ? null : request.getItems();
        if (items == null || items.isEmpty()) throw new IllegalArgumentException("Chọn món để thêm vào đơn.");
        for (var item : items) {
            if (item == null || item.getQuantity() == null || item.getQuantity() < 1 || item.getQuantity() > 99) {
                throw new IllegalArgumentException("Số lượng món phải từ 1 đến 99.");
            }
            if (item.getNote() != null && item.getNote().length() > 255) {
                throw new IllegalArgumentException("Ghi chú tối đa 255 ký tự.");
            }
        }
        if ("ORDER_TABLE".equals(source)) {
            OrderTable order = temp(orderId);
            require(order.getTable() == null && order.getOrderType() == OrderType.TAKEAWAY, "Đây không phải đơn mang về.");
            orders.appendTakeawayItems(order, items);
            event("TAKEAWAY_UPDATED", null, orderId);
        } else if ("ORDER_DETAIL".equals(source)) {
            OrderDetail order = bill(orderId);
            takeaway.appendPendingItems(order, items.stream().map(StaffActivityService::toCartItem).toList());
        } else throw new IllegalArgumentException("Thiếu nguồn đơn hàng hợp lệ.");
    }

    private static CartItemRequest toCartItem(OrderRequest.OrderItemRequest line) {
        var item = new CartItemRequest();
        boolean combo = line.getComboId() != null || Boolean.TRUE.equals(line.getIsCombo());
        item.setProductId(combo ? null : line.getProductId());
        item.setComboId(combo && line.getComboId() == null ? line.getProductId() : line.getComboId());
        item.setQuantity(line.getQuantity());
        item.setSizeName(line.getSizeName());
        item.setNote(line.getNote());
        if (line.getToppings() != null) item.setToppings(line.getToppings().stream().filter(Objects::nonNull)
                .map(t -> new CartItemRequest.CartItemToppingRequest(t.getToppingId(), t.getQuantity())).toList());
        return item;
    }
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void confirmDineInItems(Integer orderId, String source, List<Integer> itemIds) {
        actor();
        require(itemIds != null && !itemIds.isEmpty() && itemIds.stream().allMatch(id -> id != null && id > 0),
                "Hãy chọn ít nhất một món hợp lệ để xác nhận.");
        Set<Integer> requestedIds = Set.copyOf(itemIds);
        CoffeeTable table;
        List<Integer> confirmedIds;

        if ("ORDER_TABLE".equals(source)) {
            OrderTable order = temp(orderId);
            table = order.getTable();
            requireDineInSession(table, order.getOrderType(), order.getStartTime());
            List<OrderTableItem> items = tableItems.findByOrderTable_Id(orderId).stream()
                    .filter(item -> requestedIds.contains(item.getId()) && active(item.getStatus())).toList();
            require(items.size() == requestedIds.size(), "Có món đã hủy hoặc đã chuyển sang hóa đơn khác. Hãy tải lại đơn.");
            List<OrderTableItem> awaiting = items.stream()
                    .filter(item -> item.getStatus() == OrderItemStatus.AWAITING_CONFIRMATION).toList();
            awaiting.forEach(item -> item.setStatus(OrderItemStatus.PENDING));
            confirmedIds = awaiting.stream().map(OrderTableItem::getId).toList();
        } else if ("ORDER_DETAIL".equals(source)) {
            OrderDetail order = bill(orderId);
            table = order.getTable();
            requireDineInSession(table, order.getOrderType(), order.getStartTime());
            List<OrderDetailItem> items = detailItems.findByOrderDetail_Id(orderId).stream()
                    .filter(item -> requestedIds.contains(item.getId()) && active(item.getStatus())).toList();
            require(items.size() == requestedIds.size(), "Có món đã hủy hoặc không thuộc đơn này. Hãy tải lại đơn.");
            List<OrderDetailItem> awaiting = items.stream()
                    .filter(item -> item.getStatus() == OrderItemStatus.AWAITING_CONFIRMATION).toList();
            awaiting.forEach(item -> item.setStatus(OrderItemStatus.PENDING));
            confirmedIds = awaiting.stream().map(OrderDetailItem::getId).toList();
        } else {
            throw new IllegalArgumentException("Thiếu nguồn đơn hàng hợp lệ.");
        }

        if (!confirmedIds.isEmpty()) {
            String areaName = table.getArea() == null || table.getArea().getAreaName() == null
                    ? "Khu vực chung" : table.getArea().getAreaName();
            String summary = "đã xác nhận " + confirmedIds.size() + " món trong đơn #" + orderId
                    + " tại " + table.getTableName() + " · " + areaName + ".";
            auditLog.log("CONFIRM_DINE_IN_ITEMS", "ORDER_TABLE".equals(source) ? "order_table" : "order_detail",
                    orderId, summary, null, Map.of("itemIds", confirmedIds, "status", OrderItemStatus.PENDING));
            String message = table.getTableName() + " · " + areaName + " có " + confirmedIds.size() + " món chờ pha.";
            Map<String, Object> update = Map.of("type", "TABLE_UPDATED", "tableId", table.getId(), "orderId", orderId);
            orderSocket.convertAndSend("/topic/waiters", update);
            orderSocket.convertAndSend("/topic/cashiers", update);
            orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                    "type", "TABLE_UPDATED", "tableId", table.getId(), "orderId", orderId,
                    "message", "Phục vụ đã xác nhận " + confirmedIds.size() + " món và gửi xuống pha chế."));
            orderSocket.convertAndSend("/topic/bartender", Map.of(
                    "type", "NEW_ORDER", "orderType", "DINE_IN", "source", source, "orderId", orderId,
                    "tableId", table.getId(), "tableName", table.getTableName(), "areaName", areaName, "message", message));
            orderSocket.publishTableActivity("DINE_IN_ITEMS_CONFIRMED", orderId, table.getId(), message);
        }
    }

    private void requireDineInSession(CoffeeTable table, OrderType type, LocalDateTime startTime) {
        require(table != null && table.isActive() && (type == null || type == OrderType.DINE_IN),
                "Chỉ xác nhận món gọi tại bàn.");
        activeTable(table);
        if (table.getSessionStartTime() != null) {
            require(startTime != null && !startTime.isBefore(table.getSessionStartTime().minusSeconds(5)),
                    "Đơn không thuộc phiên bàn hiện tại.");
        }
    }

    @Transactional(rollbackFor = Exception.class)
    public Map<String,Object> preparePayPal(Integer id, String source, Long customerId, String email, String phone) throws Exception {
        User staff = actor();
        User u = payment.resolvePaymentCustomer(customerId, email, phone); OrderDetail d;
        if ("ORDER_TABLE".equals(source)) {
            OrderTable t = temp(id);
            List<OrderTableItem> items = tableItems.findByOrderTable_Id(id);
            require(items.stream().anyMatch(i -> active(i.getStatus())) && items.stream().noneMatch(i -> i.getStatus() == OrderItemStatus.IN_CART), "Bill rỗng hoặc còn món chưa gửi!");
            if (u != null) t.setCustomer(u);
            validateVoucher(t.getVoucher(), t.getCustomer());
            d = cashierPayment.migrateTableOrderToDetail(t, PaymentMethod.CASH); em.flush();
        } else if ("ORDER_DETAIL".equals(source)) {
            d = bill(id);
            if (d.getPaypalOrderId() != null) {
                require(u == null || (d.getCustomer() != null && Objects.equals(u.getId(), d.getCustomer().getId())), "Không đổi khách khi giao dịch đang chờ!");
                return payment.createStaffPayPalQrForOrder(d.getId());
            }
            editable(d);
            Booking booking = bookings.findByOrderDetailId(d.getId()).orElse(null);
            if (u != null) { require(booking == null || booking.getCustomer() == null || Objects.equals(booking.getCustomer().getId(), u.getId()), "Không đổi khách của booking!"); d.setCustomer(u); }
            validateVoucher(d.getVoucher(), d.getCustomer());
            cashierPayment.recalculateOrderDetailTotals(d);
        } else throw new IllegalArgumentException("source phải là ORDER_TABLE hoặc ORDER_DETAIL!");
        if (d.getVoucher() != null) {
            BigDecimal eligible = support.detailVoucherTotals(detailItems.findByOrderDetail_Id(d.getId())).eligible(d.getVoucher());
            requireVoucherAmount(d.getVoucher(), eligible);
        }
        if (cashierShifts.isCashier(staff)) d.setCashier(staff);
        // No staff returnUrl: the customer should not be redirected into staff UI.
        Map<String,Object> result = payment.createStaffPayPalQrForOrder(d.getId());
        // OrderPaymentService publishes PAYPAL_REQUESTED for table orders after commit.
        if (d.getTable() == null) event("PAYPAL_REQUESTED", null, d.getId());
        return result;
    }

    public void cancelPayPal(Integer orderId, String paypalOrderId) {
        payment.cancelStaffPayPalAttempt(orderId, paypalOrderId);
    }

    @Transactional
    public InvoiceResponse requestCash(Integer tableId, Integer id, String source, boolean acknowledge) {
        actor(); CoffeeTable t = lockTable(tableId); activeTable(t); OrderDetail d;
        if ("ORDER_TABLE".equals(source)) {
            OrderTable ot = temp(id);
            require(ot.getTable() != null && Objects.equals(ot.getTable().getId(), tableId), "Bill không thuộc bàn này!");
            require(tableItems.findByOrderTable_Id(id).stream().anyMatch(i -> active(i.getStatus())), "Không có món đã gửi!");
            d = cashierPayment.migrateTableOrderToDetail(ot, PaymentMethod.CASH); em.flush();
        } else if ("ORDER_DETAIL".equals(source)) {
            d = bill(id); require(d.getTable() != null && Objects.equals(d.getTable().getId(), tableId), "Bill không thuộc bàn này!"); editable(d);
            // editable() đã kiểm tra UNPAID, không còn token PayPal và đúng phiên.
            if (!acknowledge) d.setPaymentMethod(PaymentMethod.CASH);
            else require(d.getPaymentMethod() == PaymentMethod.CASH, "Bill không phải yêu cầu CASH!");
        } else throw new IllegalArgumentException("Thiếu source hợp lệ!");
        d.setCashRequested(true);
        t.setStatus(TableStatus.PAYMENT_REQUESTED);
        InvoiceResponse invoice = invoices.generateInvoice(d);
        event(acknowledge ? "INVOICE_APPROVED" : "PAYMENT_REQUESTED", tableId, d.getId());
        if (!acknowledge) orderSocket.publishTableActivity("DINE_IN_PAYMENT_REQUESTED", d.getId(), tableId,
                t.getTableName() + " yêu cầu thanh toán tiền mặt.");
        return invoice;
    }

    public void cancelCash(Integer tableId, Integer orderId) {
        payment.cancelStaffCashRequest(tableId, orderId);
    }
    @Transactional(readOnly = true)
    public Map<String,Object> paymentStatus(Integer id, String paypalOrderId) {
        User staff = actor();
        if (paypalOrderId == null || paypalOrderId.isBlank()) {
            OrderDetail order = invoices.findOrderForStaff(id, staff);
            return Map.of("invoice", invoices.generateInvoice(order),
                    "paypalPending", order.getPaypalOrderId() != null && order.getPaymentStatus() == PaymentStatus.UNPAID);
        }

        OrderDetail order = em.find(OrderDetail.class, id);
        if (order == null || !paypalOrderId.equals(order.getPaypalOrderId())) {
            return Map.of("orderId", id, "qrCurrent", false, "paypalPending", false);
        }

        var result = new HashMap<String, Object>();
        var status = Objects.requireNonNullElse(order.getPaymentStatus(), PaymentStatus.UNPAID);
        result.put("orderId", id);
        result.put("qrCurrent", true);
        result.put("paymentStatus", status.name());
        result.put("paypalPending", status == PaymentStatus.UNPAID);
        if (paid(status)) {
            try {
                result.put("invoice", invoices.generateInvoice(invoices.findOrderForStaff(id, staff)));
            } catch (AccessDeniedException ignored) {
                // Tra cứu theo mã PayPal chỉ cấp trạng thái, quyền xem hóa đơn vẫn theo ca.
            }
        }
        return result;
    }
    @Transactional(readOnly = true)
    public List<Map<String,Object>> takeawayOrders() {
        actor(); List<Map<String,Object>> result = new ArrayList<>();
        // Takeaway fulfillment stays in this queue until the customer receives the order.
        List<OrderDetail> ds = em.createQuery("SELECT o FROM OrderDetail o WHERE o.table IS NULL AND o.orderType IN :types AND (o.paymentStatus = :unpaid OR o.startTime >= :today OR EXISTS (SELECT i.id FROM OrderDetailItem i WHERE i.orderDetail = o AND i.status IN :active)) ORDER BY o.startTime DESC", OrderDetail.class)
                .setParameter("types", List.of(OrderType.TAKEAWAY)).setParameter("unpaid", PaymentStatus.UNPAID).setParameter("today", LocalDateTime.now().toLocalDate().atStartOfDay()).setParameter("active", List.of(OrderItemStatus.PENDING, OrderItemStatus.PREPARING, OrderItemStatus.COMPLETED)).getResultList();
        for (OrderDetail d : ds) {
            var items = detailItems.findByOrderDetail_Id(d.getId());
            var tops = support.fetchDetailItemToppings(items.stream().map(OrderDetailItem::getId).collect(Collectors.toList()));
            String s = d.getPaymentStatus() == null ? "UNPAID" : d.getPaymentStatus().name();
            if (items.stream().noneMatch(i -> active(i.getStatus()))) continue;
            if (d.getOrderType() == OrderType.TAKEAWAY && paid(d.getPaymentStatus()) && items.stream()
                    .noneMatch(i -> active(i.getStatus()) && i.getStatus() != OrderItemStatus.SERVED)) continue;
            var mapped = items.stream().filter(i -> i.getStatus() != OrderItemStatus.IN_CART).map(i -> support.mapDetailItemToResponse(i, d.getId(), s, tops)).collect(Collectors.toList());
            var row = takeawayRow(d.getId(), "ORDER_DETAIL", d.getOrderType(), d.getCustomer(), s,
                    d.getPaymentMethod() == null ? null : d.getPaymentMethod().name(), d.getFinalAmount(), d.getStartTime(), mapped);
            boolean paypalPending = d.getPaypalOrderId() != null && d.getPaymentStatus() == PaymentStatus.UNPAID;
            row.put("paypalPending", paypalPending);
            if (paypalPending) row.put("paypalOrderId", d.getPaypalOrderId());
            row.put("voucherCode", d.getVoucher() == null ? null : d.getVoucher().getCode());
            result.add(row);
        }
        for (OrderTable t : em.createQuery("SELECT o FROM OrderTable o WHERE o.table IS NULL AND o.orderType = :type ORDER BY o.startTime DESC", OrderTable.class).setParameter("type", OrderType.TAKEAWAY).getResultList()) {
            var items = tableItems.findByOrderTable_Id(t.getId()); var tops = support.fetchTableItemToppings(items.stream().map(OrderTableItem::getId).collect(Collectors.toList()));
            if (items.stream().noneMatch(i -> active(i.getStatus()))) continue;
            var mapped = items.stream().filter(i -> i.getStatus() != OrderItemStatus.IN_CART).map(i -> support.mapTableItemToResponse(i, t.getId(), tops)).collect(Collectors.toList());
            var row = takeawayRow(t.getId(), "ORDER_TABLE", t.getOrderType(), t.getCustomer(), "UNPAID", null,
                    support.calculateTableFinalAmount(t, items), t.getStartTime(), mapped);
            row.put("voucherCode", t.getVoucher() == null ? null : t.getVoucher().getCode());
            result.add(row);
        }
        return result;
    }
    private Map<String,Object> takeawayRow(Integer id, String source, OrderType orderType, User u, String paidStatus, String method, BigDecimal total, LocalDateTime start, List<TableMapResponse.OrderItemResponse> items) {
        Map<String,Object> m = new HashMap<>(); m.put("orderId", id); m.put("source", source); m.put("orderType", orderType.name()); m.put("paymentStatus", paidStatus); m.put("paymentMethod", method); m.put("totalAmount", total); m.put("startTime", start); m.put("createdAt", start); m.put("items", items);
        m.put("status", "PAID".equals(paidStatus) && !items.isEmpty() && items.stream().allMatch(i -> "SERVED".equals(i.getStatus()) || "CANCELLED".equals(i.getStatus())) ? "COMPLETED" : "ACTIVE");
        if (u != null) { m.put("customerId", u.getId()); m.put("customerName", u.getFullName()); m.put("customerPhone", u.getPhone()); m.put("customerEmail", u.getEmail()); }
        return m;
    }
    @Transactional
    public void confirmTakeaway(Integer id, String source) {
        actor();
        require("ORDER_DETAIL".equals(source), "Đơn này đã được nhân viên tiếp nhận tại quầy.");
        OrderDetail order = bill(id);
        require(order.getOrderType() == OrderType.TAKEAWAY && order.getTakeawayAccessHash() != null,
                "Đây không phải đơn mang về do khách gửi.");
        if (order.getTakeawayConfirmedAt() != null) return;
        require(order.getPaymentStatus() == PaymentStatus.UNPAID && detailItems.findByOrderDetail_Id(id).stream()
                .anyMatch(item -> item.getStatus() == OrderItemStatus.PENDING), "Đơn không còn chờ xác nhận.");
        order.setTakeawayConfirmedAt(LocalDateTime.now());
        payment.publishTakeawayEvent(order, "TAKEAWAY_CONFIRMED", "Đơn mang về #" + id + " đã được nhân viên xác nhận.", "");
    }

    @Transactional
    public void completeTakeaway(Integer id, String source) {
        User staff = actor(); require("ORDER_DETAIL".equals(source), "Đơn mang về chưa thanh toán!"); OrderDetail d = bill(id);
        require(d.getTable() == null && d.getOrderType() == OrderType.TAKEAWAY && d.getPaymentStatus() == PaymentStatus.PAID, "Chỉ giao đơn mang về đã thanh toán!");
        var items = detailItems.findByOrderDetail_Id(id); require(!items.isEmpty() && items.stream().allMatch(i -> i.getStatus() == OrderItemStatus.COMPLETED || i.getStatus() == OrderItemStatus.SERVED || i.getStatus() == OrderItemStatus.CANCELLED), "Còn món chưa pha xong!");
        if (items.stream().noneMatch(item -> item.getStatus() == OrderItemStatus.COMPLETED)) return;
        for (OrderDetailItem i : items) if (i.getStatus() == OrderItemStatus.COMPLETED) serving.confirmItemServed(i.getId(), "ORDER_DETAIL", staff.getId());
        event("TAKEAWAY_COMPLETED", null, id);
    }
    @Transactional
    public void assignCustomer(Integer tableId, Long id, String email, String phone) {
        actor(); User u = customer(id, email, phone); require(u != null, "Thiếu khách hàng!"); CoffeeTable t = lockTable(tableId); activeTable(t); boolean changed = false;
        if (t.getStatus() == TableStatus.PAYMENT_REQUESTED) throw new IllegalStateException("Bàn đang chờ thanh toán!");
        OrderTable ot = tableOrders.findFirstByTableIdOrderByIdDesc(tableId).orElse(null);
        if (ot != null) { em.refresh(ot, LockModeType.PESSIMISTIC_WRITE); validateVoucher(ot.getVoucher(), u); ot.setCustomer(u); changed = true; }
        for (OrderDetail d : support.fetchSessionOrderDetails(t)) if (!paid(d.getPaymentStatus())) { em.refresh(d, LockModeType.PESSIMISTIC_WRITE); editable(d); Booking b = bookings.findByOrderDetailId(d.getId()).orElse(null); require(b == null || b.getCustomer() == null || Objects.equals(b.getCustomer().getId(), u.getId()), "Không đổi khách của booking!"); validateVoucher(d.getVoucher(), u); d.setCustomer(u); changed = true; }
        require(changed, "Bàn chưa có bill chưa thanh toán!"); event("TABLE_UPDATED", tableId, null);
    }
    @Transactional(readOnly = true)
    public List<AvailableVoucherResponse> voucherOptionsForCustomer(Long customerId) {
        actor();
        return publicSupport.getEligibleVouchers(customer(customerId, null, null), null);
    }

    @Transactional(readOnly = true)
    public List<AvailableVoucherResponse> voucherOptionsForOrder(Integer id, String source) {
        actor();
        if ("ORDER_TABLE".equals(source)) {
            OrderTable order = em.find(OrderTable.class, id);
            require(order != null, "Đơn tạm không còn tồn tại, hãy tải lại!");
            activeTable(order.getTable());
            requireTableAcceptsVoucher(order.getTable());
            var totals = support.tableVoucherTotals(tableItems.findByOrderTable_Id(id));
            return publicSupport.getEligibleVouchersForOrder(order.getCustomer(), totals::eligible);
        }
        if ("ORDER_DETAIL".equals(source)) {
            OrderDetail order = em.find(OrderDetail.class, id);
            require(order != null, "Không tìm thấy hóa đơn!");
            editable(order);
            var totals = support.detailVoucherTotals(detailItems.findByOrderDetail_Id(id));
            return publicSupport.getEligibleVouchersForOrder(order.getCustomer(), totals::eligible);
        }
        throw new IllegalArgumentException("Thiếu nguồn hóa đơn hợp lệ.");
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void applyVoucher(Integer id, String source, String code) {
        actor();
        Voucher voucher = vouchers.findByCodeIgnoreCase(code.trim())
                .orElseThrow(() -> new IllegalArgumentException("Voucher không tồn tại!"));
        CoffeeTable table;
        if ("ORDER_TABLE".equals(source)) {
            OrderTable order = temp(id);
            table = order.getTable();
            requireTableAcceptsVoucher(table);
            publicSupport.requireVoucherSlot(voucher, order.getVoucher());
            validateVoucher(voucher, order.getCustomer());
            requireVoucherAmount(voucher, support.tableVoucherTotals(tableItems.findByOrderTable_Id(id)).eligible(voucher));
            order.setVoucher(voucher);
        } else if ("ORDER_DETAIL".equals(source)) {
            OrderDetail order = bill(id);
            editable(order);
            publicSupport.requireVoucherSlot(voucher, order.getVoucher());
            validateVoucher(voucher, order.getCustomer());
            requireVoucherAmount(voucher, support.detailVoucherTotals(detailItems.findByOrderDetail_Id(id)).eligible(voucher));
            order.setVoucher(voucher);
            cashierPayment.recalculateOrderDetailTotals(order);
            table = order.getTable();
        } else {
            throw new IllegalArgumentException("Thiếu nguồn hóa đơn hợp lệ.");
        }
        event("TABLE_UPDATED", table == null ? null : table.getId(), id);
    }

    private void requireTableAcceptsVoucher(CoffeeTable table) {
        require(table == null || table.getStatus() != TableStatus.PAYMENT_REQUESTED, "Bàn đang chờ thanh toán!");
    }

    private void requireVoucherAmount(Voucher voucher, BigDecimal eligible) {
        require(eligible.signum() > 0, "Hóa đơn chưa có món thuộc phạm vi voucher.");
        require(voucher.getMinOrderAmount() == null || eligible.compareTo(voucher.getMinOrderAmount()) >= 0,
                "Tổng tiền món đủ điều kiện chưa đạt mức tối thiểu để áp voucher.");
    }

    @Transactional
    public void cancelItem(Integer id, String source, String reason) {
        mutatePendingItem(id, source, null, OrderCancellationNote.requireReason(reason));
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void updateItem(Integer id, String source, Integer quantity, String note) {
        if (quantity == null || quantity < 1 || quantity > 99) throw new IllegalArgumentException("Số lượng món phải từ 1 đến 99.");
        if (note != null && note.length() > 255) throw new IllegalArgumentException("Ghi chú tối đa 255 ký tự.");
        mutatePendingItem(id, source, quantity, note == null || note.isBlank() ? null : note.trim());
    }

    private void mutatePendingItem(Integer id, String source, Integer quantity, String note) {
        actor();
        CoffeeTable table;
        Integer orderId;
        if ("ORDER_TABLE".equals(source)) {
            OrderTableItem item = em.find(OrderTableItem.class, id);
            require(item != null, "Không tìm thấy món trong đơn. Hãy tải lại dữ liệu.");
            OrderTable order = temp(item.getOrderTable().getId());
            em.refresh(item, LockModeType.PESSIMISTIC_WRITE);
            table = order.getTable();
            requirePendingItem(item.getStatus(), table);
            if (quantity == null) {
                item.setStatus(OrderItemStatus.CANCELLED);
                item.setNote(OrderCancellationNote.withReason(item.getNote(), note));
            }
            else {
                stock.requireIncrease(item.getProduct(), item.getCombo(), item.getQuantity(), quantity);
                item.setQuantity(quantity);
                item.setNote(note);
            }
            orderId = order.getId();
            if (order.getOrderType() == OrderType.TAKEAWAY) {
                em.flush();
                Voucher voucher = order.getVoucher();
                if (voucher != null) {
                    var eligible = support.tableVoucherTotals(tableItems.findByOrderTable_Id(orderId)).eligible(voucher);
                    if (eligible.signum() <= 0 || (voucher.getMinOrderAmount() != null
                            && eligible.compareTo(voucher.getMinOrderAmount()) < 0)) order.setVoucher(null);
                }
                event(quantity == null ? "ITEM_CANCELLED" : "TAKEAWAY_UPDATED", null, orderId);
                return;
            }
        } else if ("ORDER_DETAIL".equals(source)) {
            OrderDetailItem item = em.find(OrderDetailItem.class, id);
            require(item != null, "Không tìm thấy món trong đơn. Hãy tải lại dữ liệu.");
            OrderDetail order = bill(item.getOrderDetail().getId());
            if (order.getOrderType() == OrderType.TAKEAWAY) {
                em.refresh(item, LockModeType.PESSIMISTIC_WRITE);
                takeaway.editPendingItem(order, item, quantity, note);
                return;
            }
            editable(order);
            em.refresh(item, LockModeType.PESSIMISTIC_WRITE);
            table = order.getTable();
            requirePendingItem(item.getStatus(), table);
            if (quantity == null) {
                item.setStatus(OrderItemStatus.CANCELLED);
                item.setNote(OrderCancellationNote.withReason(item.getNote(), note));
            }
            else {
                stock.requireIncrease(item.getProduct(), item.getCombo(), item.getQuantity(), quantity);
                item.setQuantity(quantity);
                item.setNote(note);
            }
            em.flush();
            cashierPayment.recalculateOrderDetailTotals(order);
            orderId = order.getId();
        } else throw new IllegalArgumentException("Thiếu nguồn đơn hàng hợp lệ.");
        event(quantity == null ? "ITEM_CANCELLED" : "ITEM_EDITED", table == null ? null : table.getId(), orderId);
    }

    private void requirePendingItem(OrderItemStatus status, CoffeeTable table) {
        require(table == null || table.getStatus() != TableStatus.PAYMENT_REQUESTED, "Bàn đang chờ thanh toán.");
        require(OrderItemStatus.isWaitingToPrepare(status), "Món đã được xác nhận pha chế. Chỉ có thể sửa hoặc xóa món đang chờ pha.");
    }

    public void acknowledgeCall(Integer tableId) {
        actor();
        tableCalls.acknowledge(tableId);
    }
}
