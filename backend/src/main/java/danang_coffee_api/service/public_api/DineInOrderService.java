package danang_coffee_api.service.public_api;

import danang_coffee_api.exception.TableAlreadyBookedException;

import danang_coffee_api.dto.request.customer.CartItemRequest;
import danang_coffee_api.dto.request.customer.PlaceOrderRequest;
import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.dto.response.customer.TableVoucherOptionsResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.OrderTableItemTopping;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.service.customer.BookingSupport;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.ComboRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.ToppingRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.StoreNetworkService;
import danang_coffee_api.service.ProductStockService;
import org.springframework.transaction.annotation.Isolation;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.Duration;
import danang_coffee_api.service.TableCallService;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import danang_coffee_api.service.OrderSocketNotifications;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class DineInOrderService {
    @PersistenceContext
    private EntityManager entityManager;

    private final BookingSupport bookingSupport;
    private final CoffeeTableRepository coffeeTableRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final ToppingRepository toppingRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final VoucherRepository voucherRepository;
    private final OrderSocketNotifications orderSocket;
    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    private final ComboRepository comboRepository;
    private final TableCallService tableCalls;
    private final Map<Integer, LocalDateTime> lastPrintReceiptTimeMap = new ConcurrentHashMap<>();
    private final StoreNetworkService storeNetworkService;
    private final PublicOrderSupport orderSupport;
    private final ProductStockService stock;

    @Transactional(readOnly = true)
    public Map<String, Object> getTableInfo(Integer tableId) {
        CoffeeTable table = coffeeTableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + tableId));

        String areaName = (table.getArea() != null && table.getArea().getAreaName() != null)
                ? table.getArea().getAreaName()
                : "Khu vực chung";

        var availability = bookingSupport.getTableOrderAvailability(tableId, LocalDateTime.now());
        return Map.of(
                "tableId", table.getId(),
                "tableName", table.getTableName(),
                "areaName", areaName,
                "fullTableName", orderSupport.getFullTableName(table),
                "status", table.getStatus() != null ? table.getStatus().name() : "EMPTY",
                "reservation", availability
        );
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CustomerOrderResponse placeOrderAtTable(String email, PlaceOrderRequest request, HttpServletRequest servletRequest) {
        if (servletRequest != null) {
            requireStoreNetwork(servletRequest);
        }

        if (request == null || request.getTableId() == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn bàn và ít nhất một món để gửi đơn.");
        }

        User loggedInUser = null;
        if (email != null && !email.trim().isEmpty()) {
            loggedInUser = userRepository.findByEmail(email.trim()).orElse(null);
        }

        User customer = orderSupport.resolveCustomer(loggedInUser, request);
        User server = orderSupport.resolveStaffServer(loggedInUser);

        CoffeeTable table = coffeeTableRepository.findById(request.getTableId()).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn có ID: " + request.getTableId()));

        entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        if (!table.isActive()) throw new IllegalArgumentException("Bàn này không còn phục vụ.");
        if (table.getStatus() == TableStatus.OUT_OF_SERVICE) {
            throw new IllegalStateException("Bàn " + table.getTableName() + " hiện đang ngưng phục vụ!");
        }
        LocalDateTime now = LocalDateTime.now();
        var availability = bookingSupport.getTableOrderAvailability(table.getId(), now);
        if (!Boolean.TRUE.equals(availability.getIsAvailable())) {
            throw TableAlreadyBookedException.forOrder();
        }
        if (table.getStatus() == TableStatus.RESERVED) {
            table.setStatus(TableStatus.EMPTY);
            table.setSessionStartTime(null);
        }
        if (table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
            boolean hasUnpaidOrder = !orderSupport.findCurrentUnpaidBills(table).isEmpty();
            if (hasUnpaidOrder) {
                throw new IllegalStateException("Bàn đang yêu cầu thanh toán, vui lòng hủy yêu cầu thanh toán nếu muốn gọi thêm món!");
            }
        }

        boolean isOpeningNewSession = (table.getStatus() == TableStatus.EMPTY || table.getSessionStartTime() == null);

        OrderTable order = orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId()).orElse(null);
        boolean isNewOrder = false;

        if (order == null) {
            isNewOrder = true;
            order = new OrderTable();
            order.setTable(table);
            order.setCustomer(customer);
            order.setServer(server);
            order.setOrderType(OrderType.DINE_IN);
            order.setStartTime(now);

            order = orderTableRepository.save(order);

            if (isOpeningNewSession) {
                table.setSessionStartTime(now);
            }
            table.setStatus(TableStatus.OCCUPIED);
            coffeeTableRepository.save(table);
        } else {
            boolean updated = false;
            if (customer != null) {
                order.setCustomer(customer);
                updated = true;
            }
            if (server != null && order.getServer() == null) {
                order.setServer(server);
                updated = true;
            }
            if (updated) {
                orderTableRepository.save(order);
            }

            if (isOpeningNewSession) {
                table.setSessionStartTime(order.getStartTime() != null ? order.getStartTime() : now);
                table.setStatus(TableStatus.OCCUPIED);
                coffeeTableRepository.save(table);
            }
        }

        String itemsSummary = saveTableItems(order, request.getItems());
        String fullTableName = orderSupport.getFullTableName(table);
        String customerDisplayName = orderSupport.getCustomerDisplayName(order.getCustomer(), order.getId());
        orderSocket.publishTableActivity("DINE_IN_ORDER", order.getId(), table.getId(), fullTableName + " vừa gọi món.");
        orderSocket.convertAndSend("/topic/waiters", Map.of(
                "type", "TABLE_UPDATED", "tableId", table.getId(), "orderId", order.getId(),
                "message", fullTableName + " chờ xác nhận món: " + itemsSummary));

        try {
            orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of("type", "TABLE_UPDATED"));
            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", isNewOrder ? "TABLE_OCCUPIED" : "ORDER_UPDATED",
                    "tableId", table.getId(),
                    "orderId", order.getId(),
                    "tableName", fullTableName,
                    "message", "🔄 " + fullTableName + " (" + customerDisplayName + ") vừa đặt món."
            ));
        } catch (Exception e) {
            System.err.println("Lỗi gửi WS Order: " + e.getMessage());
        }

        return orderSupport.mapTableToResponse(order);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CustomerOrderResponse placeOrderAtTable(String email, PlaceOrderRequest request) {
        return placeOrderAtTable(email, request, null);
    }

    @Transactional
    public CustomerOrderResponse addToppingsToOrderItem(
            Integer orderItemId,
            List<CartItemRequest.CartItemToppingRequest> toppingRequests) {

        if (toppingRequests == null || toppingRequests.isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn ít nhất 1 topping để thêm!");
        }

        OrderTableItem item = orderTableItemRepository.findById(orderItemId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy món đã đặt ID: " + orderItemId));

        OrderTable order = item.getOrderTable();
        if (order != null && order.getTable() != null) {
            entityManager.refresh(order.getTable(), LockModeType.PESSIMISTIC_WRITE);
            entityManager.refresh(item);
        }
        if (order == null) {
            throw new RuntimeException("Dữ liệu đơn hàng của món không hợp lệ!");
        }

        if (order.getTable() != null && order.getTable().getStatus() == TableStatus.PAYMENT_REQUESTED) {
            boolean hasUnpaidOrder = orderDetailRepository
                    .findFirstByTableIdAndPaymentStatusOrderByIdDesc(order.getTable().getId(), PaymentStatus.UNPAID)
                    .isPresent();
            if (hasUnpaidOrder) {
                throw new IllegalStateException("Bàn đang yêu cầu thanh toán, vui lòng hủy yêu cầu thanh toán trước khi thêm topping!");
            }
        }

        if (!OrderItemStatus.isWaitingToPrepare(item.getStatus())) {
            throw new IllegalStateException("Món đã được pha chế hoặc hoàn tất, không thể thêm topping!");
        }

        if (item.getCombo() != null) {
            throw new IllegalArgumentException("Không thể thêm topping trực tiếp vào gói Combo ưu đãi!");
        }

        Product product = item.getProduct();
        if (product == null) {
            throw new RuntimeException("Không xác định được sản phẩm của món này!");
        }

        Map<Integer, Integer> mergedQuantities = new LinkedHashMap<>();
        for (CartItemRequest.CartItemToppingRequest req : toppingRequests) {
            if (req == null || req.getToppingId() == null) continue;
            int qtyToAdd = (req.getQuantity() != null && req.getQuantity() > 0) ? req.getQuantity() : 1;
            mergedQuantities.merge(req.getToppingId(), qtyToAdd, Integer::sum);
        }

        if (mergedQuantities.isEmpty()) {
            throw new IllegalArgumentException("Danh sách topping cần thêm không hợp lệ!");
        }

        if (item.getToppings() == null) {
            item.setToppings(new ArrayList<>());
        }

        List<String> addedNames = new ArrayList<>();
        for (Map.Entry<Integer, Integer> entry : mergedQuantities.entrySet()) {
            Integer toppingId = entry.getKey();
            Integer addQty = entry.getValue();

            Topping topping = toppingRepository.findById(toppingId)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy topping ID: " + toppingId));

            PublicOrderSupport.requireAvailableTopping(product, topping);

            OrderTableItemTopping existing = item.getToppings().stream()
                    .filter(t -> t.getTopping() != null && Objects.equals(t.getTopping().getId(), toppingId))
                    .findFirst()
                    .orElse(null);

            if (existing != null) {
                int currentQty = existing.getQuantity() != null ? existing.getQuantity() : 1;
                existing.setQuantity(currentQty + addQty);
            } else {
                OrderTableItemTopping newTopping = new OrderTableItemTopping();
                newTopping.setOrderTableItem(item);
                newTopping.setTopping(topping);
                newTopping.setToppingName(topping.getName());
                newTopping.setPrice(topping.getPrice() != null ? topping.getPrice() : BigDecimal.ZERO);
                newTopping.setQuantity(addQty);
                item.getToppings().add(newTopping);
            }

            addedNames.add(topping.getName() + " x" + addQty);
        }

        orderTableItemRepository.save(item);

        String fullTableName = orderSupport.getFullTableName(order.getTable());
        notifyTableItemsChanged(order);
        try {
            if (item.getStatus() == OrderItemStatus.PENDING) {
                orderSocket.convertAndSend("/topic/bartender", Map.of(
                        "type", "ITEM_TOPPING_UPDATED",
                        "orderItemId", item.getId(),
                        "orderId", order.getId(),
                        "tableName", fullTableName,
                        "message", "🧋 " + fullTableName + " thêm topping (" + String.join(", ", addedNames) + ") cho món " + product.getName()
                ));
            }
            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "ORDER_UPDATED",
                    "orderId", order.getId(),
                    "tableName", fullTableName,
                    "message", "🔄 " + fullTableName + " vừa thêm topping vào món " + product.getName()
            ));
        } catch (Exception ignored) {
        }

        return orderSupport.mapTableToResponse(order);
    }

    @Transactional
    public void cancelItemByCustomer(Integer orderItemId) {
        OrderTableItem item = orderTableItemRepository.findById(orderItemId)
                .orElseThrow(() -> new RuntimeException("Đơn hàng đang khóa thanh toán hoặc không tìm thấy món!"));

        if (item.getOrderTable() != null && item.getOrderTable().getTable() != null) {
            entityManager.refresh(item.getOrderTable().getTable(), LockModeType.PESSIMISTIC_WRITE);
            entityManager.refresh(item);
        }
        if (item.getOrderTable() != null && item.getOrderTable().getTable() != null
                && item.getOrderTable().getTable().getStatus() == TableStatus.PAYMENT_REQUESTED) {
            throw new IllegalStateException("Bàn đang yêu cầu thanh toán, vui lòng hủy yêu cầu thanh toán trước khi sửa món!");
        }

        if (!OrderItemStatus.isWaitingToPrepare(item.getStatus())) {
            throw new IllegalStateException("Món đã được pha chế hoặc đang làm, không thể hủy!");
        }

        boolean alreadyConfirmed = item.getStatus() == OrderItemStatus.PENDING;
        item.setNote(danang_coffee_api.service.OrderCancellationNote.withoutReason(item.getNote()));
        item.setStatus(OrderItemStatus.CANCELLED);
        orderTableItemRepository.save(item);
        notifyTableItemsChanged(item.getOrderTable());

        try {
            if (alreadyConfirmed) {
                orderSocket.convertAndSend("/topic/bartender", Map.of(
                        "type", "ITEM_CANCELLED",
                        "orderItemId", orderItemId,
                        "orderId", item.getOrderTable().getId(),
                        "message", "❌ Khách đã hủy món #" + orderItemId
                ));
            }
        } catch (Exception ignored) {
        }
    }

    private void notifyTableItemsChanged(OrderTable order) {
        if (order.getTable() == null) return;
        Integer tableId = order.getTable().getId();
        Map<String, Object> event = Map.of("type", "TABLE_UPDATED", "tableId", tableId, "orderId", order.getId());
        orderSocket.convertAndSend("/topic/waiters", event);
        orderSocket.convertAndSend("/topic/table/" + tableId, event);
        orderSocket.publishTableActivity("DINE_IN_ORDER_UPDATED", order.getId(), tableId,
                orderSupport.getFullTableName(order.getTable()) + " vừa cập nhật món.");
    }

    @Transactional(readOnly = true)
    public void requestPrintReceipt(Integer tableId, Integer orderId, Boolean printAll) {
        CoffeeTable table = coffeeTableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + tableId));

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime lastPrint = lastPrintReceiptTimeMap.get(tableId);
        if (lastPrint != null) {
            long elapsed = Duration.between(lastPrint, now).getSeconds();
            if (elapsed < 15) {
                throw new IllegalStateException("Bạn vừa gửi yêu cầu in hóa đơn! Vui lòng đợi " + (15 - elapsed) + " giây nữa.");
            }
        }
        String areaName = (table.getArea() != null && table.getArea().getAreaName() != null)
                ? table.getArea().getAreaName()
                : "Khu vực chung";
        String fullTableName = orderSupport.getFullTableName(table);

        List<OrderDetail> sessionBills = getCurrentSessionPaidEntities(table);
        if (sessionBills.isEmpty()) {
            throw new IllegalArgumentException("Phiên bàn này chưa có hóa đơn đã thanh toán.");
        }

        if (Boolean.TRUE.equals(printAll)) {

            List<Integer> billIds = sessionBills.stream().map(OrderDetail::getId).collect(Collectors.toList());
            BigDecimal totalSessionAmount = sessionBills.stream()
                    .map(o -> o.getFinalAmount() != null ? o.getFinalAmount() : BigDecimal.ZERO)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);

            String billListStr = billIds.isEmpty()
                    ? ""
                    : billIds.stream().map(id -> "#" + id).collect(Collectors.joining(", "));

            String msg = "🖨️ [" + areaName + " - " + table.getTableName() + "] yêu cầu in GỘP "
                    + billIds.size() + " hóa đơn (" + billListStr + ") • Tổng: "
                    + totalSessionAmount.longValue() + "đ";

            Map<String, Object> payload = Map.of(
                    "type", "PRINT_RECEIPT_REQUESTED",
                    "printMode", "ALL_SESSION_BILLS",
                    "tableId", table.getId(),
                    "tableName", fullTableName,
                    "areaName", areaName,
                    "orderIds", billIds,
                    "amount", totalSessionAmount,
                    "message", msg
            );
            lastPrintReceiptTimeMap.put(tableId, now);
            orderSocket.convertAndSend("/topic/cashiers", payload);
            orderSocket.convertAndSend("/topic/waiters", payload);
            return;
        }

        OrderDetail targetOrder = orderId == null ? sessionBills.getFirst() : sessionBills.stream()
                .filter(order -> orderId.equals(order.getId()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy hóa đơn đã thanh toán trong phiên bàn này."));

        Integer resolvedOrderId = targetOrder.getId();
        String methodLabel = targetOrder.getPaymentMethod() != null
                ? targetOrder.getPaymentMethod().name()
                : "PAID";
        BigDecimal amount = targetOrder.getFinalAmount() != null
                ? targetOrder.getFinalAmount()
                : BigDecimal.ZERO;

        String msg = "🖨️ [" + areaName + " - " + table.getTableName() + "] yêu cầu in Bill #"
                + resolvedOrderId + " (" + methodLabel + " - " + amount.longValue() + "đ)";

        Map<String, Object> payload = Map.of(
                "type", "PRINT_RECEIPT_REQUESTED",
                "printMode", "SINGLE_BILL",
                "tableId", table.getId(),
                "tableName", fullTableName,
                "areaName", areaName,
                "orderId", resolvedOrderId,
                "paymentMethod", methodLabel,
                "amount", amount,
                "message", msg
        );
        lastPrintReceiptTimeMap.put(tableId, now);
        orderSocket.convertAndSend("/topic/cashiers", payload);
        orderSocket.convertAndSend("/topic/waiters", payload);
    }

    @Transactional(readOnly = true)
    public void requestPrintReceipt(Integer tableId, Integer orderId) {
        requestPrintReceipt(tableId, orderId, false);
    }

    @Transactional(readOnly = true)
    public List<CustomerOrderResponse> getSessionBillsOfTable(Integer tableId) {
        CoffeeTable table = coffeeTableRepository.findById(tableId).filter(CoffeeTable::isActive).orElse(null);
        if (table == null || table.getSessionStartTime() == null
                || (table.getStatus() != TableStatus.OCCUPIED && table.getStatus() != TableStatus.PAYMENT_REQUESTED)) {
            return List.of();
        }

        OrderTable activeTableOrder = orderTableRepository.findFirstByTableIdOrderByIdDesc(tableId).orElse(null);
        List<OrderDetail> unpaidDetails = orderSupport.findCurrentUnpaidBills(table);

        List<OrderDetail> sessionPaidOrders = getCurrentSessionPaidEntities(table);
        List<CustomerOrderResponse> sessionBills = new ArrayList<>();

        if (activeTableOrder != null && activeTableOrder.getStartTime() != null
                && !activeTableOrder.getStartTime().isBefore(table.getSessionStartTime().minusSeconds(5))) {
            sessionBills.add(orderSupport.mapTableToResponse(activeTableOrder));
        }
        for (OrderDetail unpaidDetail : unpaidDetails) {
            sessionBills.add(orderSupport.mapDetailToResponse(unpaidDetail));
        }

        for (OrderDetail paid : sessionPaidOrders) {
            sessionBills.add(orderSupport.mapDetailToResponse(paid));
        }

        return sessionBills;
    }

    private List<OrderDetail> getCurrentSessionPaidEntities(CoffeeTable table) {
        if (table == null || table.getStatus() == null || table.getStatus() == TableStatus.EMPTY) {
            return List.of();
        }

        LocalDateTime sessionStart = table.getSessionStartTime();

        if (sessionStart == null) {
            OrderTable activeTableOrder = orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId()).orElse(null);
            if (activeTableOrder != null && activeTableOrder.getStartTime() != null) {
                sessionStart = activeTableOrder.getStartTime();
            } else {
                OrderDetail unpaidDetail = orderSupport.findCurrentUnpaidBills(table).stream().findFirst().orElse(null);
                if (unpaidDetail != null && unpaidDetail.getStartTime() != null) {
                    sessionStart = unpaidDetail.getStartTime();
                } else {
                    return List.of();
                }
            }
        }

        return orderDetailRepository.findByTableIdAndPaymentStatusInAndStartTimeGreaterThanEqualOrderByIdDesc(
                table.getId(),
                PaymentStatus.FULLY_PAID,
                sessionStart
        ).stream().filter(order -> order.getOrderType() != OrderType.BOOKING).toList();
    }

    @Transactional(readOnly = true)
    public CustomerOrderResponse getCurrentTableOrder(Integer tableId) {
        CoffeeTable table = coffeeTableRepository.findById(tableId).filter(CoffeeTable::isActive).orElse(null);
        if (table == null || table.getSessionStartTime() == null
                || (table.getStatus() != TableStatus.OCCUPIED && table.getStatus() != TableStatus.PAYMENT_REQUESTED)) {
            return null;
        }

        OrderTable activeTableOrder = orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId()).orElse(null);

        // GET chỉ đọc, không xóa bill/giỏ hàng đang chờ PayPal.
        List<OrderDetail> unpaidBills = orderSupport.findCurrentUnpaidBills(table);
        OrderDetail unpaidDraftOrder = unpaidBills.stream().findFirst().orElse(null);

        if (table.getStatus() == TableStatus.PAYMENT_REQUESTED && unpaidDraftOrder != null) {
            OrderDetail requested = unpaidBills.stream()
                    .filter(order -> order.hasCashPaymentRequest() || order.getPaypalOrderId() != null)
                    .findFirst().orElse(unpaidDraftOrder);
            return orderSupport.mapDetailToResponse(requested);
        }
        if (activeTableOrder != null && activeTableOrder.getStartTime() != null
                && !activeTableOrder.getStartTime().isBefore(table.getSessionStartTime().minusSeconds(5))) {
            return orderSupport.mapTableToResponse(activeTableOrder);
        }

        if (unpaidDraftOrder != null) {
            return orderSupport.mapDetailToResponse(unpaidDraftOrder);
        }

        if (table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
            return getCurrentSessionPaidEntities(table).stream().findFirst().map(orderSupport::mapDetailToResponse).orElse(null);
        }

        return null;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CustomerOrderResponse applyVoucherToTableOrder(Integer tableId, String voucherCode, String email) {
        if (voucherCode == null || voucherCode.trim().isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn mã ưu đãi.");
        }

        OrderTable order = requireTableOrderForVoucher(tableId, true);

        Voucher voucher = voucherRepository.findByCodeIgnoreCase(voucherCode.trim())
                .orElseThrow(() -> new IllegalArgumentException("Mã ưu đãi này không còn tồn tại."));

        orderSupport.requireVoucherSlot(voucher, order.getVoucher());

        if (order.getCustomer() == null) {
            order.setCustomer(resolveVoucherCustomer(email));
        }

        User customer = order.getCustomer();
        orderSupport.validateVoucherEligibilityForCustomer(voucher, customer);

        var totals = orderSupport.calculateTotalsWithoutVoucher(order);
        BigDecimal total = totals.total();
        BigDecimal eligibleForVoucher = totals.eligible(voucher);

        if (total.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalStateException("Bạn cần gọi món trước khi áp dụng mã ưu đãi.");
        }
        if (eligibleForVoucher.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Các món trong đơn hiện không áp dụng thêm mã ưu đãi.");
        }
        if (voucher.getMinOrderAmount() != null && eligibleForVoucher.compareTo(voucher.getMinOrderAmount()) < 0) {
            throw new IllegalArgumentException("Tổng tiền các món đủ điều kiện cần đạt ít nhất "
                    + formatVoucherMinimum(voucher.getMinOrderAmount()) + " để áp mã này.");
        }

        order.setVoucher(voucher);
        orderTableRepository.save(order);

        return orderSupport.mapTableToResponse(order);
    }

    @Transactional(readOnly = true)
    public TableVoucherOptionsResponse getValidVouchersForOrder(Integer tableId, String actorEmail) {
        OrderTable order = requireTableOrderForVoucher(tableId, false);
        var totals = orderSupport.calculateTotalsWithoutVoucher(order);
        if (totals.total().signum() <= 0) {
            return new TableVoucherOptionsResponse(List.of(), "Bạn cần gọi món trước khi chọn mã ưu đãi.");
        }
        BigDecimal eligibleTotal = totals.eligible(null);
        if (eligibleTotal.signum() <= 0) {
            return new TableVoucherOptionsResponse(List.of(), "Combo trong đơn này đã có giá ưu đãi riêng và không áp dụng thêm mã giảm giá.");
        }
        User customer = order.getCustomer() != null ? order.getCustomer() : resolveVoucherCustomer(actorEmail);
        var customerVouchers = orderSupport.getEligibleVouchers(customer, null);
        if (customerVouchers.isEmpty()) {
            return new TableVoucherOptionsResponse(List.of(), "Hiện chưa có mã ưu đãi còn hiệu lực dành cho bạn.");
        }
        var matchingProducts = customerVouchers.stream()
                .filter(voucher -> !"SPECIFIC_PRODUCT".equals(voucher.getVoucherScope())
                        || totals.eligibleProducts(voucher.getProductIds()).signum() > 0)
                .toList();
        var vouchers = matchingProducts.stream()
                .filter(voucher -> voucher.isExpired() || voucher.getMinOrderAmount() == null
                        || ("SPECIFIC_PRODUCT".equals(voucher.getVoucherScope())
                            ? totals.eligibleProducts(voucher.getProductIds()) : eligibleTotal)
                                .compareTo(voucher.getMinOrderAmount()) >= 0)
                .toList();
        if (!vouchers.isEmpty()) {
            return new TableVoucherOptionsResponse(vouchers, "");
        }
        if (matchingProducts.isEmpty()) {
            return new TableVoucherOptionsResponse(List.of(), "Đơn chưa có sản phẩm thuộc phạm vi voucher.");
        }
        BigDecimal minimum = matchingProducts.stream().map(AvailableVoucherResponse::getMinOrderAmount)
                .min(BigDecimal::compareTo).orElseThrow();
        return new TableVoucherOptionsResponse(List.of(), "Tổng tiền các món đủ điều kiện cần đạt ít nhất "
                + formatVoucherMinimum(minimum) + " để dùng mã ưu đãi.");
    }

    private String formatVoucherMinimum(BigDecimal minimum) {
        return NumberFormat.getCurrencyInstance(Locale.forLanguageTag("vi-VN")).format(minimum);
    }

    private OrderTable requireTableOrderForVoucher(Integer tableId, boolean lock) {
        CoffeeTable table = coffeeTableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy bàn. Vui lòng kiểm tra lại mã QR trên bàn."));
        if (lock) entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        if (table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
            throw new IllegalStateException("Bàn đang yêu cầu thanh toán. Hãy hủy yêu cầu thanh toán trước khi đổi mã ưu đãi.");
        }
        LocalDateTime sessionStart = table.getSessionStartTime();
        if (table.getStatus() != TableStatus.OCCUPIED || sessionStart == null) {
            throw new IllegalStateException("Bàn chưa có phiên gọi món đang mở để áp dụng mã ưu đãi.");
        }
        OrderTable order = orderTableRepository.findFirstByTableIdOrderByIdDesc(tableId)
                .filter(candidate -> candidate.getStartTime() != null && !candidate.getStartTime().isBefore(sessionStart.minusSeconds(5)))
                .orElseThrow(() -> new IllegalStateException("Hiện bàn chưa có đơn đang mở cho phép đổi mã ưu đãi."));
        if (lock) entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
        return order;
    }

    private User resolveVoucherCustomer(String actorEmail) {
        return actorEmail == null ? null : userRepository.findByEmail(actorEmail)
                .filter(orderSupport::isCustomerRole).orElse(null);
    }

    public void requireStoreNetwork(HttpServletRequest request) {
        storeNetworkService.requireStoreNetwork(request);
    }

    private String saveTableItems(OrderTable order, List<CartItemRequest> items) {
        List<String> summaries = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();

        if (items != null && !items.isEmpty()) {
            stock.requireAvailable(items.stream()
                    .map(item -> new ProductStockService.Line(item.getProductId(), item.getComboId(), item.getQuantity()))
                    .toList(), null);
            for (CartItemRequest itemReq : items) {
                int qty = (itemReq.getQuantity() != null && itemReq.getQuantity() > 0) ? itemReq.getQuantity() : 1;

                // TRƯỜNG HỢP 1: KHÁCH / NHÂN VIÊN ĐẶT COMBO SALE
                if (itemReq.getComboId() != null) {
                    Combo combo = comboRepository.findByIdActiveWithItems(itemReq.getComboId())
                            .orElseThrow(() -> new RuntimeException("Combo không tồn tại hoặc đã ngừng bán ID: " + itemReq.getComboId()));

                    if (!Boolean.TRUE.equals(combo.getIsAvailable())) {
                        throw new IllegalStateException("Combo '" + combo.getName() + "' hiện đang tạm ngưng bán!");
                    }
                    if (combo.getStartDate() != null && now.isBefore(combo.getStartDate())) {
                        throw new IllegalStateException("Combo '" + combo.getName() + "' chưa đến thời gian mở bán!");
                    }
                    if (combo.getEndDate() != null && now.isAfter(combo.getEndDate())) {
                        throw new IllegalStateException("Combo '" + combo.getName() + "' đã kết thúc khuyến mãi!");
                    }

                    OrderTableItem comboOrderItem = new OrderTableItem();
                    comboOrderItem.setOrderTable(order);
                    comboOrderItem.setProduct(null);
                    comboOrderItem.setCombo(combo);
                    comboOrderItem.setQuantity(qty);
                    comboOrderItem.setCurrentPrice(combo.getComboPrice());
                    comboOrderItem.setSizeName("Combo");
                    comboOrderItem.setNote(itemReq.getNote());
                    comboOrderItem.setStatus(OrderItemStatus.AWAITING_CONFIRMATION);

                    orderTableItemRepository.save(comboOrderItem);

                    String innerItems = combo.getItems().stream()
                            .map(ci -> (ci.getQuantity() * qty) + "x " + ci.getProduct().getName()
                                    + (ci.getSizeName() != null ? " (" + ci.getSizeName() + ")" : ""))
                            .collect(Collectors.joining(", "));
                    summaries.add(qty + "x [COMBO] " + combo.getName() + " {" + innerItems + "}");
                    continue;
                }

                // TRƯỜNG HỢP 2: ĐẶT SẢN PHẨM LẺ THÔNG THƯỜNG
                if (itemReq.getProductId() == null) {
                    throw new IllegalArgumentException("Mỗi dòng giỏ hàng phải có productId hoặc comboId!");
                }

                Product product = productRepository.findById(itemReq.getProductId())
                        .orElseThrow(() -> new RuntimeException("Sản phẩm không tồn tại ID: " + itemReq.getProductId()));

                String sizeName = itemReq.getSizeName() != null ? itemReq.getSizeName() : "Tiêu chuẩn";

                OrderTableItem orderItem = new OrderTableItem();
                orderItem.setOrderTable(order);
                orderItem.setProduct(product);
                orderItem.setCombo(null);
                orderItem.setQuantity(qty);

                BigDecimal itemPrice = orderSupport.resolveBaseItemPrice(product, itemReq);

                orderItem.setCurrentPrice(itemPrice);
                orderItem.setSizeName(sizeName);
                orderItem.setNote(itemReq.getNote());
                orderItem.setStatus(OrderItemStatus.AWAITING_CONFIRMATION);

                List<String> toppingSummaries = attachToppingsToNewOrderItem(orderItem, product, itemReq);

                orderTableItemRepository.save(orderItem);

                String lineSummary = qty + "x " + product.getName() + " (" + sizeName + ")";
                if (!toppingSummaries.isEmpty()) {
                    lineSummary += " [+" + String.join(", +", toppingSummaries) + "]";
                }
                summaries.add(lineSummary);
            }
        }
        return String.join(", ", summaries);
    }

    private List<String> attachToppingsToNewOrderItem(OrderTableItem orderItem, Product product, CartItemRequest itemReq) {
        Map<Integer, Integer> mergedToppings = new LinkedHashMap<>();

        if (itemReq.getToppings() != null) {
            for (CartItemRequest.CartItemToppingRequest tReq : itemReq.getToppings()) {
                if (tReq == null || tReq.getToppingId() == null) continue;
                int tQty = (tReq.getQuantity() != null && tReq.getQuantity() > 0) ? tReq.getQuantity() : 1;
                mergedToppings.merge(tReq.getToppingId(), tQty, Integer::sum);
            }
        }

        if (itemReq.getToppingIds() != null) {
            for (Integer tId : itemReq.getToppingIds()) {
                if (tId == null) continue;
                mergedToppings.merge(tId, 1, Integer::sum);
            }
        }

        if (mergedToppings.isEmpty()) {
            return Collections.emptyList();
        }

        if (orderItem.getToppings() == null) {
            orderItem.setToppings(new ArrayList<>());
        }

        List<String> toppingNames = new ArrayList<>();
        for (Map.Entry<Integer, Integer> entry : mergedToppings.entrySet()) {
            Integer toppingId = entry.getKey();
            Integer tQty = entry.getValue();

            Topping topping = toppingRepository.findById(toppingId)
                    .orElseThrow(() -> new RuntimeException("Topping không tồn tại ID: " + toppingId));

            PublicOrderSupport.requireAvailableTopping(product, topping);

            OrderTableItemTopping itemTopping = new OrderTableItemTopping();
            itemTopping.setOrderTableItem(orderItem);
            itemTopping.setTopping(topping);
            itemTopping.setToppingName(topping.getName());
            itemTopping.setPrice(topping.getPrice() != null ? topping.getPrice() : BigDecimal.ZERO);
            itemTopping.setQuantity(tQty);

            orderItem.getToppings().add(itemTopping);
            toppingNames.add(tQty > 1 ? topping.getName() + " x" + tQty : topping.getName());
        }

        return toppingNames;
    }

    public void callStaff(Integer tableId, String message) {
        tableCalls.request(tableId, message);
    }
}
