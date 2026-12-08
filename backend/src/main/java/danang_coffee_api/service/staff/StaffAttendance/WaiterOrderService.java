package danang_coffee_api.service.staff.StaffAttendance;

import danang_coffee_api.exception.TableAlreadyBookedException;

import danang_coffee_api.service.ManagementActivityNotifications;

import danang_coffee_api.dto.request.public_api.OrderRequest;
import danang_coffee_api.service.ProductStockService;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import org.springframework.transaction.annotation.Isolation;
import danang_coffee_api.entity.*;
import danang_coffee_api.enums.*;
import danang_coffee_api.repository.*;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import danang_coffee_api.service.OrderSocketNotifications;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Service
@RequiredArgsConstructor
public class WaiterOrderService {
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    private final CoffeeTableRepository tableRepository;
    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    private final OrderTableItemToppingRepository orderTableItemToppingRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final ToppingRepository toppingRepository;
    private final ProductSizeRepository productSizeRepository;
    private final VoucherRepository voucherRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final ComboRepository comboRepository;
    private final OrderSocketNotifications orderSocket;
    private final ManagementActivityNotifications managementActivity;
    private final danang_coffee_api.service.customer.BookingSupport bookingSupport;
    private final WaiterSupport support;
    private final ProductStockService stock;
    private final PublicOrderSupport publicOrderSupport;
    private final Map<Integer, LocalDateTime> lastOrderTimeMap = new ConcurrentHashMap<>();

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public OrderTable orderForTable(Integer tableId, OrderRequest request, Long waiterId) {
        User waiter = support.checkWaiterAttendance(waiterId);

        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new RuntimeException("Giỏ hàng đang rỗng! Vui lòng chọn ít nhất 1 món trước khi gửi đơn.");
        }

        CoffeeTable table = tableRepository.findById(tableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + tableId));

        entityManager.refresh(table, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        var availability = bookingSupport.getTableOrderAvailability(tableId, LocalDateTime.now());
        if (!Boolean.TRUE.equals(availability.getIsAvailable())) {
            throw TableAlreadyBookedException.forOrder();
        }
        if (table.getStatus() == TableStatus.RESERVED) {
            table.setStatus(TableStatus.EMPTY);
            table.setSessionStartTime(null);
        }
        if (table.getStatus() == TableStatus.OUT_OF_SERVICE) {
            throw new RuntimeException("Bàn " + table.getTableName() + " hiện đang ngưng phục vụ / bảo trì!");
        }
        if (table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
            throw new RuntimeException("Bàn " + table.getTableName() + " đang yêu cầu thanh toán, không thể gọi thêm món!");
        }

        LocalDateTime lastOrderTime = lastOrderTimeMap.get(tableId);
        if (lastOrderTime != null && lastOrderTime.plusSeconds(3).isAfter(LocalDateTime.now())) {
            throw new RuntimeException("Thao tác quá nhanh! Vui lòng chờ vài giây trước khi gọi thêm món.");
        }

        if (table.getSessionStartTime() == null) {
            table.setSessionStartTime(LocalDateTime.now().minusSeconds(1));
        }
        table.setStatus(TableStatus.OCCUPIED);
        tableRepository.save(table);

        OrderTable order = orderTableRepository
                .findFirstByTableIdOrderByIdDesc(table.getId())
                .orElse(null);

        if (order == null) {
            order = new OrderTable();
            order.setTable(table);
            order.setServer(waiter);
            order.setOrderType(OrderType.DINE_IN);
            order.setStartTime(LocalDateTime.now());
        } else if (order.getServer() == null) {
            order.setServer(waiter);
        }

        // Đồng bộ gán nhân viên cho các đơn khách tự đặt trước trong phiên nếu chưa có waiter
        for (OrderDetail sessionOd : support.fetchSessionOrderDetails(table)) {
            if (sessionOd.getWaiter() == null) {
                sessionOd.setWaiter(waiter);
                orderDetailRepository.save(sessionOd);
            }
        }

        if (order.getCustomer() == null) {
            User sessionCustomer = null;
            if (request.getCustomerId() != null) {
                sessionCustomer = userRepository.findById(request.getCustomerId()).orElse(null);
            }
            if (sessionCustomer == null) {
                sessionCustomer = support.fetchSessionOrderDetails(table).stream()
                        .map(OrderDetail::getCustomer)
                        .filter(Objects::nonNull)
                        .findFirst()
                        .orElse(null);
            }
            if (sessionCustomer != null) {
                order.setCustomer(sessionCustomer);
            }
        }

        if (request.getVoucherCode() != null && !request.getVoucherCode().isBlank()) {
            Voucher voucher = resolveValidVoucher(request.getVoucherCode());
            applyVoucher(order, voucher);
        }

        order = orderTableRepository.save(order);

        List<String> itemSummaries = new ArrayList<>();
        saveOrderItemsAndToppings(order, request.getItems(), itemSummaries);
        if (request.getVoucherCode() != null && !request.getVoucherCode().isBlank()) {
            requireVoucherAmount(order.getVoucher(), support.calculateTotals(
                    order, orderTableItemRepository.findByOrderTable_Id(order.getId())).get("eligible"));
        }

        String tableNameWithArea = table.getTableName() + (table.getArea() != null ? " (" + table.getArea().getAreaName() + ")" : "");
        String itemsSummary = String.join(", ", itemSummaries);
        orderSocket.publishTableActivity("DINE_IN_ORDER", order.getId(), table.getId(), tableNameWithArea + " vừa gọi món.");

        try {
            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "TABLE_OCCUPIED",
                    "tableId", table.getId(),
                    "orderId", order.getId(),
                    "tableName", tableNameWithArea,
                    "message", "🔄 " + tableNameWithArea + " đã có đơn mới."
            ));

            orderSocket.convertAndSend("/topic/waiters", Map.of(
                    "type", "TABLE_UPDATED",
                    "tableId", table.getId(),
                    "waiterId", order.getServer() != null ? order.getServer().getId() : waiter.getId(),
                    "waiterName", support.resolveStaffName(order.getServer() != null ? order.getServer() : waiter),
                    "message", tableNameWithArea + " đã gửi món xuống pha chế: " + itemsSummary
            ));

            orderSocket.convertAndSend("/topic/bartender", Map.of(
                    "type", "NEW_ORDER",
                    "orderType", "DINE_IN",
                    "source", "ORDER_TABLE",
                    "orderId", order.getId(),
                    "tableId", table.getId(),
                    "tableName", table.getTableName(),
                    "areaName", table.getArea() == null ? "" : table.getArea().getAreaName(),
                    "message", tableNameWithArea + " có món chờ pha."
            ));

            orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                    "type", "TABLE_UPDATED",
                    "message", "📝 Nhân viên vừa gọi món thành công cho bàn của bạn."
            ));
        } catch (Exception e) {
            log.warn("Lỗi gửi WebSocket khi đặt món tại bàn: {}", e.getMessage());
        }

        lastOrderTimeMap.put(tableId, LocalDateTime.now());
        return order;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public OrderTable orderForTakeaway(OrderRequest request, Long waiterId) {
        User waiter = support.checkWaiterAttendance(waiterId);

        if (request == null || request.getItems() == null || request.getItems().isEmpty()) {
            throw new RuntimeException("Giỏ hàng đang rỗng! Vui lòng chọn ít nhất 1 món.");
        }

        OrderTable order = new OrderTable();
        order.setTable(null);
        order.setServer(waiter);
        order.setOrderType(OrderType.TAKEAWAY);
        order.setStartTime(LocalDateTime.now());

        if (request.getCustomerId() != null) {
            userRepository.findById(request.getCustomerId()).ifPresent(order::setCustomer);
        }
        if (request.getVoucherCode() != null && !request.getVoucherCode().isBlank()) {
            applyVoucher(order, resolveValidVoucher(request.getVoucherCode()));
        }

        OrderTable savedOrder = orderTableRepository.save(order);
        List<String> itemSummaries = new ArrayList<>();
        List<OrderTableItem> savedItems = saveOrderItemsAndToppings(savedOrder, request.getItems(), itemSummaries);

        Map<String, BigDecimal> totals = support.calculateTotals(savedOrder, savedItems);
        if (savedOrder.getVoucher() != null) requireVoucherAmount(savedOrder.getVoucher(), totals.get("eligible"));
        BigDecimal totalAmount = totals.get("final");
        managementActivity.publish("TAKEAWAY_ORDER", savedOrder.getId(),
                "Đơn mang về #" + savedOrder.getId() + " đang chờ thanh toán.");

        try {
            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "TAKEAWAY_ORDER",
                    "source", "ORDER_TABLE",
                    "orderId", savedOrder.getId(),
                    "amount", totalAmount,
                    "message", "💰 Đơn mang về (#" + savedOrder.getId() + ") đang chờ thanh toán!"
            ));
        } catch (Exception e) {
            log.warn("Lỗi gửi WebSocket Takeaway: {}", e.getMessage());
        }

        return savedOrder;
    }

    public void appendTakeawayItems(OrderTable order, List<OrderRequest.OrderItemRequest> items) {
        saveOrderItemsAndToppings(order, items, new ArrayList<>());
    }

    private List<OrderTableItem> saveOrderItemsAndToppings(
            OrderTable order,
            List<OrderRequest.OrderItemRequest> itemRequests,
            List<String> itemSummaries
    ) {
        stock.requireAvailable(itemRequests.stream().map(item -> ProductStockService.Line.ofRequest(
                item.getProductId(), item.getComboId(), item.getIsCombo(), item.getQuantity())).toList(), null);
        LocalDateTime now = LocalDateTime.now();
        List<OrderTableItem> savedItems = new ArrayList<>();

        for (OrderRequest.OrderItemRequest itemReq : itemRequests) {
            int qty = (itemReq.getQuantity() != null && itemReq.getQuantity() > 0) ? itemReq.getQuantity() : 1;

            boolean isComboItem = itemReq.getComboId() != null || Boolean.TRUE.equals(itemReq.getIsCombo());
            Integer targetComboId = itemReq.getComboId() != null
                    ? itemReq.getComboId()
                    : (isComboItem ? itemReq.getProductId() : null);

            OrderTableItem item = new OrderTableItem();
            item.setOrderTable(order);
            item.setQuantity(qty);
            item.setNote(itemReq.getNote());
            item.setStatus(OrderItemStatus.PENDING);

            String displayName;
            String sizeLabel;

            if (targetComboId != null) {
                Combo combo = comboRepository.findById(targetComboId)
                        .orElseThrow(() -> new RuntimeException("Combo không tồn tại ID: " + targetComboId));

                if (combo.getDeletedAt() != null || Boolean.FALSE.equals(combo.getIsAvailable())) {
                    throw new RuntimeException("Combo '" + combo.getName() + "' hiện đã tạm ngưng phục vụ!");
                }
                if ((combo.getStartDate() != null && now.isBefore(combo.getStartDate()))
                        || (combo.getEndDate() != null && now.isAfter(combo.getEndDate()))) {
                    throw new RuntimeException("Combo '" + combo.getName() + "' hiện không nằm trong thời gian áp dụng!");
                }

                BigDecimal comboPrice = combo.getComboPrice() != null ? combo.getComboPrice() : BigDecimal.ZERO;
                sizeLabel = (itemReq.getSizeName() != null && !itemReq.getSizeName().isBlank())
                        ? itemReq.getSizeName() : "Combo";

                item.setProduct(null);
                item.setCombo(combo);
                item.setCurrentPrice(comboPrice);
                item.setSizeName(sizeLabel);

                displayName = "[Combo] " + combo.getName();
            } else {
                if (itemReq.getProductId() == null) {
                    throw new RuntimeException("Thiếu mã sản phẩm hoặc mã combo trong yêu cầu đặt món!");
                }
                Product product = productRepository.findById(itemReq.getProductId())
                        .orElseThrow(() -> new RuntimeException("Sản phẩm không tồn tại ID: " + itemReq.getProductId()));

                sizeLabel = (itemReq.getSizeName() != null && !itemReq.getSizeName().isBlank())
                        ? itemReq.getSizeName() : "Tiêu chuẩn";

                BigDecimal itemPrice = product.getPrice() != null ? product.getPrice() : BigDecimal.ZERO;
                Optional<ProductSize> sizeOpt = productSizeRepository
                        .findByProduct_IdAndSizeNameIgnoreCase(product.getId(), sizeLabel);
                if (sizeOpt.isPresent() && sizeOpt.get().getPrice() != null) {
                    itemPrice = sizeOpt.get().getPrice();
                }

                item.setProduct(product);
                item.setCombo(null);
                item.setCurrentPrice(itemPrice);
                item.setSizeName(sizeLabel);

                displayName = product.getName();
            }

            OrderTableItem savedItem = orderTableItemRepository.save(item);
            savedItems.add(savedItem);

            if (itemReq.getToppings() != null && !itemReq.getToppings().isEmpty()) {
                if (item.getProduct() == null) throw new IllegalArgumentException("Combo không áp dụng topping thêm.");
                List<OrderTableItemTopping> topEntities = new ArrayList<>();
                for (OrderRequest.OrderToppingRequest topReq : itemReq.getToppings()) {
                    if (topReq.getToppingId() == null) continue;
                    Topping top = toppingRepository.findById(topReq.getToppingId())
                            .orElseThrow(() -> new RuntimeException("Topping không tồn tại ID: " + topReq.getToppingId()));
                    PublicOrderSupport.requireAvailableTopping(item.getProduct(), top);
                    int topQty = (topReq.getQuantity() != null && topReq.getQuantity() > 0) ? topReq.getQuantity() : 1;

                    OrderTableItemTopping otTop = new OrderTableItemTopping();
                    otTop.setOrderTableItem(savedItem);
                    otTop.setTopping(top);
                    otTop.setToppingName(top.getName());
                    otTop.setPrice(top.getPrice());
                    otTop.setQuantity(topQty);
                    topEntities.add(otTop);
                }
                if (!topEntities.isEmpty()) {
                    orderTableItemToppingRepository.saveAll(topEntities);
                }
            }

            String szText = (itemReq.getSizeName() != null && !itemReq.getSizeName().isBlank())
                    ? " (" + itemReq.getSizeName() + ")" : "";
            itemSummaries.add(qty + "x " + displayName + szText);
        }

        return savedItems;
    }

    private void applyVoucher(OrderTable order, Voucher voucher) {
        publicOrderSupport.requireVoucherSlot(voucher, order.getVoucher());
        publicOrderSupport.validateVoucherEligibilityForCustomer(voucher, order.getCustomer());
        order.setVoucher(voucher);
    }

    private void requireVoucherAmount(Voucher voucher, BigDecimal eligible) {
        if (eligible.signum() <= 0) throw new IllegalArgumentException("Đơn chưa có món thuộc phạm vi voucher.");
        if (voucher.getMinOrderAmount() != null && eligible.compareTo(voucher.getMinOrderAmount()) < 0) {
            throw new IllegalArgumentException("Tổng tiền món đủ điều kiện chưa đạt mức tối thiểu để áp voucher.");
        }
    }

    private Voucher resolveValidVoucher(String code) {
        Voucher voucher = voucherRepository.findByCode(code.trim())
                .orElseThrow(() -> new RuntimeException("Mã giảm giá '" + code + "' không tồn tại!"));

        LocalDateTime now = LocalDateTime.now();
        if (Boolean.FALSE.equals(voucher.getIsActive())) {
            throw new RuntimeException("Mã giảm giá '" + voucher.getCode() + "' hiện đã ngưng hoạt động!");
        }
        if (voucher.getStartDate() != null && now.isBefore(voucher.getStartDate())) {
            throw new RuntimeException("Mã giảm giá '" + voucher.getCode() + "' chưa tới thời gian áp dụng!");
        }
        if (voucher.getEndDate() != null && now.isAfter(voucher.getEndDate())) {
            throw new RuntimeException("Mã giảm giá '" + voucher.getCode() + "' đã hết hạn!");
        }
        if (voucher.getUsageLimit() != null && voucher.getUsedCount() != null
                && voucher.getUsedCount() >= voucher.getUsageLimit()) {
            throw new RuntimeException("Mã giảm giá '" + voucher.getCode() + "' đã hết lượt sử dụng!");
        }
        return voucher;
    }
}
