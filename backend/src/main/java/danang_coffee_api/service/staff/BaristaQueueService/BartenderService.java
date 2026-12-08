package danang_coffee_api.service.staff.BaristaQueueService;

import danang_coffee_api.dto.response.staff.BaristaBillResponse;
import danang_coffee_api.dto.response.staff.BaristaComboSubItemResponse;
import danang_coffee_api.dto.response.staff.BaristaItemResponse;
import danang_coffee_api.dto.response.staff.BaristaMenuItemResponse;
import danang_coffee_api.dto.response.staff.BaristaToppingResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import danang_coffee_api.service.OrderSocketNotifications;
import org.springframework.stereotype.Service;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class BartenderService {

    private final BartenderOrderService bartenderOrderService;
    private final BartenderPreparationService bartenderPreparationService;
    private final BartenderComboService bartenderComboService;
    private final BartenderMenuService bartenderMenuService;

    public List<BaristaBillResponse> getPendingBills(Long baristaId) {
        return bartenderOrderService.getPendingBills(baristaId);
    }

    public void confirmOrder(Integer orderId, Long baristaId, String source) {
        bartenderPreparationService.confirmOrder(orderId, baristaId, source);
    }

    public void startItem(Integer itemId, Long baristaId, String source) {
        bartenderPreparationService.startItem(itemId, baristaId, source);
    }

    public void completeOrder(Integer orderId, Long baristaId, String source) {
        bartenderPreparationService.completeOrder(orderId, baristaId, source);
    }

    public void completeItem(Integer itemId, Long baristaId, String source) {
        bartenderPreparationService.completeItem(itemId, baristaId, source);
    }

    public void cancelItem(Integer itemId, Long baristaId, String cancelReason, String source) {
        bartenderPreparationService.cancelItem(itemId, baristaId, cancelReason, source);
    }

    public BaristaItemResponse toggleComboSubItem(
            Integer itemId,
            Integer comboItemId,
            Long baristaId,
            String source
    ) {
        return bartenderComboService.toggleComboSubItem(itemId, comboItemId, baristaId, source);
    }

    public List<BaristaMenuItemResponse> getAllProductsForBarista(Long baristaId) {
        return bartenderMenuService.getAllProductsForBarista(baristaId);
    }

    public BaristaMenuItemResponse toggleProductAvailability(Integer productId, Boolean isAvailable, Long baristaId) {
        return bartenderMenuService.toggleProductAvailability(productId, isAvailable, baristaId);
    }

    public List<BaristaMenuItemResponse> getAllToppingsForBarista(Long baristaId) {
        return bartenderMenuService.getAllToppingsForBarista(baristaId);
    }

    public BaristaMenuItemResponse toggleToppingAvailability(Integer toppingId, Boolean isAvailable, Long baristaId) {
        return bartenderMenuService.toggleToppingAvailability(toppingId, isAvailable, baristaId);
    }

    public List<BaristaMenuItemResponse> getAllCombosForBarista(Long baristaId) {
        return bartenderMenuService.getAllCombosForBarista(baristaId);
    }

    public BaristaMenuItemResponse toggleComboAvailability(Integer comboId, Boolean isAvailable, Long baristaId) {
        return bartenderMenuService.toggleComboAvailability(comboId, isAvailable, baristaId);
    }

    @Service
    @RequiredArgsConstructor
    public static class BartenderSupport {

        private final OrderDetailItemRepository orderDetailItemRepository;
        private final OrderDetailRepository orderDetailRepository;
        private final UserRepository userRepository;
        private final AttendanceRepository attendanceRepository;
        private final OrderSocketNotifications orderSocket;
        private final EntityManager entityManager;
        private static final Pattern COMBO_DONE_PATTERN = Pattern.compile("\\[CB_DONE:([0-9,]*)\\]");
        private static final Set<String> MANAGEMENT_ROLES = Set.of("ADMIN", "MANAGER", "OWNER");

        public User checkBaristaAttendance(Long baristaId) {
            if (baristaId != null) {
                User user = userRepository.findById(baristaId)
                        .orElseThrow(() -> new RuntimeException("Không tìm thấy tài khoản (ID: " + baristaId + ")!"));

                String normalizedRole = normalizeRoleName(
                        user.getRole() != null ? user.getRole().getRoleName() : null
                );

                // Cấp quản lý (ADMIN, MANAGER, OWNER) được thao tác trực tiếp không cần chấm công
                if (MANAGEMENT_ROLES.contains(normalizedRole)) {
                    return user;
                }

                if (!"BARISTA".equals(normalizedRole)) {
                    throw new RuntimeException("Tài khoản của bạn không có quyền thực hiện thao tác pha chế!");
                }

                boolean isWorking = attendanceRepository.existsByUserIdAndCheckOutIsNull(baristaId);
                if (!isWorking) {
                    throw new RuntimeException("Bạn chưa chấm công vào ca! Vui lòng chấm công trước khi nhận đơn pha chế.");
                }
                return user;
            }

            return findActiveBaristaInShift()
                    .orElseThrow(() -> new RuntimeException("Hiện không có nhân viên pha chế (BARISTA) nào đang chấm công vào ca!"));
        }

        public Optional<User> findActiveBaristaInShift() {
            @SuppressWarnings("unchecked")
            List<User> activeBaristas = entityManager.createQuery(
                    "SELECT a.user FROM Attendance a " +
                    "WHERE a.checkOut IS NULL " +
                    "AND UPPER(a.user.role.roleName) IN (:roles) " +
                    "ORDER BY a.id DESC")
                    .setParameter("roles", List.of("BARISTA", "ROLE_BARISTA"))
                    .setMaxResults(1)
                    .getResultList();

            return activeBaristas.isEmpty() ? Optional.empty() : Optional.of(activeBaristas.get(0));
        }

        public String normalizeRoleName(String rawRole) {
            if (rawRole == null || rawRole.isBlank()) {
                return "";
            }
            String upper = rawRole.trim().toUpperCase();
            return upper.startsWith("ROLE_") ? upper.substring(5) : upper;
        }

        public String resolveItemDisplayName(Product product, Combo combo) {
            if (combo != null && combo.getName() != null && !combo.getName().isBlank()) {
                return combo.getName();
            }
            if (product != null && product.getName() != null && !product.getName().isBlank()) {
                return product.getName();
            }
            return "Sản phẩm";
        }

        public Map<Integer, List<BaristaComboSubItemResponse>> loadComboSubItemsTemplate(Set<Integer> comboIds) {
            if (comboIds == null || comboIds.isEmpty()) {
                return Collections.emptyMap();
            }
            @SuppressWarnings("unchecked")
            List<Object[]> rows = entityManager.createNativeQuery(
                    "SELECT ci.id, " +
                    "       ci.combo_id, " +
                    "       ci.product_id, " +
                    "       COALESCE(NULLIF(p.name, ''), p.product_name) AS product_name, " +
                    "       ci.size_name, " +
                    "       ci.quantity, " +
                    "       p.image_url " +
                    "FROM combo_items ci " +
                    "INNER JOIN products p ON p.id = ci.product_id " +
                    "WHERE ci.combo_id IN (:comboIds) " +
                    "ORDER BY ci.combo_id ASC, ci.id ASC"
            ).setParameter("comboIds", comboIds).getResultList();

            Map<Integer, List<BaristaComboSubItemResponse>> map = new HashMap<>();
            for (Object[] r : rows) {
                Integer comboItemId = ((Number) r[0]).intValue();
                Integer comboId = ((Number) r[1]).intValue();
                Integer productId = ((Number) r[2]).intValue();
                String productName = r[3] != null ? String.valueOf(r[3]) : "Sản phẩm";
                String sizeName = (r[4] != null && !String.valueOf(r[4]).isBlank()) ? String.valueOf(r[4]) : "Tiêu chuẩn";
                Integer unitQty = r[5] != null ? ((Number) r[5]).intValue() : 1;
                String imageUrl = r[6] != null ? String.valueOf(r[6]) : null;

                map.computeIfAbsent(comboId, k -> new ArrayList<>())
                        .add(BaristaComboSubItemResponse.builder()
                                .comboItemId(comboItemId)
                                .productId(productId)
                                .productName(productName)
                                .sizeName(sizeName)
                                .unitQuantity(unitQty)
                                .quantity(unitQty)
                                .imageUrl(imageUrl)
                                .isCompleted(false)
                                .status(OrderItemStatus.PENDING.name())
                                .build());
            }
            return map;
        }

        public Set<Integer> parseCompletedComboItemIds(String note) {
            Set<Integer> ids = new LinkedHashSet<>();
            if (note == null || note.isBlank()) {
                return ids;
            }
            Matcher matcher = COMBO_DONE_PATTERN.matcher(note);
            if (matcher.find()) {
                String raw = matcher.group(1);
                if (raw != null && !raw.isBlank()) {
                    for (String part : raw.split(",")) {
                        try {
                            ids.add(Integer.parseInt(part.trim()));
                        } catch (NumberFormatException ignored) {
                        }
                    }
                }
            }
            return ids;
        }

        public String stripComboDoneTag(String note) {
            if (note == null || note.isBlank()) {
                return "";
            }
            return COMBO_DONE_PATTERN.matcher(note).replaceAll("").trim();
        }

        public Map<Integer, List<BaristaToppingResponse>> loadDetailItemToppings(List<Integer> detailItemIds) {
            if (detailItemIds == null || detailItemIds.isEmpty()) {
                return Collections.emptyMap();
            }
            @SuppressWarnings("unchecked")
            List<Object[]> rows = entityManager.createNativeQuery(
                    "SELECT order_detail_item_id, topping_id, topping_name, quantity " +
                    "FROM order_detail_item_toppings " +
                    "WHERE order_detail_item_id IN (:ids) " +
                    "ORDER BY id ASC"
            ).setParameter("ids", detailItemIds).getResultList();

            Map<Integer, List<BaristaToppingResponse>> map = new HashMap<>();
            for (Object[] r : rows) {
                Integer itemId = ((Number) r[0]).intValue();
                Integer toppingId = r[1] != null ? ((Number) r[1]).intValue() : null;
                String toppingName = r[2] != null ? String.valueOf(r[2]) : "Topping";
                Integer qty = r[3] != null ? ((Number) r[3]).intValue() : 1;

                map.computeIfAbsent(itemId, k -> new ArrayList<>())
                        .add(BaristaToppingResponse.builder()
                                .toppingId(toppingId)
                                .toppingName(toppingName)
                                .quantity(qty)
                                .build());
            }
            return map;
        }

        public Map<Integer, List<BaristaToppingResponse>> loadTableItemToppings(List<Integer> tableItemIds) {
            if (tableItemIds == null || tableItemIds.isEmpty()) {
                return Collections.emptyMap();
            }
            @SuppressWarnings("unchecked")
            List<Object[]> rows = entityManager.createNativeQuery(
                    "SELECT order_table_item_id, topping_id, topping_name, quantity " +
                    "FROM order_table_item_toppings " +
                    "WHERE order_table_item_id IN (:ids) " +
                    "ORDER BY id ASC"
            ).setParameter("ids", tableItemIds).getResultList();

            Map<Integer, List<BaristaToppingResponse>> map = new HashMap<>();
            for (Object[] r : rows) {
                Integer itemId = ((Number) r[0]).intValue();
                Integer toppingId = r[1] != null ? ((Number) r[1]).intValue() : null;
                String toppingName = r[2] != null ? String.valueOf(r[2]) : "Topping";
                Integer qty = r[3] != null ? ((Number) r[3]).intValue() : 1;

                map.computeIfAbsent(itemId, k -> new ArrayList<>())
                        .add(BaristaToppingResponse.builder()
                                .toppingId(toppingId)
                                .toppingName(toppingName)
                                .quantity(qty)
                                .build());
            }
            return map;
        }

        public String resolveOrderType(OrderType rawType, CoffeeTable table) {
            if (rawType != null) {
                return rawType.name();
            }
            return table != null ? OrderType.DINE_IN.name() : OrderType.TAKEAWAY.name();
        }

        public String resolveOrderTypeLabel(String orderType) {
            if ("BOOKING".equalsIgnoreCase(orderType)) {
                return "Đặt bàn trước";
            }
            if ("DELIVERY".equalsIgnoreCase(orderType)) {
                return "Giao hàng";
            }
            if ("TAKEAWAY".equalsIgnoreCase(orderType)) {
                return "Mang về";
            }
            return "Tại bàn";
        }

        public String resolveDisplayDestination(String orderType, CoffeeTable table) {
            if (table != null && table.getTableName() != null) {
                return table.getTableName() + " (Tại bàn)";
            }
            if ("BOOKING".equalsIgnoreCase(orderType)) {
                return "Đơn Đặt trước";
            }
            if ("DELIVERY".equalsIgnoreCase(orderType)) {
                return "Đơn Giao hàng";
            }
            return "Đơn Mang về";
        }

        void lockTableOrderChange(CoffeeTable table, Object orderOrItem) {
            if (table == null) return;
            entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
            entityManager.refresh(orderOrItem, LockModeType.PESSIMISTIC_WRITE);
        }

        public BaristaItemResponse buildBaristaResponse(
                Integer itemId,
                String source,
                Integer orderId,
                String orderType,
                String paymentStatus,
                boolean isPreOrder,
                Integer bookingId,
                LocalDateTime bookingTime,
                String bookingStatus,
                String customerName,
                CoffeeTable table,
                Product product,
                Combo combo,
                Map<Integer, List<BaristaComboSubItemResponse>> comboSubItemsTemplateMap,
                String rawSizeName,
                Integer quantity,
                List<BaristaToppingResponse> toppings,
                String rawNote,
                OrderItemStatus status,
                User barista,
                LocalDateTime orderTime
        ) {
            String orderTypeLabel = resolveOrderTypeLabel(orderType);

            String tableName;
            String areaName;

            if (table != null && table.getTableName() != null) {
                tableName = table.getTableName();
                areaName = (table.getArea() != null && table.getArea().getAreaName() != null)
                        ? table.getArea().getAreaName()
                        : "Khu vực chung";
            } else if ("BOOKING".equalsIgnoreCase(orderType)) {
                tableName = "Đặt bàn trước";
                areaName = "Chưa xếp bàn";
            } else if ("DELIVERY".equalsIgnoreCase(orderType)) {
                tableName = "Giao hàng";
                areaName = "Đơn giao tận nơi";
            } else {
                tableName = "Mang về";
                areaName = "Mang đi / Quầy thu ngân";
            }

            int safeQty = (quantity != null && quantity > 0) ? quantity : 1;
            boolean isCombo = combo != null && combo.getId() != null;
            String displayName = resolveItemDisplayName(product, combo);

            String sizeName = isCombo
                    ? "Combo trọn gói"
                    : ((rawSizeName != null && !rawSizeName.isBlank()) ? rawSizeName : "Tiêu chuẩn");

            Set<Integer> completedSubIds = parseCompletedComboItemIds(rawNote);
            String cleanNote = stripComboDoneTag(rawNote);
            boolean parentCompleted = (status == OrderItemStatus.COMPLETED || status == OrderItemStatus.SERVED);

            List<BaristaComboSubItemResponse> resolvedComboItems = Collections.emptyList();
            if (isCombo) {
                List<BaristaComboSubItemResponse> templates = comboSubItemsTemplateMap.getOrDefault(combo.getId(), Collections.emptyList());
                resolvedComboItems = templates.stream()
                        .map(t -> {
                            boolean subDone = parentCompleted || completedSubIds.contains(t.getComboItemId());
                            String subStatus = subDone
                                    ? OrderItemStatus.COMPLETED.name()
                                    : (status != null ? status.name() : OrderItemStatus.PENDING.name());
                            return BaristaComboSubItemResponse.builder()
                                    .comboItemId(t.getComboItemId())
                                    .productId(t.getProductId())
                                    .productName(t.getProductName())
                                    .sizeName(t.getSizeName())
                                    .unitQuantity(t.getUnitQuantity())
                                    .quantity((t.getUnitQuantity() != null ? t.getUnitQuantity() : 1) * safeQty)
                                    .imageUrl(t.getImageUrl())
                                    .isCompleted(subDone)
                                    .status(subStatus)
                                    .build();
                        })
                        .collect(Collectors.toList());
            }

            List<BaristaToppingResponse> safeToppings = toppings != null ? toppings : Collections.emptyList();
            boolean hasTopping = !safeToppings.isEmpty();
            String toppingSummary = hasTopping
                    ? safeToppings.stream()
                            .map(t -> t.getToppingName() + (t.getQuantity() != null && t.getQuantity() > 1 ? " (x" + t.getQuantity() + ")" : ""))
                            .collect(Collectors.joining(", "))
                    : "Không topping";

            return BaristaItemResponse.builder()
                    .itemId(itemId)
                    .source(source)
                    .orderId(orderId)
                    .orderType(orderType)
                    .orderTypeLabel(orderTypeLabel)
                    .paymentStatus(paymentStatus)
                    .isPreOrder(isPreOrder)
                    .bookingId(bookingId)
                    .bookingTime(bookingTime)
                    .bookingStatus(bookingStatus)
                    .customerName(customerName)
                    .tableId(table != null ? table.getId() : null)
                    .tableName(tableName)
                    .areaName(areaName)
                    .productId(product != null ? product.getId() : null)
                    .comboId(isCombo ? combo.getId() : null)
                    .isCombo(isCombo)
                    .productName(displayName)
                    .sizeName(sizeName)
                    .quantity(safeQty)
                    .comboItems(resolvedComboItems)
                    .hasTopping(hasTopping)
                    .toppingSummary(toppingSummary)
                    .toppings(safeToppings)
                    .note(cleanNote.isEmpty() ? null : cleanNote)
                    .status(status != null ? status.name() : OrderItemStatus.PENDING.name())
                    .baristaName(barista != null ? barista.getFullName() : null)
                    .orderTime(orderTime)
                    .build();
        }

        public String buildFullProductName(String productName, String rawSizeName) {
            String sizeStr = (rawSizeName != null && !rawSizeName.isBlank()) ? " (" + rawSizeName + ")" : "";
            return (productName != null ? productName : "Món nước") + sizeStr;
        }

        public void broadcastItemCompleted(Integer itemId, Integer orderId, String orderType, CoffeeTable table, User customer, String fullProductName) {
            String destLabel = resolveDisplayDestination(orderType, table);
            boolean isTakeawayOrDelivery = !"DINE_IN".equalsIgnoreCase(orderType);
            String customerMsg = isTakeawayOrDelivery
                    ? "✨ Món [" + fullProductName + "] của bạn đã pha chế xong!"
                    : "✨ Món [" + fullProductName + "] đã pha chế xong! Nhân viên đang mang ra bàn.";
            try {
                orderSocket.convertAndSend("/topic/waiters", Map.of(
                        "type", "ITEM_COMPLETED",
                        "itemId", itemId,
                        "orderId", orderId,
                        "orderType", orderType,
                        "tableId", table != null ? table.getId() : 0,
                        "productName", fullProductName,
                        "tableName", destLabel,
                        "message", "🍹 Món [" + fullProductName + "] (" + destLabel + ") đã hoàn thành!"
                ));
                if (table != null && table.getId() != null) {
                    orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                            "type", "ITEM_COMPLETED",
                            "itemId", itemId,
                            "orderType", orderType,
                            "productName", fullProductName,
                            "message", customerMsg
                    ));
                }
                if (customer != null && customer.getId() != null) {
                    orderSocket.convertAndSend("/topic/customer/" + customer.getId(), Map.of(
                            "type", "ITEM_COMPLETED",
                            "itemId", itemId,
                            "orderType", orderType,
                            "productName", fullProductName,
                            "message", customerMsg
                    ));
                }
                orderSocket.convertAndSend("/topic/cashiers", Map.of(
                        "type", "ITEM_COMPLETED",
                        "itemId", itemId,
                        "orderType", orderType,
                        "tableId", table != null ? table.getId() : 0
                ));
                orderSocket.convertAndSend("/topic/bartender", Map.of(
                        "type", "ITEM_COMPLETED",
                        "itemId", itemId,
                        "orderType", orderType
                ));
            } catch (Exception e) {
                System.err.println("Lỗi gửi WebSocket complete item: " + e.getMessage());
            }
        }

        public void recalculateUnpaidOrderDetail(OrderDetail order) {
            List<OrderDetailItem> items = orderDetailItemRepository.findByOrderDetail_Id(order.getId());
            List<Integer> activeItemIds = items.stream()
                    .filter(i -> i.getStatus() != OrderItemStatus.CANCELLED && i.getStatus() != OrderItemStatus.IN_CART)
                    .map(OrderDetailItem::getId)
                    .filter(Objects::nonNull)
                    .toList();

            Map<Integer, BigDecimal> toppingUnitSumMap = new HashMap<>();
            if (!activeItemIds.isEmpty()) {
                @SuppressWarnings("unchecked")
                List<Object[]> topRows = entityManager.createNativeQuery(
                        "SELECT order_detail_item_id, COALESCE(SUM(COALESCE(price, 0) * COALESCE(quantity, 1)), 0) " +
                        "FROM order_detail_item_toppings " +
                        "WHERE order_detail_item_id IN (:ids) " +
                        "GROUP BY order_detail_item_id"
                ).setParameter("ids", activeItemIds).getResultList();

                for (Object[] r : topRows) {
                    Integer itemId = ((Number) r[0]).intValue();
                    BigDecimal topSum = r[1] != null ? new BigDecimal(String.valueOf(r[1])) : BigDecimal.ZERO;
                    toppingUnitSumMap.put(itemId, topSum);
                }
            }

            BigDecimal newOriginal = BigDecimal.ZERO;
            BigDecimal eligible = BigDecimal.ZERO;
            Voucher voucher = order.getVoucher();
            for (OrderDetailItem i : items) {
                if (i.getStatus() != OrderItemStatus.CANCELLED && i.getStatus() != OrderItemStatus.IN_CART) {
                    BigDecimal price = i.getPrice() != null ? i.getPrice() : BigDecimal.ZERO;
                    BigDecimal topUnit = toppingUnitSumMap.getOrDefault(i.getId(), BigDecimal.ZERO);
                    int qty = i.getQuantity() != null ? i.getQuantity() : 0;
                    BigDecimal lineTotal = price.add(topUnit).multiply(BigDecimal.valueOf(qty));
                    newOriginal = newOriginal.add(lineTotal);
                    if (Voucher.appliesTo(voucher, i.getProduct(), i.getCombo())) eligible = eligible.add(lineTotal);
                }
            }

            BigDecimal finalAmount = newOriginal;
            BigDecimal discountPct = BigDecimal.ZERO;

            if (voucher != null) {
                if (eligible.signum() > 0 && (voucher.getMinOrderAmount() == null || eligible.compareTo(voucher.getMinOrderAmount()) >= 0)) {
                    BigDecimal discountAmt = BigDecimal.ZERO;
                    String typeStr = voucher.getDiscountType() != null
                            ? String.valueOf(voucher.getDiscountType()).toUpperCase()
                            : "";

                    if (typeStr.contains("PERCENT") || typeStr.contains("PHAN_TRAM")) {
                        discountPct = voucher.getDiscountValue() != null ? voucher.getDiscountValue() : BigDecimal.ZERO;
                        discountAmt = eligible.multiply(discountPct)
                                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                        if (voucher.getMaxDiscountAmount() != null
                                && voucher.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0
                                && discountAmt.compareTo(voucher.getMaxDiscountAmount()) > 0) {
                            discountAmt = voucher.getMaxDiscountAmount();
                        }
                    } else {
                        discountAmt = voucher.getDiscountValue() != null ? voucher.getDiscountValue() : BigDecimal.ZERO;
                    }
                    finalAmount = newOriginal.subtract(discountAmt.max(BigDecimal.ZERO).min(eligible)).max(BigDecimal.ZERO);
                } else {
                    order.setVoucher(null);
                }
            }

            order.setTotalAmount(newOriginal);
            order.setDiscountPercent(discountPct);
            order.setFinalAmount(finalAmount);
            orderDetailRepository.save(order);
        }
    }
}
