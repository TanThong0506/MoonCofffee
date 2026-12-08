package danang_coffee_api.service.admin;

import danang_coffee_api.dto.response.admin.*;
import danang_coffee_api.entity.*;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.VoucherType;
import danang_coffee_api.repository.CashVoucherRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailItemToppingRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.service.AuditLogService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminInvoiceStatisticService {

    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderDetailItemToppingRepository orderDetailItemToppingRepository;
    private final CashVoucherRepository cashVoucherRepository;
    private final AuditLogService auditLogService;

    @PersistenceContext
    private EntityManager entityManager;

    // --- 1. API TỔNG QUAN (Giữ nguyên Thu/Chi/Thực thu + lọc hóa đơn PAID) ---
    public DashboardSummaryResponse getDashboardSummary(LocalDate startDate, LocalDate endDate) {
        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.atTime(LocalTime.MAX);

        List<OrderDetail> ordersInRange = orderDetailRepository.findPaidOrdersBetweenDesc(start, end);
        BigDecimal periodRev = ordersInRange.stream()
                .map(o -> o.getFinalAmount() != null ? o.getFinalAmount() : BigDecimal.ZERO)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalReceipt = cashVoucherRepository.sumAmountByTypeAndDate(VoucherType.RECEIPT, start, end);
        BigDecimal totalPayment = cashVoucherRepository.sumAmountByTypeAndDate(VoucherType.PAYMENT, start, end);

        if (totalReceipt == null) totalReceipt = BigDecimal.ZERO;
        if (totalPayment == null) totalPayment = BigDecimal.ZERO;

        BigDecimal netRevenue = periodRev.add(totalReceipt).subtract(totalPayment);

        long cashCount = 0;
        long paypalCount = 0;

        for (OrderDetail order : ordersInRange) {
            if (order.getPaymentMethod() != null) {
                String paymentMethod = order.getPaymentMethod().name().toUpperCase();
                if ("CASH".equals(paymentMethod)) {
                    cashCount++;
                } else if ("PAYPAL".equals(paymentMethod)) {
                    paypalCount++;
                }
            }
        }

        List<ProductSalesResponse> topProducts = getTopSellingProductsByDate(startDate, endDate);
        String topName = "Chưa có dữ liệu";
        Long topQty = 0L;
        if (!topProducts.isEmpty()) {
            topName = topProducts.get(0).getProductName();
            topQty = topProducts.get(0).getTotalQuantity();
        }

        List<ToppingSalesResponse> topToppings = getTopSellingToppingsByDate(startDate, endDate);
        String topToppingName = "Chưa có dữ liệu";
        Long topToppingQty = 0L;
        if (!topToppings.isEmpty()) {
            topToppingName = topToppings.get(0).getToppingName();
            topToppingQty = topToppings.get(0).getTotalQuantity();
        }

        return DashboardSummaryResponse.builder()
                .periodRevenue(periodRev)
                .totalOtherIncome(totalReceipt)
                .totalExpense(totalPayment)
                .netRevenue(netRevenue)
                .totalOrders(ordersInRange.size())
                .topSellingProductName(topName)
                .topSellingProductQuantity(topQty)
                .topSellingToppingName(topToppingName)
                .topSellingToppingQuantity(topToppingQty)
                .cashOrders(cashCount)
                .paypalOrders(paypalCount)
                .build();
    }

    // --- 2. API DANH SÁCH HÓA ĐƠN ĐÃ THANH TOÁN THEO THỜI GIAN ---
    public List<InvoiceResponse> getInvoicesByDateRange(LocalDate startDate, LocalDate endDate) {
        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.atTime(LocalTime.MAX);

        return orderDetailRepository.findPaidInvoiceSummariesBetween(start, end)
                .stream()
                .map(p -> InvoiceResponse.builder()
                        .id(p.getId())
                        .orderType(p.getOrderType())
                        .paymentMethod(p.getPaymentMethod())
                        .paymentStatus(p.getPaymentStatus())
                        .startTime(p.getStartTime())
                        .paymentTime(p.getPaymentTime())
                        .totalAmount(p.getTotalAmount())
                        .discountPercent(p.getDiscountPercent())
                        .finalAmount(p.getFinalAmount())
                        .note(p.getNote())
                        .customerName(p.getCustomerName())
                        .customerPhone(p.getCustomerPhone())
                        .tableName(p.getTableName())
                        .cashierName(p.getCashierName())
                        .waiterName(p.getWaiterName())
                        .voucherCode(p.getVoucherCode())
                        .build())
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public ManagerSalesResponse getManagerSales(LocalDate startDate, LocalDate endDate, boolean includeInvoices) {
        var invoices = includeInvoices ? getInvoicesByDateRange(startDate, endDate).stream().map(invoice ->
                new ManagerSalesResponse.InvoiceRow(invoice.getId(), invoice.getOrderType(), invoice.getPaymentMethod(),
                        invoice.getPaymentStatus(), invoiceDate(invoice.getPaymentTime(), invoice.getStartTime()),
                        invoice.getTableName(), invoice.getFinalAmount() != null ? invoice.getFinalAmount() : invoice.getTotalAmount())).toList()
                : List.<ManagerSalesResponse.InvoiceRow>of();
        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.atTime(LocalTime.MAX);
        var productsByDate = dailyProducts(start, end);
        var toppingsByDate = dailyToppings(start, end);
        var datesWithSales = new TreeSet<>(productsByDate.keySet());
        datesWithSales.addAll(toppingsByDate.keySet());
        var days = datesWithSales.stream().map(date -> new ManagerSalesResponse.Day(date,
                productsByDate.getOrDefault(date, List.of()).stream().map(product ->
                        new ManagerSalesResponse.ProductCount(product.getProductId(), product.getComboId(), product.getProductName(),
                                product.getTotalQuantity())).toList(),
                toppingsByDate.getOrDefault(date, List.of()).stream().map(topping ->
                        new ManagerSalesResponse.ToppingCount(topping.getToppingId(), topping.getToppingName(),
                                topping.getTotalQuantity())).toList())).toList();
        return new ManagerSalesResponse(invoices, days);
    }

    @Transactional(readOnly = true)
    public Optional<ManagerSalesResponse.InvoiceDetail> findManagerInvoice(Integer invoiceId, LocalDate startDate, LocalDate endDate) {
        return orderDetailRepository.findInvoiceSummaryById(invoiceId)
                .filter(header -> isPaidInvoice(header.getPaymentStatus()))
                .filter(header -> {
                    var paidAt = invoiceDate(header.getPaymentTime(), header.getStartTime());
                    return paidAt != null && !paidAt.toLocalDate().isBefore(startDate) && !paidAt.toLocalDate().isAfter(endDate);
                })
                .map(header -> {
                    var items = buildInvoiceDetail(invoiceId, header).getItems().stream()
                            .filter(item -> !OrderItemStatus.CANCELLED.name().equals(item.getStatus())
                                    && !OrderItemStatus.IN_CART.name().equals(item.getStatus()))
                            .map(item -> new ManagerSalesResponse.InvoiceItem(item.getId(), item.getProductName(), item.getSizeName(),
                                    item.getQuantity(), item.getPrice(), item.getStatus(), item.getNote(), item.getToppings().stream()
                                            .map(topping -> new ManagerSalesResponse.InvoiceTopping(topping.getId(), topping.getToppingName(),
                                                    topping.getQuantity(), topping.getPrice())).toList())).toList();
                    return new ManagerSalesResponse.InvoiceDetail(header.getId(), header.getOrderType(), header.getPaymentMethod(),
                            header.getPaymentStatus(), header.getPaymentTime(), header.getStartTime(), header.getCustomerName(),
                            header.getTableName(), header.getCashierName(), header.getVoucherCode(), header.getTotalAmount(),
                            header.getFinalAmount(), items);
                });
    }

    private static LocalDateTime invoiceDate(LocalDateTime paymentTime, LocalDateTime startTime) {
        return paymentTime != null ? paymentTime : startTime;
    }

    private static boolean isPaidInvoice(String status) {
        return PaymentStatus.PAID.name().equals(status) || PaymentStatus.PAID_ADVANCE.name().equals(status);
    }

    // --- 3. API XEM CHI TIẾT 1 HÓA ĐƠN (KÈM MÓN, TOPPING & PHA CHẾ) ---
    @Transactional(readOnly = true)
    public InvoiceResponse getInvoiceDetailById(Integer invoiceId) {
        OrderDetailRepository.InvoiceProjection header = orderDetailRepository.findInvoiceSummaryById(invoiceId)
                .filter(invoice -> isPaidInvoice(invoice.getPaymentStatus()))
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn #" + invoiceId));

        return buildInvoiceDetail(invoiceId, header);
    }

    private InvoiceResponse buildInvoiceDetail(Integer invoiceId, OrderDetailRepository.InvoiceProjection header) {
        InvoicePricingSnapshot pricing = orderDetailRepository.findById(invoiceId).map(OrderDetail::getInvoicePricing).orElse(null);
        List<OrderDetailRepository.InvoiceItemProjection> rawItems =
                orderDetailRepository.findInvoiceItemsByOrderId(invoiceId);

        List<Integer> itemIds = rawItems.stream()
                .map(OrderDetailRepository.InvoiceItemProjection::getId)
                .collect(Collectors.toList());

        Map<Integer, List<InvoiceResponse.InvoiceToppingResponse>> toppingsByItemId = new HashMap<>();
        if (!itemIds.isEmpty()) {
            toppingsByItemId = orderDetailItemToppingRepository.findToppingsByItemIds(itemIds)
                    .stream()
                    .collect(Collectors.groupingBy(
                            OrderDetailItemToppingRepository.ItemToppingProjection::getOrderDetailItemId,
                            Collectors.mapping(
                                    t -> InvoiceResponse.InvoiceToppingResponse.builder()
                                            .id(t.getId())
                                            .toppingId(t.getToppingId())
                                            .toppingName(t.getToppingName())
                                            .quantity(t.getQuantity())
                                            .price(t.getPrice())
                                            .build(),
                                    Collectors.toList()
                            )
                    ));
        }

        final Map<Integer, List<InvoiceResponse.InvoiceToppingResponse>> finalToppingsMap = toppingsByItemId;
        List<InvoiceResponse.InvoiceItemResponse> itemResponses = rawItems.stream()
                .map(item -> InvoiceResponse.InvoiceItemResponse.builder()
                        .id(item.getId())
                        .productId(item.getProductId())
                        .comboId(item.getComboId())
                        .productName(item.getProductName())
                        .productImage(item.getProductImage())
                        .sizeName(item.getSizeName())
                        .quantity(item.getQuantity())
                        .price(item.getPrice())
                        .status(item.getStatus())
                        .note(item.getNote())
                        .baristaName(item.getBaristaName())
                        .toppings(finalToppingsMap.getOrDefault(item.getId(), Collections.emptyList()))
                        .build())
                .collect(Collectors.toList());

        return InvoiceResponse.builder()
                .id(header.getId())
                .orderType(header.getOrderType())
                .paymentMethod(header.getPaymentMethod())
                .paymentStatus(header.getPaymentStatus())
                .startTime(header.getStartTime())
                .paymentTime(header.getPaymentTime())
                .totalAmount(header.getTotalAmount())
                .discountPercent(header.getDiscountPercent())
                .finalAmount(header.getFinalAmount())
                .note(header.getNote())
                .customerName(header.getCustomerName())
                .customerPhone(header.getCustomerPhone())
                .tableName(header.getTableName())
                .areaName(header.getAreaName())
                .cashierName(header.getCashierName())
                .waiterName(header.getWaiterName())
                .voucherCode(pricing != null ? pricing.voucherCode() : header.getVoucherCode())
                .cashReceived(header.getCashReceived())
                .cashChange(header.getCashChange())
                .paymentReference(PaymentMethod.PAYPAL.name().equals(header.getPaymentMethod()) ? header.getPaymentReference() : null)
                .pricing(pricing)
                .items(itemResponses)
                .build();
    }

    // --- 3.1 API CẬP NHẬT THÔNG TIN HÓA ĐƠN, BẮT BUỘC GHI AUDIT LOG ---
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public InvoiceResponse updateInvoice(Integer invoiceId, Map<String, Object> payload) {
        // Bắt buộc có lý do để lưu Audit Log
        Object rawReason = payload.get("reason") != null ? payload.get("reason") : payload.get("auditNote");
        String reason = rawReason != null ? String.valueOf(rawReason).trim() : "";
        if (reason.isEmpty()) {
            throw new RuntimeException("Vui lòng nhập lý do chỉnh sửa hóa đơn để lưu nhật ký hệ thống (Audit Log)!");
        }

        if (payload.containsKey("items")) {
            throw new IllegalArgumentException("Không sửa số lượng món trên hóa đơn. Món chưa pha có thể chỉnh ở Hoạt động bàn.");
        }
        OrderDetail order = orderDetailRepository.findById(invoiceId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn #" + invoiceId));
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
        requirePaidInvoice(order);

        // Chụp snapshot dữ liệu cũ trước khi chỉnh sửa
        Map<String, Object> oldSnapshot = buildInvoiceAuditSnapshot(getInvoiceDetailById(invoiceId), null);

        // 1. KHÓA CỨNG TRẠNG THÁI HÓA ĐƠN - Không cho phép thay đổi
        if (payload.containsKey("paymentStatus") && payload.get("paymentStatus") != null) {
            String requestedStatus = String.valueOf(payload.get("paymentStatus")).trim().toUpperCase();
            String currentStatus = order.getPaymentStatus() != null ? order.getPaymentStatus().name() : "";
            if (!requestedStatus.isEmpty() && !requestedStatus.equals(currentStatus)) {
                throw new RuntimeException("Không được phép thay đổi trạng thái thanh toán của hóa đơn!");
            }
        }

        // 2. Cập nhật phương thức thanh toán
        if (payload.containsKey("paymentMethod") && payload.get("paymentMethod") != null) {
            String pm = String.valueOf(payload.get("paymentMethod")).trim().toUpperCase();
            order.setPaymentMethod(PaymentMethod.valueOf(pm));
        }

        // 3. Cập nhật ghi chú hóa đơn
        if (payload.containsKey("note")) {
            order.setNote(payload.get("note") != null ? String.valueOf(payload.get("note")) : null);
        }

        orderDetailRepository.save(order);
        entityManager.flush();

        InvoiceResponse updatedDetail = getInvoiceDetailById(invoiceId);
        Map<String, Object> newSnapshot = buildInvoiceAuditSnapshot(updatedDetail, reason);

        // Ghi Audit Log bắt buộc
        auditLogService.log(
                "UPDATE_INVOICE",
                "order_details",
                invoiceId,
                "đã cập nhật hóa đơn #" + invoiceId + " | Lý do: " + reason,
                oldSnapshot,
                newSnapshot
        );

        return updatedDetail;
    }

    // --- 3.2 API XÓA HÓA ĐƠN (BẮT BUỘC GHI AUDIT LOG KÈM LÝ DO) ---
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void deleteInvoice(Integer invoiceId, String reason) {
        String cleanReason = reason != null ? reason.trim() : "";
        if (cleanReason.isEmpty()) {
            throw new RuntimeException("Vui lòng nhập lý do xóa hóa đơn để lưu nhật ký hệ thống (Audit Log)!");
        }

        OrderDetail order = orderDetailRepository.findById(invoiceId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy hóa đơn #" + invoiceId));
        requireNoPendingPreparation(order);

        // Chụp toàn bộ thông tin hóa đơn trước khi xóa vĩnh viễn
        InvoiceResponse beforeDelete = getInvoiceDetailById(invoiceId);
        Map<String, Object> oldSnapshot = buildInvoiceAuditSnapshot(beforeDelete, cleanReason);

        orderDetailRepository.detachBookingsByOrderId(invoiceId);
        orderDetailRepository.deleteFeedbacksByOrderId(invoiceId);
        orderDetailRepository.deleteToppingsByOrderId(invoiceId);
        orderDetailRepository.deleteItemsByOrderId(invoiceId);
        orderDetailRepository.deleteOrderById(invoiceId);

        // Ghi Audit Log bắt buộc
        auditLogService.log(
                "DELETE_INVOICE",
                "order_details",
                invoiceId,
                "đã xóa hóa đơn #" + invoiceId + " (" + beforeDelete.getFinalAmount() + "đ) | Lý do: " + cleanReason,
                oldSnapshot,
                Map.of("deleted", true, "reason", cleanReason)
        );
    }

    private void requireNoPendingPreparation(OrderDetail order) {
        if (order.getTable() != null) entityManager.refresh(order.getTable(), LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
        requirePaidInvoice(order);
        if (orderDetailItemRepository.findByOrderDetail_Id(order.getId()).stream().anyMatch(item ->
                item.getStatus() == OrderItemStatus.IN_CART || OrderItemStatus.isWaitingToPrepare(item.getStatus())
                        || item.getStatus() == OrderItemStatus.PREPARING)) {
            throw new IllegalStateException("Hóa đơn còn món đang chờ hoặc đang pha chế. Hãy xử lý ở Hoạt động bàn trước.");
        }
    }

    private static void requirePaidInvoice(OrderDetail order) {
        if (!PaymentStatus.isFullyPaid(order.getPaymentStatus())) {
            throw new IllegalStateException("Thao tác này chỉ áp dụng cho hóa đơn đã thanh toán.");
        }
    }

    private Map<String, Object> buildInvoiceAuditSnapshot(InvoiceResponse inv, String reason) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("invoiceId", inv.getId());
        snap.put("tableName", inv.getTableName());
        snap.put("orderType", inv.getOrderType());
        snap.put("customerName", inv.getCustomerName());
        snap.put("paymentMethod", inv.getPaymentMethod());
        snap.put("paymentStatus", inv.getPaymentStatus());
        snap.put("totalAmount", inv.getTotalAmount());
        snap.put("discountPercent", inv.getDiscountPercent());
        snap.put("finalAmount", inv.getFinalAmount());
        snap.put("note", inv.getNote());
        if (reason != null) {
            snap.put("auditReason", reason);
        }

        List<Map<String, Object>> itemSnaps = new ArrayList<>();
        if (inv.getItems() != null) {
            for (InvoiceResponse.InvoiceItemResponse it : inv.getItems()) {
                Map<String, Object> iMap = new LinkedHashMap<>();
                iMap.put("productName", it.getProductName());
                iMap.put("sizeName", it.getSizeName());
                iMap.put("quantity", it.getQuantity());
                iMap.put("price", it.getPrice());
                if (it.getToppings() != null && !it.getToppings().isEmpty()) {
                    iMap.put("toppings", it.getToppings().stream()
                            .map(t -> t.getToppingName() + " x" + t.getQuantity())
                            .collect(Collectors.toList()));
                }
                itemSnaps.add(iMap);
            }
        }
        snap.put("items", itemSnaps);
        return snap;
    }

    private record SoldItem(Integer productId, Integer comboId, String name) {}

    @Transactional(readOnly = true)
    public List<ProductSalesResponse> getTopSellingProductsByDate(LocalDate startDate, LocalDate endDate) {
        Map<SoldItem, ProductSalesResponse> totals = new HashMap<>();
        for (var sale : orderDetailItemRepository.getDailyProductSales(startDate.atStartOfDay(), endDate.atTime(LocalTime.MAX))) {
            var key = new SoldItem(sale.getProductId(), sale.getComboId(), sale.getProductName());
            totals.merge(key, new ProductSalesResponse(key.productId(), key.comboId(), key.name(),
                    sale.getTotalQuantity(), sale.getTotalRevenue()), (first, next) ->
                    new ProductSalesResponse(key.productId(), key.comboId(), key.name(),
                            first.getTotalQuantity() + next.getTotalQuantity(),
                            first.getTotalRevenue().add(next.getTotalRevenue())));
        }
        return totals.values().stream().sorted(Comparator.comparing(ProductSalesResponse::getTotalQuantity)
                .reversed().thenComparing(ProductSalesResponse::getProductName)).toList();
    }

    @Transactional(readOnly = true)
    public List<ToppingSalesResponse> getTopSellingToppingsByDate(LocalDate startDate, LocalDate endDate) {
        Map<Integer, ToppingSalesResponse> totals = new HashMap<>();
        for (var sale : orderDetailItemToppingRepository.getDailyToppingSales(startDate.atStartOfDay(), endDate.atTime(LocalTime.MAX))) {
            var current = totals.computeIfAbsent(sale.getToppingId(), id -> ToppingSalesResponse.builder()
                    .toppingId(id).totalQuantity(0L).totalRevenue(BigDecimal.ZERO).build());
            current.setToppingName(sale.getToppingName());
            current.setTotalQuantity(current.getTotalQuantity() + sale.getTotalQuantity());
            current.setTotalRevenue(current.getTotalRevenue().add(sale.getTotalRevenue()));
        }
        return totals.values().stream().sorted(Comparator.comparing(ToppingSalesResponse::getTotalQuantity)
                .reversed().thenComparing(ToppingSalesResponse::getTotalRevenue, Comparator.reverseOrder())
                .thenComparing(ToppingSalesResponse::getToppingName)).toList();
    }

    @Transactional(readOnly = true)
    public List<RevenueDayResponse> getRevenueChartData(LocalDate startDate, LocalDate endDate) {
        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.atTime(LocalTime.MAX);
        Map<LocalDate, BigDecimal> revenueByDate = new HashMap<>();
        for (OrderDetail order : orderDetailRepository.findPaidOrdersBetweenAsc(start, end)) {
            LocalDateTime saleTime = order.getPaymentTime() != null ? order.getPaymentTime() : order.getStartTime();
            if (order.getFinalAmount() != null) {
                revenueByDate.merge(saleTime.toLocalDate(), order.getFinalAmount(), BigDecimal::add);
            }
        }
        Map<LocalDate, List<RevenueDayResponse.DrinkSold>> productsByDate = dailyProducts(start, end);
        Map<LocalDate, List<ToppingSalesResponse>> toppingsByDate = dailyToppings(start, end);

        return startDate.datesUntil(endDate.plusDays(1)).map(date -> RevenueDayResponse.builder()
                .date(date)
                .totalRevenue(revenueByDate.getOrDefault(date, BigDecimal.ZERO))
                .drinksSold(productsByDate.getOrDefault(date, List.of()))
                .toppingsSold(toppingsByDate.getOrDefault(date, List.of()))
                .build()).toList();
    }

    private Map<LocalDate, List<RevenueDayResponse.DrinkSold>> dailyProducts(LocalDateTime start, LocalDateTime end) {
        return orderDetailItemRepository.getDailyProductSales(start, end).stream()
                .collect(Collectors.groupingBy(row -> LocalDate.parse(row.getSaleDate()),
                        Collectors.mapping(row -> RevenueDayResponse.DrinkSold.builder()
                                .productId(row.getProductId()).comboId(row.getComboId())
                                .productName(row.getProductName()).totalQuantity(row.getTotalQuantity()).build(),
                                Collectors.toList())));
    }

    private Map<LocalDate, List<ToppingSalesResponse>> dailyToppings(LocalDateTime start, LocalDateTime end) {
        return orderDetailItemToppingRepository.getDailyToppingSales(start, end).stream()
                .collect(Collectors.groupingBy(row -> LocalDate.parse(row.getSaleDate()),
                        Collectors.mapping(row -> ToppingSalesResponse.builder()
                                .toppingId(row.getToppingId()).toppingName(row.getToppingName())
                                .totalQuantity(row.getTotalQuantity()).totalRevenue(row.getTotalRevenue()).build(),
                                Collectors.toList())));
    }
}
