package danang_coffee_api.service.staff.StaffAttendance;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import org.springframework.stereotype.Service;

import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.OrderTableItemTopping;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemToppingRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.UserRepository;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class WaiterService {

    private final WaiterTableService tableService;
    private final WaiterServingService servingService;
    private final WaiterBookingService bookingService;

    public void syncBookingTableReservations() {
        bookingService.syncBookingTableReservations();
    }

    public Map<String, List<TableMapResponse>> getTableMapWithOrders(Long waiterId) {
        return tableService.getTableMapWithOrders(waiterId);
    }

    public Map<String, Object> getTableDetail(Integer tableId, Long waiterId) {
        return tableService.getTableDetail(tableId, waiterId);
    }

    public void confirmItemServed(Integer itemId, Long waiterId) {
        servingService.confirmItemServed(itemId, waiterId);
    }

    public void confirmItemServed(Integer itemId, String source, Long waiterId) {
        servingService.confirmItemServed(itemId, source, waiterId);
    }

    public String releaseTable(Integer tableId, Long waiterId) {
        return tableService.releaseTable(tableId, waiterId);
    }

    public List<TableMapResponse.BookingSummaryResponse> getTodayAndUpcomingBookings(Long waiterId) {
        return bookingService.getTodayAndUpcomingBookings(waiterId);
    }

    public String checkInBookingByTable(Integer tableId, Long waiterId) {
        return bookingService.checkInBookingByTable(tableId, waiterId);
    }

    public String confirmBookingArrival(Integer bookingId, Long waiterId) {
        return bookingService.confirmBookingArrival(bookingId, waiterId);
    }

    public String confirmGroupArrival(Integer bookingId, Long waiterId) {
        return bookingService.confirmGroupArrival(bookingId, waiterId);
    }

    public String confirmBookingArrival(Integer bookingId, Integer overrideTableId, Long waiterId) {
        return bookingService.confirmBookingArrival(bookingId, overrideTableId, waiterId);
    }

    public String transferTable(Integer fromTableId, Integer toTableId, Long waiterId) {
        return tableService.transferTable(fromTableId, toTableId, waiterId);
    }
}

// Internal shared helpers; no extra Java file is required.
@Service
@RequiredArgsConstructor
class WaiterSupport {

    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemToppingRepository orderTableItemToppingRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final UserRepository userRepository;
    private final AttendanceRepository attendanceRepository;
    private static final Pattern COMBO_DONE_PATTERN = Pattern.compile("\\[CB_DONE:[0-9,]*\\]");
    private static final Set<String> MANAGEMENT_ROLES = Set.of(
            "ADMIN", "MANAGER", "OWNER"
    );

    User checkWaiterAttendance(Long waiterId) {
        if (waiterId == null) {
            throw new RuntimeException("Thiếu thông tin người thao tác (waiterId)!");
        }

        User staff = userRepository.findById(waiterId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài khoản (ID: " + waiterId + ")!"));

        String rawRole = (staff.getRole() != null && staff.getRole().getRoleName() != null)
                ? staff.getRole().getRoleName().trim().toUpperCase()
                : "";
        String normalizedRole = rawRole.startsWith("ROLE_") ? rawRole.substring(5) : rawRole;

        if (MANAGEMENT_ROLES.contains(normalizedRole)) {
            return staff;
        }

        boolean isWorking = attendanceRepository.existsByUserIdAndCheckOutIsNull(waiterId);
        if (!isWorking) {
            throw new RuntimeException("Bạn chưa chấm công vào ca! Vui lòng chấm công trước khi thao tác hệ thống.");
        }
        return staff;
    }

    List<OrderDetail> fetchSessionOrderDetails(CoffeeTable table) {
        LocalDateTime effectiveStart = table.getSessionStartTime();

        if (effectiveStart == null) {
            Optional<OrderTable> activeOrderTableOpt = orderTableRepository.findFirstByTableIdOrderByIdDesc(table.getId());
            Optional<OrderDetail> latestDetailOpt = orderDetailRepository.findFirstByTableIdOrderByIdDesc(table.getId());
            Optional<OrderDetail> unpaidDetailOpt = orderDetailRepository
                    .findFirstByTableIdAndPaymentStatusNotOrderByStartTimeDesc(table.getId(), PaymentStatus.PAID);

            List<LocalDateTime> candidates = new ArrayList<>();
            activeOrderTableOpt.map(OrderTable::getStartTime).ifPresent(candidates::add);
            latestDetailOpt.map(OrderDetail::getStartTime).ifPresent(candidates::add);
            unpaidDetailOpt.map(OrderDetail::getStartTime).ifPresent(candidates::add);

            effectiveStart = candidates.stream()
                    .min(LocalDateTime::compareTo)
                    .map(t -> t.minusSeconds(5))
                    .orElse(null);
        }

        if (effectiveStart != null) {
            return orderDetailRepository.findByTableIdAndStartTimeGreaterThanEqualOrderByStartTimeDesc(
                    table.getId(),
                    effectiveStart
            ).stream().filter(order -> order.getOrderType() != danang_coffee_api.enums.OrderType.BOOKING).toList();
        }

        return new ArrayList<>();
    }

    String stripComboDoneTag(String note) {
        if (note == null || note.isBlank()) {
            return null;
        }
        String cleaned = COMBO_DONE_PATTERN.matcher(note).replaceAll("").trim();
        return cleaned.isEmpty() ? null : cleaned;
    }

    String resolveItemDisplayName(Product product, Combo combo) {
        if (combo != null) {
            return combo.getName();
        }
        if (product != null) {
            return product.getName();
        }
        return "Sản phẩm";
    }

    String resolveItemSizeName(String sizeName, Combo combo) {
        if (sizeName != null && !sizeName.isBlank()) {
            return sizeName;
        }
        return combo != null ? "Combo" : "Tiêu chuẩn";
    }

    String resolveStaffName(User staff) {
        if (staff == null) return null;
        return (staff.getFullName() != null && !staff.getFullName().isBlank())
                ? staff.getFullName()
                : staff.getEmail();
    }

    boolean isUnservedStatus(OrderItemStatus status) {
        return OrderItemStatus.isWaitingToPrepare(status)
                || status == OrderItemStatus.PREPARING
                || status == OrderItemStatus.COMPLETED;
    }

    Map<String, BigDecimal> calculateTotals(OrderTable order, List<OrderTableItem> items) {
        BigDecimal total = BigDecimal.ZERO;
        BigDecimal voucherEligibleTotal = BigDecimal.ZERO;
        Voucher voucher = order.getVoucher();

        List<Integer> itemIds = items.stream()
                .map(OrderTableItem::getId)
                .filter(Objects::nonNull)
                .collect(Collectors.toList());

        Map<Integer, List<OrderTableItemTopping>> toppingMap = itemIds.isEmpty()
                ? Collections.emptyMap()
                : orderTableItemToppingRepository.findByOrderTableItem_IdIn(itemIds)
                        .stream()
                        .collect(Collectors.groupingBy(t -> t.getOrderTableItem().getId()));

        for (OrderTableItem item : items) {
            if (item.getStatus() != OrderItemStatus.CANCELLED && item.getStatus() != OrderItemStatus.IN_CART) {
                BigDecimal price = item.getCurrentPrice() != null ? item.getCurrentPrice() : BigDecimal.ZERO;
                int qty = item.getQuantity() != null ? item.getQuantity() : 0;

                BigDecimal topUnitSum = toppingMap.getOrDefault(item.getId(), Collections.emptyList())
                        .stream()
                        .map(t -> t.getPrice().multiply(BigDecimal.valueOf(t.getQuantity())))
                        .reduce(BigDecimal.ZERO, BigDecimal::add);

                BigDecimal lineTotal = price.add(topUnitSum).multiply(BigDecimal.valueOf(qty));
                total = total.add(lineTotal);

                if (Voucher.appliesTo(voucher, item.getProduct(), item.getCombo())) {
                    voucherEligibleTotal = voucherEligibleTotal.add(lineTotal);
                }
            }
        }

        BigDecimal finalAmount = total;
        BigDecimal discountPercent = BigDecimal.ZERO;

        if (voucher != null && voucherEligibleTotal.compareTo(BigDecimal.ZERO) > 0) {
            if (voucher.getMinOrderAmount() == null || voucherEligibleTotal.compareTo(voucher.getMinOrderAmount()) >= 0) {
                BigDecimal discountAmount;
                if (voucher.getDiscountType() != null && voucher.getDiscountType().name().startsWith("PERCENT")) {
                    discountAmount = voucherEligibleTotal.multiply(voucher.getDiscountValue())
                            .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                    if (voucher.getMaxDiscountAmount() != null && voucher.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0
                            && discountAmount.compareTo(voucher.getMaxDiscountAmount()) > 0) {
                        discountAmount = voucher.getMaxDiscountAmount();
                    }
                    discountPercent = voucher.getDiscountValue();
                } else {
                    discountAmount = voucher.getDiscountValue() != null ? voucher.getDiscountValue() : BigDecimal.ZERO;
                    if (discountAmount.compareTo(voucherEligibleTotal) > 0) {
                        discountAmount = voucherEligibleTotal;
                    }
                }
                finalAmount = total.subtract(discountAmount.max(BigDecimal.ZERO).min(voucherEligibleTotal)).max(BigDecimal.ZERO);
            }
        }

        return Map.of(
                "original", total,
                "final", finalAmount,
                "discountPercent", discountPercent,
                "eligible", voucherEligibleTotal
        );
    }
}
