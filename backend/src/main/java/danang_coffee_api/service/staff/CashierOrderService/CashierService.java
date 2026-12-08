package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.dto.response.staff.CashVoucherResponse;
import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.dto.response.staff.CashierShiftInvoicesResponse;
import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.VoucherType;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.UserRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import danang_coffee_api.service.VoucherLineTotals;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class CashierService {

    private final CashierTableService tableService;
    private final CashierInvoiceService invoiceService;
    private final CashierCashVoucherService cashVoucherService;

    @Transactional(readOnly = true)
    public Map<String, List<TableMapResponse>> getTableMapWithOrders(Long cashierId) {
        return tableService.getTableMapWithOrders(cashierId);
    }

    @Transactional(readOnly = true)
    public TableMapResponse getTableSessionDetail(Integer tableId, Long cashierId) {
        return tableService.getTableSessionDetail(tableId, cashierId);
    }

    @Transactional(readOnly = true)
    public InvoiceResponse getInvoiceByOrderId(Integer orderId, Long cashierId, String source) {
        return invoiceService.getInvoiceByOrderId(orderId, cashierId, source);
    }

    @Transactional(readOnly = true)
    public CashierShiftInvoicesResponse getCurrentShiftInvoices() {
        return invoiceService.getCurrentShiftInvoices();
    }

    @Transactional
    public CashVoucherResponse createCashVoucher(
            VoucherType voucherType,
            String title,
            BigDecimal amount,
            String note,
            MultipartFile receiptImage,
            Long staffId
    ) {
        return cashVoucherService.createCashVoucher(voucherType, title, amount, note, receiptImage, staffId);
    }

    @Transactional(readOnly = true)
    public List<CashVoucherResponse> getAllCashVouchers(String status, String voucherType) {
        return cashVoucherService.getAllCashVouchers(status, voucherType);
    }

    public CashVoucherResponse getCashVoucher(Long voucherId) {
        return cashVoucherService.getCashVoucher(voucherId);
    }

    @Service
    @RequiredArgsConstructor
    public static class CashierSupport {

        private final OrderTableRepository orderTableRepository;
        private final OrderDetailRepository orderDetailRepository;
        private final UserRepository userRepository;

        @PersistenceContext
        private EntityManager entityManager;
        private static final Set<String> CASHIER_ALLOWED_ROLES = Set.of("CASHIER", "ADMIN", "MANAGER", "OWNER");

        User resolveStaff(Long staffId) {
            var auth = org.springframework.security.core.context.SecurityContextHolder.getContext().getAuthentication();
            if (auth == null || !auth.isAuthenticated()) throw new org.springframework.security.access.AccessDeniedException("Vui lòng đăng nhập!");
            User user = userRepository.findByEmail(auth.getName()).orElseThrow(() -> new org.springframework.security.access.AccessDeniedException("Không tìm thấy nhân viên!"));
            if (staffId != null && !staffId.equals(user.getId())) throw new org.springframework.security.access.AccessDeniedException("ID không khớp JWT!");

            if (Boolean.FALSE.equals(user.getIsActive())) {
                throw new RuntimeException("Tài khoản của bạn đang bị khóa!");
            }

            String role = normalizeRoleName(user.getRole() != null ? user.getRole().getRoleName() : null);
            if (!CASHIER_ALLOWED_ROLES.contains(role)) {
                throw new RuntimeException("Tài khoản của bạn không có quyền thực hiện thao tác thu ngân!");
            }
            return user;
        }

        private String normalizeRoleName(String rawRole) {
            if (rawRole == null || rawRole.isBlank()) return "";
            String upper = rawRole.trim().toUpperCase();
            return upper.startsWith("ROLE_") ? upper.substring(5) : upper;
        }

        boolean isPaidStatus(PaymentStatus status) {
            return status == PaymentStatus.PAID || status == PaymentStatus.PAID_ADVANCE;
        }

        String resolveItemDisplayName(Product product, Combo combo) {
            if (combo != null && combo.getName() != null && !combo.getName().isBlank()) return combo.getName();
            if (product != null && product.getName() != null && !product.getName().isBlank()) return product.getName();
            return "Sản phẩm";
        }

        List<OrderDetail> fetchSessionOrderDetails(CoffeeTable table) {
            LocalDateTime effectiveStart = table.getSessionStartTime();
            if (effectiveStart == null) {
                List<LocalDateTime> candidates = new ArrayList<>();
                orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId()).map(OrderTable::getStartTime).ifPresent(candidates::add);
                orderDetailRepository.findFirstByTableIdOrderByIdDesc(table.getId()).map(OrderDetail::getStartTime).ifPresent(candidates::add);
                orderDetailRepository.findFirstByTableIdAndPaymentStatusNotOrderByStartTimeDesc(table.getId(), PaymentStatus.PAID)
                        .map(OrderDetail::getStartTime).ifPresent(candidates::add);

                effectiveStart = candidates.stream().min(LocalDateTime::compareTo).map(t -> t.minusSeconds(5)).orElse(null);
            }
            return effectiveStart != null
                    ? orderDetailRepository.findByTableIdAndStartTimeGreaterThanEqualOrderByStartTimeDesc(table.getId(), effectiveStart)
                        .stream().filter(order -> order.getOrderType() != danang_coffee_api.enums.OrderType.BOOKING).toList()
                    : new ArrayList<>();
        }

        boolean isUnservedStatus(OrderItemStatus status) {
            return OrderItemStatus.isWaitingToPrepare(status) || status == OrderItemStatus.PREPARING || status == OrderItemStatus.COMPLETED;
        }

        private BigDecimal toppingUnit(List<TableMapResponse.ToppingItemResponse> toppings) {
            return toppings.stream().map(t -> (t.getPrice() == null ? BigDecimal.ZERO : t.getPrice()).multiply(BigDecimal.valueOf(t.getQuantity() == null ? 1 : t.getQuantity()))).reduce(BigDecimal.ZERO, BigDecimal::add);
        }

        VoucherLineTotals detailVoucherTotals(List<OrderDetailItem> items) {
            var tops = fetchDetailItemToppings(items.stream().map(OrderDetailItem::getId).toList());
            var totals = new VoucherLineTotals();
            for (OrderDetailItem item : items) {
                if (item.getStatus() == OrderItemStatus.CANCELLED || item.getStatus() == OrderItemStatus.IN_CART) continue;
                BigDecimal price = item.getPrice() != null ? item.getPrice() : BigDecimal.ZERO;
                BigDecimal amount = price.add(toppingUnit(tops.getOrDefault(item.getId(), Collections.emptyList())))
                        .multiply(BigDecimal.valueOf(item.getQuantity() != null ? item.getQuantity() : 1));
                totals.add(item.getProduct(), item.getCombo(), amount);
            }
            return totals;
        }

        BigDecimal calculateTableItemsTotal(List<OrderTableItem> items) {
            return tableVoucherTotals(items).total();
        }

        VoucherLineTotals tableVoucherTotals(List<OrderTableItem> items) {
            var tops = fetchTableItemToppings(items.stream().map(OrderTableItem::getId).toList());
            var totals = new VoucherLineTotals();
            for (OrderTableItem item : items) {
                if (item.getStatus() == OrderItemStatus.CANCELLED || item.getStatus() == OrderItemStatus.IN_CART) continue;
                BigDecimal price = item.getCurrentPrice() != null ? item.getCurrentPrice() : BigDecimal.ZERO;
                BigDecimal amount = price.add(toppingUnit(tops.getOrDefault(item.getId(), Collections.emptyList())))
                        .multiply(BigDecimal.valueOf(item.getQuantity() != null ? item.getQuantity() : 1));
                totals.add(item.getProduct(), item.getCombo(), amount);
            }
            return totals;
        }

        BigDecimal calculateTableFinalAmount(OrderTable order, List<OrderTableItem> items) {
            var totals = tableVoucherTotals(items);
            BigDecimal total = totals.total();
            Voucher v = order.getVoucher();
            BigDecimal eligible = totals.eligible(v);
            if (v == null || eligible.signum() <= 0 || (v.getMinOrderAmount() != null && eligible.compareTo(v.getMinOrderAmount()) < 0)) return total;
            return total.subtract(eligible.subtract(calculateDiscount(eligible, v).get("finalAmount"))).max(BigDecimal.ZERO);
        }

        TableMapResponse.OrderItemResponse mapTableItemToResponse(
                OrderTableItem item, Integer orderId, Map<Integer, List<TableMapResponse.ToppingItemResponse>> topMap) {
            return TableMapResponse.OrderItemResponse.builder()
                    .itemId(item.getId())
                    .orderId(orderId)
                    .source("ORDER_TABLE")
                    .billPaymentStatus(PaymentStatus.UNPAID.name())
                    .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                    .comboId(item.getCombo() != null ? item.getCombo().getId() : null)
                    .isCombo(item.getCombo() != null)
                    .productName(resolveItemDisplayName(item.getProduct(), item.getCombo()))
                    .quantity(item.getQuantity() != null ? item.getQuantity() : 1)
                    .price(item.getCurrentPrice() != null ? item.getCurrentPrice() : BigDecimal.ZERO)
                    .sizeName(item.getSizeName() != null ? item.getSizeName() : "Tiêu chuẩn")
                    .note(item.getNote())
                    .status(item.getStatus() != null ? item.getStatus().name() : OrderItemStatus.PENDING.name())
                    .toppings(topMap.getOrDefault(item.getId(), Collections.emptyList()))
                    .build();
        }

        TableMapResponse.OrderItemResponse mapDetailItemToResponse(
                OrderDetailItem item, Integer orderId, String billPaymentStatus, Map<Integer, List<TableMapResponse.ToppingItemResponse>> topMap) {
            return TableMapResponse.OrderItemResponse.builder()
                    .itemId(item.getId())
                    .orderId(orderId)
                    .source("ORDER_DETAIL")
                    .billPaymentStatus(billPaymentStatus)
                    .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                    .comboId(item.getCombo() != null ? item.getCombo().getId() : null)
                    .isCombo(item.getCombo() != null)
                    .productName(resolveItemDisplayName(item.getProduct(), item.getCombo()))
                    .quantity(item.getQuantity() != null ? item.getQuantity() : 1)
                    .price(item.getPrice() != null ? item.getPrice() : BigDecimal.ZERO)
                    .sizeName(item.getSizeName() != null ? item.getSizeName() : "Tiêu chuẩn")
                    .note(item.getNote())
                    .status(item.getStatus() != null ? item.getStatus().name() : OrderItemStatus.PENDING.name())
                    .toppings(topMap.getOrDefault(item.getId(), Collections.emptyList()))
                    .build();
        }

        Map<Integer, List<TableMapResponse.ToppingItemResponse>> fetchTableItemToppings(List<Integer> itemIds) {
            return fetchToppingsMap("order_table_item_toppings", "order_table_item_id", itemIds);
        }

        Map<Integer, List<TableMapResponse.ToppingItemResponse>> fetchDetailItemToppings(List<Integer> itemIds) {
            return fetchToppingsMap("order_detail_item_toppings", "order_detail_item_id", itemIds);
        }

        private Map<Integer, List<TableMapResponse.ToppingItemResponse>> fetchToppingsMap(String tableName, String fkCol, List<Integer> itemIds) {
            if (itemIds == null || itemIds.isEmpty()) return Collections.emptyMap();
            try {
                @SuppressWarnings("unchecked")
                List<Object[]> rows = entityManager.createNativeQuery(
                        "SELECT " + fkCol + ", topping_id, topping_name, price, quantity FROM " + tableName + " WHERE " + fkCol + " IN (:ids)")
                        .setParameter("ids", itemIds)
                        .getResultList();

                Map<Integer, List<TableMapResponse.ToppingItemResponse>> map = new HashMap<>();
                for (Object[] r : rows) {
                    Integer itemId = ((Number) r[0]).intValue();
                    map.computeIfAbsent(itemId, k -> new ArrayList<>()).add(
                            TableMapResponse.ToppingItemResponse.builder()
                                    .toppingId(r[1] != null ? ((Number) r[1]).intValue() : null)
                                    .toppingName(r[2] != null ? String.valueOf(r[2]) : "")
                                    .price(r[3] != null ? new BigDecimal(String.valueOf(r[3])) : BigDecimal.ZERO)
                                    .quantity(r[4] != null ? ((Number) r[4]).intValue() : 1)
                                    .build()
                    );
                }
                return map;
            } catch (Exception e) {
                return Collections.emptyMap();
            }
        }

        Map<String, BigDecimal> calculateDiscount(BigDecimal totalAmount, Voucher voucher) {
            BigDecimal discountAmount;
            BigDecimal discountPercent = BigDecimal.ZERO;
            String type = voucher.getDiscountType() != null ? voucher.getDiscountType().name().toUpperCase() : "";

            if (type.contains("PERCENT") || type.contains("PHAN_TRAM")) {
                discountAmount = totalAmount.multiply(voucher.getDiscountValue())
                        .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                if (voucher.getMaxDiscountAmount() != null && voucher.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0
                        && discountAmount.compareTo(voucher.getMaxDiscountAmount()) > 0) {
                    discountAmount = voucher.getMaxDiscountAmount();
                }
                discountPercent = voucher.getDiscountValue();
            } else {
                discountAmount = voucher.getDiscountValue() != null ? voucher.getDiscountValue() : BigDecimal.ZERO;
            }

            return Map.of(
                    "finalAmount", totalAmount.subtract(discountAmount).max(BigDecimal.ZERO),
                    "discountPercent", discountPercent
            );
        }
    }
}
