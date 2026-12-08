package danang_coffee_api.service.public_api;

import danang_coffee_api.service.VoucherLineTotals;

import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.dto.request.customer.CartItemRequest;
import danang_coffee_api.dto.request.customer.PlaceOrderRequest;
import danang_coffee_api.dto.response.auth.UserProfileResponse;
import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.service.MembershipService;
import danang_coffee_api.dto.response.customer.CustomerComboResponse;
import danang_coffee_api.dto.response.customer.CustomerOrderItemResponse;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderDetailItemTopping;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.OrderTableItemTopping;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.ProductSize;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.VoucherScope;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.ComboRepository;
import danang_coffee_api.repository.FeedbackRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.repository.VoucherRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Random;
import java.util.stream.Collectors;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class PublicOrderSupport {
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    private final BookingRepository bookingRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    private final FeedbackRepository feedbackRepository;
    private final ComboRepository comboRepository;
    private final VoucherRepository voucherRepository;
    private final MembershipService membership;
    private final danang_coffee_api.service.ProductStockService stock;

    @Transactional(readOnly = true)
    public List<CustomerComboResponse> getActiveCombosForMenu() {
        LocalDateTime now = LocalDateTime.now();
        var combos = comboRepository.findAllActiveWithItems().stream()
                .filter(c -> stock.isComboDisplayed(c, now)).toList();
        var available = stock.availableComboProducts(combos);
        return combos.stream()
                .map(combo -> {
                    List<CustomerComboResponse.CustomerComboItemResponse> itemDtos = combo.getItems().stream()
                            .map(ci -> {
                                Product p = ci.getProduct();
                                int qty = ci.getQuantity() != null ? ci.getQuantity() : 1;
                                return CustomerComboResponse.CustomerComboItemResponse.builder()
                                        .id(ci.getId())
                                        .productId(p != null ? p.getId() : null)
                                        .productName(p != null ? p.getName() : "Sản phẩm")
                                        .imageUrl(p != null ? p.getImageUrl() : null)
                                        .sizeName(ci.getSizeName())
                                        .quantity(qty)
                                        .availableQuantity(p == null ? 0 : available.getOrDefault(p.getId(), 0))
                                        .build();
                            })
                            .collect(Collectors.toList());

                    BigDecimal orig = combo.getOriginalPrice() != null ? combo.getOriginalPrice() : BigDecimal.ZERO;
                    BigDecimal sale = combo.getComboPrice() != null ? combo.getComboPrice() : BigDecimal.ZERO;
                    BigDecimal saved = orig.subtract(sale).max(BigDecimal.ZERO);
                    int percent = (orig.compareTo(BigDecimal.ZERO) > 0 && saved.compareTo(BigDecimal.ZERO) > 0)
                            ? saved.multiply(BigDecimal.valueOf(100)).divide(orig, 0, RoundingMode.HALF_UP).intValue()
                            : 0;

                    int availableQuantity = stock.availableCombos(combo, available);
                    return CustomerComboResponse.builder()
                            .id(combo.getId())
                            .name(combo.getName())
                            .description(combo.getDescription())
                            .imageUrl(combo.getImageUrl())
                            .originalPrice(orig)
                            .comboPrice(sale)
                            .savedAmount(saved)
                            .discountPercent(percent)
                            .allowVoucher(Boolean.TRUE.equals(combo.getAllowVoucher()))
                            .isAvailable(availableQuantity > 0)
                            .availableQuantity(availableQuantity)
                            .items(itemDtos)
                            .build();
                })
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public List<TableOrderService.AvailableToppingItem> getAvailableToppingsByProduct(Integer productId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sản phẩm ID: " + productId));
        if (product.getDeletedAt() != null || !Boolean.TRUE.equals(product.getIsAvailable())
                || Boolean.FALSE.equals(product.getIsVisible())) {
            return List.of();
        }
        return getAvailableToppingsFor(product);
    }

    List<TableOrderService.AvailableToppingItem> getAvailableToppingsFor(Product product) {
        List<Topping> validToppings = new ArrayList<>();
        if (product.getToppings() != null) {
            for (Topping t : product.getToppings()) {
                if (isAvailableTopping(t)) {
                    validToppings.add(t);
                }
            }
        }

        validToppings.sort((a, b) -> {
            BigDecimal p1 = a.getPrice() != null ? a.getPrice() : BigDecimal.ZERO;
            BigDecimal p2 = b.getPrice() != null ? b.getPrice() : BigDecimal.ZERO;
            int cmp = p1.compareTo(p2);
            if (cmp != 0) return cmp;
            Integer id1 = a.getId() != null ? a.getId() : 0;
            Integer id2 = b.getId() != null ? b.getId() : 0;
            return id1.compareTo(id2);
        });

        List<TableOrderService.AvailableToppingItem> result = new ArrayList<>();
        for (Topping t : validToppings) {
            result.add(new TableOrderService.AvailableToppingItem(
                    t.getId(),
                    t.getName(),
                    t.getPrice(),
                    t.getImageUrl(),
                    t.getIsAvailable()
            ));
        }
        return result;
    }

    private static boolean isAvailableTopping(Topping topping) {
        return topping != null && topping.getDeletedAt() == null
                && Boolean.TRUE.equals(topping.getIsVisible()) && Boolean.TRUE.equals(topping.getIsAvailable());
    }

    public static void requireAvailableTopping(Product product, Topping topping) {
        if (isAvailableTopping(topping) && product.getToppings() != null
                && product.getToppings().stream().anyMatch(assigned ->
                        assigned != null && Objects.equals(assigned.getId(), topping.getId()))) {
            return;
        }
        throw new IllegalArgumentException("Topping “" + topping.getName() + "” không còn khả dụng cho món “"
                + product.getName() + "”. Vui lòng chọn lại topping.");
    }

    List<OrderDetail> findCurrentUnpaidBills(CoffeeTable table) {
        if (table == null || table.getStatus() == TableStatus.EMPTY || table.getStatus() == TableStatus.RESERVED
                || table.getStatus() == TableStatus.OUT_OF_SERVICE) return List.of();
        LocalDateTime start = table.getSessionStartTime();
        return entityManager.createQuery("SELECT o FROM OrderDetail o WHERE o.table.id = :id "
                + "AND o.paymentStatus = :unpaid AND NOT EXISTS (SELECT b.id FROM Booking b "
                + "WHERE b.orderDetail = o AND b.status <> :checkedIn) "
                + "AND (o.startTime >= :start OR EXISTS (SELECT b.id FROM Booking b "
                + "WHERE b.orderDetail = o AND b.status = :checkedIn)) ORDER BY o.id ASC", OrderDetail.class)
                .setParameter("id", table.getId()).setParameter("unpaid", PaymentStatus.UNPAID)
                .setParameter("checkedIn", danang_coffee_api.enums.BookingStatus.COMPLETED)
                .setParameter("start", start != null ? start.minusSeconds(5) : LocalDateTime.of(1970, 1, 1, 0, 0))
                .getResultList();
    }

    void safeDeleteUnpaidDraftOrder(OrderDetail unpaidOrder) {
        if (unpaidOrder != null && unpaidOrder.getPaypalOrderId() != null)
            throw new IllegalStateException("Không được xóa hóa đơn có giao dịch PayPal đang chờ!");
        if (unpaidOrder == null || unpaidOrder.getPaymentStatus() == PaymentStatus.PAID) {
            return;
        }
        Integer draftId = unpaidOrder.getId();

        // Tháo liên kết từ Booking (nếu là đơn đặt bàn trước đã check-in) để tránh lỗi FK
        bookingRepository.findByOrderDetailId(draftId).ifPresent(b -> {
            b.setOrderDetail(null);
            bookingRepository.save(b);
            bookingRepository.flush();
        });

        feedbackRepository.deleteByOrderDetailId(draftId);

        List<OrderDetailItem> draftItems = orderDetailItemRepository.findByOrderDetail_Id(draftId);
        if (!draftItems.isEmpty()) {
            orderDetailItemRepository.deleteAll(draftItems);
            orderDetailItemRepository.flush();
        }

        orderDetailRepository.deleteById(draftId);
        orderDetailRepository.flush();
    }

    @Transactional(readOnly = true)
    public List<UserProfileResponse> searchCustomers(String keyword) {
        if (keyword == null || keyword.trim().isEmpty()) {
            return new ArrayList<>();
        }

        List<User> users = userRepository.searchCustomers(keyword.trim());

        var configuredRanks = users.isEmpty() ? List.<danang_coffee_api.entity.MembershipRank>of() : membership.ranks();
        return users.stream().map(u -> UserProfileResponse.builder()
                .id(u.getId())
                .fullName(u.getFullName())
                .phone(u.getPhone())
                .email(u.getEmail())
                .avatar(u.getAvatar())
                .roleName(u.getRole() != null ? u.getRole().getRoleName() : "CUSTOMER")
                .membershipRank(membership.rankFor(u.getTotalSpent(), configuredRanks))
                .loyaltyPoints(MembershipService.points(u.getTotalSpent()))
                .build()).collect(Collectors.toList());
    }

    public void validateVoucherEligibilityForCustomer(Voucher voucher, User customer) {
        validateVoucherEligibilityForCustomer(voucher, customer, () -> customerMembershipRank(customer));
    }

    private void validateVoucherEligibilityForCustomer(Voucher voucher, User customer,
                                                       java.util.function.Supplier<String> customerRank) {
        var targetRanks = voucher.applicableRanks();
        if (customer == null || !isCustomerRole(customer)) {
            if (!Boolean.TRUE.equals(voucher.getAllowGuest())
                    || voucher.getVoucherScope() == VoucherScope.FIRST_REGISTER
                    || !targetRanks.isEmpty()) {
                throw new IllegalArgumentException("Mã này chỉ áp dụng cho khách hàng đã đăng ký.");
            }
            return;
        }
        if (voucher.isGuestOnly()) {
            throw new IllegalArgumentException("Mã này chỉ áp dụng cho khách vãng lai.");
        }
        if (voucher.getVoucherScope() == VoucherScope.FIRST_REGISTER
                && customer.getTotalSpent() != null
                && customer.getTotalSpent().compareTo(BigDecimal.ZERO) > 0) {
            throw new IllegalArgumentException("Mã này chỉ dành cho đơn hàng đầu tiên sau khi đăng ký.");
        }

        if (!targetRanks.isEmpty()) {
            String actualRank = customerRank.get();
            if (targetRanks.stream().noneMatch(rank -> rank.equalsIgnoreCase(actualRank))) {
                String ranks = targetRanks.stream().sorted().collect(Collectors.joining(", "));
                throw new IllegalArgumentException("Mã này chỉ dành cho thành viên hạng " + ranks + ".");
            }
        }
    }

    boolean isVoucherEligibleForCustomer(Voucher voucher, User customer) {
        return isVoucherEligibleForCustomer(voucher, customer, () -> customerMembershipRank(customer));
    }

    private boolean isVoucherEligibleForCustomer(Voucher voucher, User customer,
                                                 java.util.function.Supplier<String> customerRank) {
        try {
            validateVoucherEligibilityForCustomer(voucher, customer, customerRank);
            return true;
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    @Transactional(readOnly = true)
    public List<AvailableVoucherResponse> getEligibleVouchers(User customer, BigDecimal eligibleTotal) {
        if (eligibleTotal != null && eligibleTotal.signum() <= 0) return List.of();
        return getEligibleVouchersForOrder(customer, eligibleTotal == null ? null : voucher -> eligibleTotal);
    }

    @Transactional(readOnly = true)
    public List<AvailableVoucherResponse> getEligibleVouchersForOrder(User customer,
            java.util.function.Function<Voucher, BigDecimal> eligibleAmount) {
        String rank = customerMembershipRank(customer);
        LocalDateTime now = LocalDateTime.now();
        var eligible = voucherRepository.findVisibleVouchers(now).stream()
                .filter(v -> v.getVoucherScope() != VoucherScope.SPECIFIC_PRODUCT || !v.getProductIds().isEmpty())
                .filter(v -> isVoucherEligibleForCustomer(v, customer, () -> rank))
                .filter(v -> {
                    if (eligibleAmount == null) return true;
                    BigDecimal amount = eligibleAmount.apply(v);
                    return amount.signum() > 0 && (v.getMinOrderAmount() == null
                            || amount.compareTo(v.getMinOrderAmount()) >= 0);
                })
                .toList();
        var held = heldVoucherUses(eligible.stream().filter(v -> v.getUsageLimit() != null).map(Voucher::getId).toList());
        return eligible.stream()
                .map(v -> AvailableVoucherResponse.builder()
                        .id(v.getId()).code(v.getCode()).description(v.getDescription())
                        .discountType(v.getDiscountType() != null ? v.getDiscountType().name() : null)
                        .discountValue(v.getDiscountValue()).minOrderAmount(v.getMinOrderAmount())
                        .maxDiscountAmount(v.getMaxDiscountAmount()).targetRank(v.getTargetRank())
                        .targetRanks(java.util.Set.copyOf(v.applicableRanks()))
                        .voucherScope(v.getVoucherScope() != null ? v.getVoucherScope().name() : null)
                        .productIds(java.util.Set.copyOf(v.getProductIds()))
                        .allowGuest(Boolean.TRUE.equals(v.getAllowGuest()))
                        .expired(v.getEndDate() != null && now.isAfter(v.getEndDate()))
                        .remainingUses(remainingVoucherUses(v, held.getOrDefault(v.getId(), 0L))).build())
                .toList();
    }

    public Map<Integer, Long> heldVoucherUses(java.util.Collection<Integer> voucherIds) {
        if (voucherIds.isEmpty()) return Collections.emptyMap();
        return voucherRepository.findHeldUses(voucherIds).stream()
                .collect(Collectors.toMap(VoucherRepository.HeldUse::getVoucherId, VoucherRepository.HeldUse::getUses));
    }

    public Integer remainingVoucherUses(Voucher voucher, long held) {
        if (voucher.getUsageLimit() == null) return null;
        int used = voucher.getUsedCount() == null ? 0 : voucher.getUsedCount();
        return (int) Math.max(0, voucher.getUsageLimit() - (long) used - held);
    }

    // The enclosing order transaction uses READ_COMMITTED and persists the association
    // before releasing the voucher lock. Paid bills move from held uses to usedCount.
    public void requireVoucherSlot(Voucher voucher, Voucher current) {
        entityManager.refresh(voucher, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        LocalDateTime now = LocalDateTime.now();
        if (Boolean.FALSE.equals(voucher.getIsActive())) throw new IllegalArgumentException("Mã ưu đãi này đã ngừng áp dụng.");
        if (voucher.getStartDate() != null && now.isBefore(voucher.getStartDate()))
            throw new IllegalArgumentException("Mã ưu đãi này chưa đến thời gian áp dụng.");
        if (voucher.getEndDate() != null && now.isAfter(voucher.getEndDate()))
            throw new IllegalArgumentException("Mã ưu đãi này đã hết hạn.");
        if (voucher.getUsageLimit() == null || (current != null && Objects.equals(current.getId(), voucher.getId()))) return;
        long held = heldVoucherUses(List.of(voucher.getId())).getOrDefault(voucher.getId(), 0L);
        if (remainingVoucherUses(voucher, held) == 0) {
            throw new IllegalArgumentException("Hết ưu đãi. Voucher đã hết lượt có thể áp dụng.");
        }
    }

    OrderDetail syncOrderDetailFromOrderTable(CoffeeTable table, OrderTable activeOrder, OrderDetail existingDraft, PaymentMethod method) {
        List<OrderTableItem> tableItems = orderTableItemRepository.findByOrderTable_Id(activeOrder.getId());
        if (tableItems.stream().noneMatch(item -> item.getStatus() != OrderItemStatus.CANCELLED && item.getStatus() != OrderItemStatus.IN_CART)) {
            throw new IllegalStateException("Đơn đã hết món cần thanh toán. Bạn có thể chọn món khác.");
        }
        Map<String, BigDecimal> totals = calculateTotals(activeOrder);

        OrderDetail targetOrder = existingDraft;
        if (targetOrder == null) {
            targetOrder = OrderDetail.builder()
                    .orderType(activeOrder.getOrderType() != null ? activeOrder.getOrderType() : OrderType.DINE_IN)
                    .table(table)
                    .customer(activeOrder.getCustomer())
                    .waiter(activeOrder.getServer())
                    .voucher(activeOrder.getVoucher())
                    .discountPercent(totals.get("discountPercent"))
                    .totalAmount(totals.get("original"))
                    .finalAmount(totals.get("final"))
                    .paymentMethod(method)
                    .paymentStatus(PaymentStatus.UNPAID)
                    .startTime(activeOrder.getStartTime() != null ? activeOrder.getStartTime() : LocalDateTime.now())
                    .build();
        } else {
            targetOrder.setCustomer(activeOrder.getCustomer());
            targetOrder.setWaiter(activeOrder.getServer());
            targetOrder.setVoucher(activeOrder.getVoucher());
            targetOrder.setDiscountPercent(totals.get("discountPercent"));
            targetOrder.setTotalAmount(totals.get("original"));
            targetOrder.setFinalAmount(totals.get("final"));
            targetOrder.setPaymentMethod(method);

            List<OrderDetailItem> oldItems = orderDetailItemRepository.findByOrderDetail_Id(targetOrder.getId());
            if (!oldItems.isEmpty()) {
                orderDetailItemRepository.deleteAll(oldItems);
            }
        }

        targetOrder = orderDetailRepository.save(targetOrder);

        List<OrderDetailItem> detailItems = new ArrayList<>();
        for (OrderTableItem tItem : tableItems) {
            OrderDetailItem dItem = OrderDetailItem.builder()
                    .orderDetail(targetOrder)
                    .product(tItem.getProduct())
                    .combo(tItem.getCombo())
                    .sizeName(tItem.getSizeName())
                    .quantity(tItem.getQuantity())
                    .price(tItem.getCurrentPrice())
                    .note(tItem.getNote())
                    .status(tItem.getStatus())
                    .barista(tItem.getBarista())
                    .preparationStartTime(tItem.getPreparationStartTime())
                    .build();

            if (tItem.getToppings() != null && !tItem.getToppings().isEmpty()) {
                List<OrderDetailItemTopping> copiedToppings = new ArrayList<>();
                for (OrderTableItemTopping tTop : tItem.getToppings()) {
                    OrderDetailItemTopping dTop = new OrderDetailItemTopping();
                    dTop.setOrderDetailItem(dItem);
                    dTop.setTopping(tTop.getTopping());
                    dTop.setToppingName(tTop.getToppingName());
                    dTop.setPrice(tTop.getPrice());
                    dTop.setQuantity(tTop.getQuantity() != null ? tTop.getQuantity() : 1);
                    copiedToppings.add(dTop);
                }
                dItem.setToppings(copiedToppings);
            }

            detailItems.add(dItem);
        }
        orderDetailItemRepository.saveAll(detailItems);

        return targetOrder;
    }

    OrderTable restoreOrderTableFromUnpaidDetail(CoffeeTable table, OrderDetail unpaidOrder) {
        OrderTable restoredOrder = new OrderTable();
        restoredOrder.setTable(table);
        restoredOrder.setCustomer(unpaidOrder.getCustomer());
        restoredOrder.setServer(unpaidOrder.getWaiter());
        restoredOrder.setOrderType(OrderType.DINE_IN);
        restoredOrder.setStartTime(unpaidOrder.getStartTime() != null ? unpaidOrder.getStartTime() : LocalDateTime.now());
        restoredOrder.setVoucher(unpaidOrder.getVoucher());
        restoredOrder = orderTableRepository.save(restoredOrder);

        List<OrderDetailItem> detailItems = orderDetailItemRepository.findByOrderDetail_Id(unpaidOrder.getId());
        List<OrderTableItem> restoredItems = new ArrayList<>();
        for (OrderDetailItem dItem : detailItems) {
            OrderTableItem tItem = new OrderTableItem();
            tItem.setOrderTable(restoredOrder);
            tItem.setProduct(dItem.getProduct());
            tItem.setCombo(dItem.getCombo());
            tItem.setSizeName(dItem.getSizeName());
            tItem.setQuantity(dItem.getQuantity());
            tItem.setCurrentPrice(dItem.getPrice());
            tItem.setNote(dItem.getNote());
            tItem.setStatus(dItem.getStatus());
            tItem.setBarista(dItem.getBarista());
            tItem.setPreparationStartTime(dItem.getPreparationStartTime());

            if (dItem.getToppings() != null && !dItem.getToppings().isEmpty()) {
                List<OrderTableItemTopping> restoredToppings = new ArrayList<>();
                for (OrderDetailItemTopping dTop : dItem.getToppings()) {
                    OrderTableItemTopping tTop = new OrderTableItemTopping();
                    tTop.setOrderTableItem(tItem);
                    tTop.setTopping(dTop.getTopping());
                    tTop.setToppingName(dTop.getToppingName());
                    tTop.setPrice(dTop.getPrice());
                    tTop.setQuantity(dTop.getQuantity() != null ? dTop.getQuantity() : 1);
                    restoredToppings.add(tTop);
                }
                tItem.setToppings(restoredToppings);
            }

            restoredItems.add(tItem);
        }
        orderTableItemRepository.saveAll(restoredItems);
        return restoredOrder;
    }

    User resolveCustomer(User loggedInUser, PlaceOrderRequest request) {
        if (loggedInUser == null || isCustomerRole(loggedInUser)) return loggedInUser;
        if (request == null) return null;

        if (request.getCustomerEmail() != null && !request.getCustomerEmail().isBlank()) {
            return userRepository.findByEmail(request.getCustomerEmail().trim()).filter(this::isCustomerRole).orElse(null);
        }
        if (request.getCustomerPhone() != null && !request.getCustomerPhone().isBlank()) {
            return userRepository.findByPhone(request.getCustomerPhone().trim()).filter(this::isCustomerRole).orElse(null);
        }
        return null;
    }

    User resolveStaffServer(User loggedInUser) {
        if (loggedInUser == null || loggedInUser.getRole() == null || loggedInUser.getRole().getRoleName() == null) return null;
        String role = loggedInUser.getRole().getRoleName().trim().toUpperCase(java.util.Locale.ROOT).replaceFirst("^ROLE_", "");
        return switch (role) {
            case "STAFF", "ADMIN", "OWNER", "CASHIER", "WAITER", "BARISTA", "MANAGER" -> loggedInUser;
            default -> null;
        };
    }

    boolean isCustomerRole(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) return false;
        String role = user.getRole().getRoleName().trim().toUpperCase(java.util.Locale.ROOT);
        return "CUSTOMER".equals(role) || "ROLE_CUSTOMER".equals(role) || "USER".equals(role);
    }

    public String customerMembershipRank(User user) {
        return isCustomerRole(user) ? membership.rankFor(user) : null;
    }

    BigDecimal resolveBaseItemPrice(Product product, CartItemRequest itemReq) {
        if (itemReq.getSizeName() != null && product.getSizes() != null) {
            for (ProductSize sz : product.getSizes()) {
                if (sz.getSizeName() != null && sz.getSizeName().equalsIgnoreCase(itemReq.getSizeName().trim())
                        && sz.getPrice() != null) {
                    return sz.getPrice();
                }
            }
        }
        return product.getPrice() != null ? product.getPrice() : BigDecimal.ZERO;
    }

    BigDecimal calculateTableItemToppingsUnitPrice(OrderTableItem item) {
        if (item == null || item.getToppings() == null || item.getToppings().isEmpty()) {
            return BigDecimal.ZERO;
        }
        BigDecimal sum = BigDecimal.ZERO;
        for (OrderTableItemTopping t : item.getToppings()) {
            BigDecimal tPrice = t.getPrice() != null ? t.getPrice() : BigDecimal.ZERO;
            int tQty = t.getQuantity() != null ? t.getQuantity() : 1;
            sum = sum.add(tPrice.multiply(BigDecimal.valueOf(tQty)));
        }
        return sum;
    }

    BigDecimal calculateDetailItemToppingsUnitPrice(OrderDetailItem item) {
        if (item == null || item.getToppings() == null || item.getToppings().isEmpty()) {
            return BigDecimal.ZERO;
        }
        BigDecimal sum = BigDecimal.ZERO;
        for (OrderDetailItemTopping t : item.getToppings()) {
            BigDecimal tPrice = t.getPrice() != null ? t.getPrice() : BigDecimal.ZERO;
            int tQty = t.getQuantity() != null ? t.getQuantity() : 1;
            sum = sum.add(tPrice.multiply(BigDecimal.valueOf(tQty)));
        }
        return sum;
    }

    VoucherLineTotals calculateTotalsWithoutVoucher(OrderTable order) {
        List<OrderTableItem> currentItems = orderTableItemRepository.findByOrderTable_Id(order.getId());
        VoucherLineTotals totals = new VoucherLineTotals();

        for (OrderTableItem item : currentItems) {
            if (item.getStatus() != OrderItemStatus.CANCELLED) {
                BigDecimal basePrice = item.getCurrentPrice() != null ? item.getCurrentPrice() : BigDecimal.ZERO;
                BigDecimal toppingUnitPrice = calculateTableItemToppingsUnitPrice(item);
                int qty = item.getQuantity() != null ? item.getQuantity() : 0;

                BigDecimal lineTotal = basePrice.add(toppingUnitPrice).multiply(BigDecimal.valueOf(qty));
                totals.add(item.getProduct(), item.getCombo(), lineTotal);
            }
        }
        return totals;
    }

    Map<String, BigDecimal> calculateTotals(OrderTable order) {
        VoucherLineTotals rawTotals = calculateTotalsWithoutVoucher(order);
        BigDecimal total = rawTotals.total();
        Voucher voucher = order.getVoucher();
        BigDecimal eligible = rawTotals.eligible(voucher);

        BigDecimal finalAmount = total;
        BigDecimal discountPercent = BigDecimal.ZERO;

        if (voucher != null) {
            boolean validCustomer = isVoucherEligibleForCustomer(voucher, order.getCustomer());
            boolean meetsMinOrder = voucher.getMinOrderAmount() == null || eligible.compareTo(voucher.getMinOrderAmount()) >= 0;

            if (!validCustomer || eligible.compareTo(BigDecimal.ZERO) <= 0 || !meetsMinOrder) {
                order.setVoucher(null);
                orderTableRepository.save(order);
            } else {
                BigDecimal discountAmount;
                if (voucher.getDiscountType() != null && voucher.getDiscountType().name().startsWith("PERCENT")) {
                    discountAmount = eligible.multiply(voucher.getDiscountValue())
                            .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
                    if (voucher.getMaxDiscountAmount() != null && voucher.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0
                            && discountAmount.compareTo(voucher.getMaxDiscountAmount()) > 0) {
                        discountAmount = voucher.getMaxDiscountAmount();
                    }
                    discountPercent = voucher.getDiscountValue();
                } else {
                    discountAmount = voucher.getDiscountValue() != null ? voucher.getDiscountValue() : BigDecimal.ZERO;
                }
                discountAmount = discountAmount.min(eligible).max(BigDecimal.ZERO);
                finalAmount = total.subtract(discountAmount).max(BigDecimal.ZERO);
            }
        }

        return Map.of(
                "original", total,
                "final", finalAmount,
                "discountPercent", discountPercent
        );
    }

    String getFullTableName(CoffeeTable table) {
        if (table == null) return "Mang về / Online";
        String full = table.getTableName();
        if (table.getArea() != null && table.getArea().getAreaName() != null) {
            full += " (" + table.getArea().getAreaName() + ")";
        }
        return full;
    }

    String getCustomerDisplayName(User customer, Integer referenceId) {
        if (customer != null) {
            if (customer.getFullName() != null && !customer.getFullName().trim().isEmpty()) return customer.getFullName();
            if (customer.getEmail() != null && !customer.getEmail().trim().isEmpty()) return customer.getEmail();
        }

        if (referenceId != null) {
            String randomCode = Integer.toHexString(referenceId * 37 + 4095).toUpperCase();
            if (randomCode.length() > 4) randomCode = randomCode.substring(0, 4);
            return "Khách vãng lai (KVL-" + randomCode + ")";
        }

        return "Khách vãng lai (KVL-" + (1000 + new Random().nextInt(9000)) + ")";
    }

    CustomerOrderResponse mapTableToResponse(OrderTable order) {
        List<OrderTableItem> items = orderTableItemRepository.findByOrderTable_Id(order.getId());
        List<CustomerOrderItemResponse> itemResponses = items.stream()
                .filter(item -> item.getStatus() != OrderItemStatus.CANCELLED)
                .map(item -> {
                    BigDecimal unitPrice = item.getCurrentPrice() != null ? item.getCurrentPrice() : BigDecimal.ZERO;
                    BigDecimal toppingUnitPrice = calculateTableItemToppingsUnitPrice(item);
                    int qty = item.getQuantity() != null ? item.getQuantity() : 0;

                    List<CustomerOrderItemResponse.OrderItemToppingResponse> toppingResponses =
                            Optional.ofNullable(item.getToppings()).orElse(Collections.emptyList()).stream()
                                    .map(t -> {
                                        BigDecimal tPrice = t.getPrice() != null ? t.getPrice() : BigDecimal.ZERO;
                                        int tQty = t.getQuantity() != null ? t.getQuantity() : 1;
                                        return CustomerOrderItemResponse.OrderItemToppingResponse.builder()
                                                .id(t.getId())
                                                .toppingId(t.getTopping() != null ? t.getTopping().getId() : null)
                                                .toppingName(t.getToppingName())
                                                .price(tPrice)
                                                .quantity(tQty)
                                                .totalPrice(tPrice.multiply(BigDecimal.valueOf(tQty)))
                                                .build();
                                    })
                                    .collect(Collectors.toList());

                    BigDecimal lineTotal = unitPrice.add(toppingUnitPrice).multiply(BigDecimal.valueOf(qty));

                    if (item.getCombo() != null) {
                        Combo combo = item.getCombo();
                        List<CustomerOrderItemResponse.ComboComponentResponse> comboComponents =
                                Optional.ofNullable(combo.getItems()).orElse(Collections.emptyList()).stream()
                                        .map(ci -> CustomerOrderItemResponse.ComboComponentResponse.builder()
                                                .productId(ci.getProduct() != null ? ci.getProduct().getId() : null)
                                                .productName(ci.getProduct() != null ? ci.getProduct().getName() : "Sản phẩm")
                                                .sizeName(ci.getSizeName())
                                                .quantity(ci.getQuantity())
                                                .build())
                                        .collect(Collectors.toList());

                        return CustomerOrderItemResponse.builder()
                                .id(item.getId())
                                .productId(null)
                                .comboId(combo.getId())
                                .isCombo(true)
                                .allowVoucher(Boolean.TRUE.equals(combo.getAllowVoucher()))
                                .productName("[Combo] " + combo.getName())
                                .productImage(combo.getImageUrl())
                                .sizeName("Combo")
                                .quantity(qty)
                                .price(unitPrice)
                                .toppingTotalPrice(BigDecimal.ZERO)
                                .totalPrice(lineTotal)
                                .note(item.getNote())
                                .status(item.getStatus() != null ? item.getStatus().name() : "PENDING")
                                .toppings(Collections.emptyList())
                                .comboItems(comboComponents)
                                .build();
                    }

                    Integer prodId = item.getProduct() != null ? item.getProduct().getId() : null;
                    return CustomerOrderItemResponse.builder()
                            .id(item.getId())
                            .productId(prodId)
                            .comboId(null)
                            .isCombo(false)
                            .allowVoucher(true)
                            .productName(item.getProduct() != null ? item.getProduct().getName() : "Sản phẩm")
                            .productImage(item.getProduct() != null ? item.getProduct().getImageUrl() : null)
                            .sizeName(item.getSizeName())
                            .quantity(qty)
                            .price(unitPrice)
                            .toppingTotalPrice(toppingUnitPrice)
                            .totalPrice(lineTotal)
                            .note(item.getNote())
                            .status(item.getStatus() != null ? item.getStatus().name() : "PENDING")
                            .toppings(toppingResponses)
                            .comboItems(Collections.emptyList())
                            .build();
                }).collect(Collectors.toList());

        Map<String, BigDecimal> totals = calculateTotals(order);
        BigDecimal originalTotal = totals.get("original");
        BigDecimal finalAmt = totals.get("final");

        return CustomerOrderResponse.builder()
                .id(order.getId())
                .tableName(getFullTableName(order.getTable()))
                .tableLabel(order.getTable() != null ? order.getTable().getTableName() : null)
                .areaName(order.getTable() != null && order.getTable().getArea() != null ? order.getTable().getArea().getAreaName() : null)
                .startTime(order.getStartTime())
                .paymentTime(null)
                .originalTotalAmount(originalTotal)
                .discountAmount(originalTotal.subtract(finalAmt).max(BigDecimal.ZERO))
                .totalAmount(finalAmt)
                .voucherCode(order.getVoucher() != null ? order.getVoucher().getCode() : null)
                .paymentStatus(PaymentStatus.UNPAID.name())
                .paymentMethod(PaymentMethod.CASH.name())
                .source("ORDER_TABLE")
                .paypalPending(false)
                .items(itemResponses)
                .cancelledItems(items.stream().filter(item -> item.getStatus() == OrderItemStatus.CANCELLED)
                        .map(item -> cancelledItem(item.getId(), item.getProduct(), item.getCombo(), item.getNote()))
                        .filter(Objects::nonNull).toList())
                .build();
    }

    public CustomerOrderResponse mapDetailToResponse(OrderDetail order) {
        List<OrderDetailItem> items = orderDetailItemRepository.findByOrderDetail_Id(order.getId());
        List<CustomerOrderItemResponse> itemResponses = items.stream()
                .filter(item -> item.getStatus() != OrderItemStatus.CANCELLED)
                .map(item -> {
                    BigDecimal unitPrice = item.getPrice() != null ? item.getPrice() : BigDecimal.ZERO;
                    BigDecimal toppingUnitPrice = calculateDetailItemToppingsUnitPrice(item);
                    int qty = item.getQuantity() != null ? item.getQuantity() : 0;

                    List<CustomerOrderItemResponse.OrderItemToppingResponse> toppingResponses =
                            Optional.ofNullable(item.getToppings()).orElse(Collections.emptyList()).stream()
                                    .map(t -> {
                                        BigDecimal tPrice = t.getPrice() != null ? t.getPrice() : BigDecimal.ZERO;
                                        int tQty = t.getQuantity() != null ? t.getQuantity() : 1;
                                        return CustomerOrderItemResponse.OrderItemToppingResponse.builder()
                                                .id(t.getId())
                                                .toppingId(t.getTopping() != null ? t.getTopping().getId() : null)
                                                .toppingName(t.getToppingName())
                                                .price(tPrice)
                                                .quantity(tQty)
                                                .totalPrice(tPrice.multiply(BigDecimal.valueOf(tQty)))
                                                .build();
                                    })
                                    .collect(Collectors.toList());

                    BigDecimal lineTotal = unitPrice.add(toppingUnitPrice).multiply(BigDecimal.valueOf(qty));

                    if (item.getCombo() != null) {
                        Combo combo = item.getCombo();
                        List<CustomerOrderItemResponse.ComboComponentResponse> comboComponents =
                                Optional.ofNullable(combo.getItems()).orElse(Collections.emptyList()).stream()
                                        .map(ci -> CustomerOrderItemResponse.ComboComponentResponse.builder()
                                                .productId(ci.getProduct() != null ? ci.getProduct().getId() : null)
                                                .productName(ci.getProduct() != null ? ci.getProduct().getName() : "Sản phẩm")
                                                .sizeName(ci.getSizeName())
                                                .quantity(ci.getQuantity())
                                                .build())
                                        .collect(Collectors.toList());

                        return CustomerOrderItemResponse.builder()
                                .id(item.getId())
                                .productId(null)
                                .comboId(combo.getId())
                                .isCombo(true)
                                .allowVoucher(Boolean.TRUE.equals(combo.getAllowVoucher()))
                                .productName("[Combo] " + combo.getName())
                                .productImage(combo.getImageUrl())
                                .sizeName("Combo")
                                .quantity(qty)
                                .price(unitPrice)
                                .toppingTotalPrice(BigDecimal.ZERO)
                                .totalPrice(lineTotal)
                                .note(item.getNote())
                                .status(item.getStatus() != null ? item.getStatus().name() : "PENDING")
                                .toppings(Collections.emptyList())
                                .comboItems(comboComponents)
                                .build();
                    }

                    Integer prodId = item.getProduct() != null ? item.getProduct().getId() : null;
                    return CustomerOrderItemResponse.builder()
                            .id(item.getId())
                            .productId(prodId)
                            .comboId(null)
                            .isCombo(false)
                            .allowVoucher(true)
                            .productName(item.getProduct() != null ? item.getProduct().getName() : "Sản phẩm")
                            .productImage(item.getProduct() != null ? item.getProduct().getImageUrl() : null)
                            .sizeName(item.getSizeName())
                            .quantity(qty)
                            .price(unitPrice)
                            .toppingTotalPrice(toppingUnitPrice)
                            .totalPrice(lineTotal)
                            .note(item.getNote())
                            .status(item.getStatus() != null ? item.getStatus().name() : "PENDING")
                            .toppings(toppingResponses)
                            .comboItems(Collections.emptyList())
                            .build();
                }).collect(Collectors.toList());

        return orderSummary(order).items(itemResponses)
                .cancelledItems(items.stream().filter(item -> item.getStatus() == OrderItemStatus.CANCELLED)
                        .map(item -> cancelledItem(item.getId(), item.getProduct(), item.getCombo(), item.getNote()))
                        .filter(Objects::nonNull).toList()).build();
    }

    private CustomerOrderResponse.CancelledItem cancelledItem(Integer itemId, Product product, Combo combo, String note) {
        String reason = danang_coffee_api.service.OrderCancellationNote.reasonFrom(note);
        if (reason == null) return null;
        String name = combo != null ? combo.getName() : product != null ? product.getName() : "Món đã gọi";
        return new CustomerOrderResponse.CancelledItem(itemId, name, reason);
    }

    public CustomerOrderResponse.CustomerOrderResponseBuilder orderSummary(OrderDetail order) {
        BigDecimal originalTotal = order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO;
        BigDecimal finalAmt = order.getFinalAmount() != null ? order.getFinalAmount() : originalTotal;

        return CustomerOrderResponse.builder()
                .id(order.getId())
                .tableName(getFullTableName(order.getTable()))
                .tableLabel(order.getTable() != null ? order.getTable().getTableName() : null)
                .areaName(order.getTable() != null && order.getTable().getArea() != null ? order.getTable().getArea().getAreaName() : null)
                .startTime(order.getStartTime())
                .paymentTime(order.getPaymentTime())
                .orderType(order.getOrderType() == null ? null : order.getOrderType().name())
                .originalTotalAmount(originalTotal)
                .discountAmount(originalTotal.subtract(finalAmt).max(BigDecimal.ZERO))
                .totalAmount(finalAmt)
                .voucherCode(order.getVoucher() != null ? order.getVoucher().getCode() : null)
                .paymentStatus(order.getPaymentStatus() != null ? order.getPaymentStatus().name() : PaymentStatus.UNPAID.name())
                .paymentMethod(order.getPaymentMethod() != null ? order.getPaymentMethod().name()
                        : !PaymentStatus.isFullyPaid(order.getPaymentStatus()) && order.getTakeawayAccessHash() == null
                                ? PaymentMethod.CASH.name() : null)
                .source("ORDER_DETAIL")
                .cashRequested(order.hasCashPaymentRequest())
                .paypalPending(order.getPaymentStatus() != PaymentStatus.PAID && order.getPaypalOrderId() != null);
    }

    @Transactional(readOnly = true)
    public CustomerOrderResponse getOrderById(Integer orderId) {
        if (orderId == null) return null;
        return orderDetailRepository.findById(orderId)
                .map(this::mapDetailToResponse)
                .orElse(null);
    }
}
