package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.request.customer.CartItemRequest;
import danang_coffee_api.service.ProductStockService;
import org.springframework.transaction.annotation.Isolation;
import danang_coffee_api.dto.request.customer.PlaceOrderRequest;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderDetailItemTopping;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.service.staff.CashierOrderService.CashierPaymentService;
import danang_coffee_api.service.OrderCancellationNote;
import danang_coffee_api.repository.ComboRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.ToppingRepository;
import danang_coffee_api.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TakeawayOrderService {

    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final ToppingRepository toppingRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final ComboRepository comboRepository;
    private final PublicOrderSupport orderSupport;
    private final OrderPaymentService paymentService;
    private final TakeawayAccess access;
    private final ProductStockService stock;
    private final CashierPaymentService cashierPayment;
    @PersistenceContext private EntityManager entityManager;

    public record Submission(CustomerOrderResponse order, String accessToken) {}

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public Submission placeTakeawayOrder(String email, PlaceOrderRequest request, HttpServletRequest servletRequest) {
        access.requireStoreNetwork(servletRequest);
        requireAvailableItems(request == null ? null : request.getItems());

        User loggedInUser = null;
        if (email != null && !email.trim().isEmpty()) {
            loggedInUser = userRepository.findByEmail(email.trim()).orElse(null);
        }

        User customer = orderSupport.resolveCustomer(loggedInUser, request);
        User server = orderSupport.resolveStaffServer(loggedInUser);
        String accessToken = UUID.randomUUID().toString();
        LocalDateTime now = LocalDateTime.now();

        OrderDetail order = new OrderDetail();
        order.setTable(null);
        order.setCustomer(customer);
        order.setWaiter(server);
        order.setOrderType(OrderType.TAKEAWAY);
        order.setStartTime(now);
        order.setTakeawayAccessHash(TakeawayAccess.hash(accessToken));
        order.setPaymentStatus(PaymentStatus.UNPAID);
        order.setTotalAmount(BigDecimal.ZERO);
        order.setFinalAmount(BigDecimal.ZERO);
        order = orderDetailRepository.save(order);

        ItemBatch batch = saveItems(order, request.getItems(), now);
        order.setTotalAmount(batch.total());
        order.setFinalAmount(batch.total());
        order = orderDetailRepository.save(order);

        paymentService.publishTakeawayEvent(order, "TAKEAWAY_ORDER", "Đơn mang về #" + order.getId()
                + " đã gửi tới quán và đang chờ thanh toán.", batch.summary());
        return new Submission(orderSupport.mapDetailToResponse(order), accessToken);
    }

    private record ItemBatch(BigDecimal total, String summary) {}

    private void requireAvailableItems(List<CartItemRequest> items) {
        if (items == null || items.isEmpty()) throw new IllegalArgumentException("Giỏ hàng mang về đang trống.");
        for (CartItemRequest item : items) {
            if (item == null) throw new IllegalArgumentException("Món trong đơn không hợp lệ.");
            validateQuantityAndNote(item.getQuantity(), item.getNote());
        }
        stock.requireAvailable(items.stream()
                .map(item -> new ProductStockService.Line(item.getProductId(), item.getComboId(), item.getQuantity()))
                .toList(), null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CustomerOrderResponse appendCustomerItems(Integer orderId, String token, PlaceOrderRequest request,
                                                      HttpServletRequest servletRequest) {
        access.requireStoreNetwork(servletRequest);
        OrderDetail order = lockCustomerOrder(orderId, token);
        appendPendingItems(order, request == null ? null : request.getItems());
        return orderSupport.mapDetailToResponse(order);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CustomerOrderResponse editCustomerItem(Integer orderId, Integer itemId, String token, Integer quantity,
                                                  String note, HttpServletRequest servletRequest) {
        access.requireStoreNetwork(servletRequest);
        OrderDetail order = lockCustomerOrder(orderId, token);
        OrderDetailItem item = orderDetailItemRepository.findById(itemId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy món trong đơn."));
        editPendingItem(order, item, quantity, note);
        return orderSupport.mapDetailToResponse(order);
    }

    private OrderDetail lockCustomerOrder(Integer orderId, String token) {
        OrderDetail order = entityManager.find(OrderDetail.class, orderId, LockModeType.PESSIMISTIC_WRITE);
        if (order == null || order.getTakeawayAccessHash() == null || order.getOrderType() != OrderType.TAKEAWAY) {
            throw new IllegalArgumentException("Không tìm thấy đơn mang về của khách.");
        }
        access.requireOrderAccess(order, token);
        return order;
    }

    // The caller holds the order lock, shared with cash settlement and PayPal.
    public void appendPendingItems(OrderDetail order, List<CartItemRequest> items) {
        requireEditable(order);
        requireAvailableItems(items);
        saveItems(order, items, LocalDateTime.now());
        publishOrderChange(order);
    }

    public void editPendingItem(OrderDetail order, OrderDetailItem item, Integer quantity, String note) {
        requireEditable(order);
        if (!Objects.equals(item.getOrderDetail().getId(), order.getId())
                || !OrderItemStatus.isWaitingToPrepare(item.getStatus())) {
            throw new IllegalStateException("Món không còn chỉnh được trong đơn này.");
        }
        validateQuantityAndNote(quantity, note);
        if (quantity == null) {
            item.setStatus(OrderItemStatus.CANCELLED);
            item.setNote(note == null ? OrderCancellationNote.withoutReason(item.getNote())
                    : OrderCancellationNote.withReason(item.getNote(), note));
        } else {
            stock.requireIncrease(item.getProduct(), item.getCombo(), item.getQuantity(), quantity);
            item.setQuantity(quantity);
            item.setNote(note == null || note.isBlank() ? null : note.trim());
        }
        publishOrderChange(order, quantity == null ? "ITEM_CANCELLED" : "TAKEAWAY_UPDATED");
    }

    private void publishOrderChange(OrderDetail order) {
        publishOrderChange(order, "TAKEAWAY_UPDATED");
    }

    private void publishOrderChange(OrderDetail order, String type) {
        entityManager.flush();
        cashierPayment.recalculateOrderDetailTotals(order);
        if (order.getVoucher() != null && order.getTotalAmount().compareTo(order.getFinalAmount()) == 0) {
            order.setVoucher(null);
            order.setDiscountPercent(BigDecimal.ZERO);
        }
        paymentService.publishTakeawayEvent(order, type,
                "Đơn mang về #" + order.getId() + " vừa cập nhật món.", "");
    }

    private static void requireEditable(OrderDetail order) {
        if (order.getOrderType() != OrderType.TAKEAWAY || order.getPaymentStatus() != PaymentStatus.UNPAID
                || order.getPaypalOrderId() != null) {
            throw new IllegalStateException("Chỉ sửa đơn mang về chưa thanh toán và không có mã PayPal đang chờ.");
        }
    }

    private static void validateQuantityAndNote(Integer quantity, String note) {
        if (quantity != null && (quantity < 1 || quantity > 99)) throw new IllegalArgumentException("Số lượng món phải từ 1 đến 99.");
        if (note != null && note.length() > 255) throw new IllegalArgumentException("Ghi chú tối đa 255 ký tự.");
    }

    private ItemBatch saveItems(OrderDetail order, List<CartItemRequest> items, LocalDateTime now) {
        BigDecimal originalTotal = BigDecimal.ZERO;
        List<String> summaries = new ArrayList<>();

        for (CartItemRequest itemReq : items) {
            int qty = (itemReq.getQuantity() != null && itemReq.getQuantity() > 0) ? itemReq.getQuantity() : 1;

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

                BigDecimal comboPrice = combo.getComboPrice() != null ? combo.getComboPrice() : BigDecimal.ZERO;
                OrderDetailItem dItem = OrderDetailItem.builder()
                        .orderDetail(order)
                        .product(null)
                        .combo(combo)
                        .sizeName("Combo")
                        .quantity(qty)
                        .price(comboPrice)
                        .note(itemReq.getNote())
                        .status(OrderItemStatus.PENDING)
                        .build();
                orderDetailItemRepository.save(dItem);

                originalTotal = originalTotal.add(comboPrice.multiply(BigDecimal.valueOf(qty)));
                summaries.add(qty + "x [COMBO] " + combo.getName());
                continue;
            }

            if (itemReq.getProductId() == null) {
                throw new IllegalArgumentException("Mỗi dòng giỏ hàng phải có productId hoặc comboId!");
            }

            Product product = productRepository.findById(itemReq.getProductId())
                    .orElseThrow(() -> new RuntimeException("Sản phẩm không tồn tại ID: " + itemReq.getProductId()));
            String sizeName = itemReq.getSizeName() != null ? itemReq.getSizeName() : "Tiêu chuẩn";
            BigDecimal basePrice = orderSupport.resolveBaseItemPrice(product, itemReq);

            OrderDetailItem dItem = OrderDetailItem.builder()
                    .orderDetail(order)
                    .product(product)
                    .combo(null)
                    .sizeName(sizeName)
                    .quantity(qty)
                    .price(basePrice)
                    .note(itemReq.getNote())
                    .status(OrderItemStatus.PENDING)
                    .build();

            BigDecimal toppingUnitSum = BigDecimal.ZERO;
            List<String> toppingNames = new ArrayList<>();
            Map<Integer, Integer> mergedToppings = new LinkedHashMap<>();

            if (itemReq.getToppings() != null) {
                for (CartItemRequest.CartItemToppingRequest tReq : itemReq.getToppings()) {
                    if (tReq != null && tReq.getToppingId() != null) {
                        int tQty = (tReq.getQuantity() != null && tReq.getQuantity() > 0) ? tReq.getQuantity() : 1;
                        mergedToppings.merge(tReq.getToppingId(), tQty, Integer::sum);
                    }
                }
            }
            if (itemReq.getToppingIds() != null) {
                for (Integer tId : itemReq.getToppingIds()) {
                    if (tId != null) mergedToppings.merge(tId, 1, Integer::sum);
                }
            }

            if (!mergedToppings.isEmpty()) {
                List<OrderDetailItemTopping> detailToppings = new ArrayList<>();
                for (Map.Entry<Integer, Integer> entry : mergedToppings.entrySet()) {
                    Integer toppingId = entry.getKey();
                    Integer tQty = entry.getValue();

                    Topping topping = toppingRepository.findById(toppingId)
                            .orElseThrow(() -> new RuntimeException("Topping không tồn tại ID: " + toppingId));

                    PublicOrderSupport.requireAvailableTopping(product, topping);

                    BigDecimal tPrice = topping.getPrice() != null ? topping.getPrice() : BigDecimal.ZERO;

                    OrderDetailItemTopping dTop = new OrderDetailItemTopping();
                    dTop.setOrderDetailItem(dItem);
                    dTop.setTopping(topping);
                    dTop.setToppingName(topping.getName());
                    dTop.setPrice(tPrice);
                    dTop.setQuantity(tQty);
                    detailToppings.add(dTop);

                    toppingUnitSum = toppingUnitSum.add(tPrice.multiply(BigDecimal.valueOf(tQty)));
                    toppingNames.add(tQty > 1 ? topping.getName() + " x" + tQty : topping.getName());
                }
                dItem.setToppings(detailToppings);
            }

            orderDetailItemRepository.save(dItem);

            originalTotal = originalTotal.add(basePrice.add(toppingUnitSum).multiply(BigDecimal.valueOf(qty)));
            String lineSummary = qty + "x " + product.getName() + " (" + sizeName + ")";
            if (!toppingNames.isEmpty()) {
                lineSummary += " [+" + String.join(", +", toppingNames) + "]";
            }
            summaries.add(lineSummary);
        }

        return new ItemBatch(originalTotal, String.join(", ", summaries));
    }
}
