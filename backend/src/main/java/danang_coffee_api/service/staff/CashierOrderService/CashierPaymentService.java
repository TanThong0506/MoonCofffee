package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.entity.OrderDetailItemTopping;
import danang_coffee_api.entity.Topping;

import danang_coffee_api.service.public_api.OrderPaymentService;
import jakarta.persistence.LockModeType;

import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import danang_coffee_api.service.staff.CashierOrderService.CashierService.CashierSupport;

@Service
@RequiredArgsConstructor
public class CashierPaymentService {

    private final OrderTableRepository orderTableRepository;
    private final OrderTableItemRepository orderTableItemRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderItemRepository;
    private final CashierSupport support;
    private final OrderPaymentService paymentService;

    @PersistenceContext
    private EntityManager entityManager;

    /** API chung: source bắt buộc nếu gửi ID đơn tạm. */
    @Transactional
    public InvoiceResponse confirmCashBySource(Integer orderId, String source, Long customerId,
                                               String customerEmail, String customerPhone,
                                               BigDecimal cashReceived, BigDecimal expectedAmount,
                                               String replacedPayPalOrderId) {
        paymentService.resolveCashPaymentActor();
        if (orderId == null) throw new IllegalArgumentException("Thiếu ID hóa đơn!");
        if ("ORDER_DETAIL".equals(source)) {
            return paymentService.confirmCashPayment(orderId, customerId, customerEmail, customerPhone,
                    cashReceived, expectedAmount, replacedPayPalOrderId);
        }
        if (!"ORDER_TABLE".equals(source)) throw new IllegalArgumentException("source không hợp lệ!");
        if (replacedPayPalOrderId != null) throw new IllegalArgumentException("Cần mã hóa đơn của giao dịch PayPal.");
        OrderTable temp = entityManager.find(OrderTable.class, orderId);
        if (temp == null) throw new IllegalStateException("Đơn tạm không còn tồn tại. Hãy tải lại danh sách hóa đơn!");
        if (temp.getTable() != null) {
            entityManager.refresh(temp.getTable(), LockModeType.PESSIMISTIC_WRITE);
            if (temp.getTable().getStatus() != TableStatus.OCCUPIED
                    && temp.getTable().getStatus() != TableStatus.PAYMENT_REQUESTED)
                throw new IllegalStateException("Bàn không có phiên đang phục vụ!");
        }
        entityManager.refresh(temp, LockModeType.PESSIMISTIC_WRITE);
        OrderDetail bill = migrateTableOrderToDetail(temp, PaymentMethod.CASH);
        orderDetailRepository.flush();
        return paymentService.confirmCashPayment(bill.getId(), customerId, customerEmail, customerPhone, cashReceived, expectedAmount);
    }



    OrderDetail migrateTableOrderToDetail(OrderTable tableOrder, PaymentMethod method) {
        OrderDetail newOrder = orderDetailRepository.save(OrderDetail.builder()
                .orderType(tableOrder.getOrderType() != null ? tableOrder.getOrderType() : OrderType.DINE_IN)
                .table(tableOrder.getTable())
                .customer(tableOrder.getCustomer())
                .waiter(tableOrder.getServer())
                .voucher(tableOrder.getVoucher())
                .discountPercent(BigDecimal.ZERO)
                .totalAmount(BigDecimal.ZERO)
                .finalAmount(BigDecimal.ZERO)
                .paymentMethod(method)
                .paymentStatus(PaymentStatus.UNPAID)
                .startTime(tableOrder.getStartTime() != null ? tableOrder.getStartTime() : LocalDateTime.now())
                .build());

        copyTableItemsToDetail(tableOrder, newOrder);
        recalculateOrderDetailTotals(newOrder);
        return orderDetailRepository.save(newOrder);
    }


    private void copyTableItemsToDetail(OrderTable tableOrder, OrderDetail targetDetail) {
        List<OrderTableItem> allItems = orderTableItemRepository.findByOrderTable_Id(tableOrder.getId());
        List<OrderTableItem> inCartItems = allItems.stream().filter(i -> i.getStatus() == OrderItemStatus.IN_CART).collect(Collectors.toList());
        List<OrderTableItem> billItems = allItems.stream().filter(i -> i.getStatus() != OrderItemStatus.IN_CART).collect(Collectors.toList());

        if (!billItems.isEmpty()) {
            Map<Integer, List<TableMapResponse.ToppingItemResponse>> topMap = support.fetchTableItemToppings(
                    billItems.stream().map(OrderTableItem::getId).collect(Collectors.toList())
            );

            for (OrderTableItem tItem : billItems) {
                OrderDetailItem savedItem = orderItemRepository.save(OrderDetailItem.builder()
                        .orderDetail(targetDetail)
                        .product(tItem.getProduct())
                        .combo(tItem.getCombo())
                        .sizeName(tItem.getSizeName())
                        .quantity(tItem.getQuantity())
                        .price(tItem.getCurrentPrice())
                        .note(tItem.getNote())
                        .status(tItem.getStatus())
                        .barista(tItem.getBarista())
                        .preparationStartTime(tItem.getPreparationStartTime())
                        .build());
                if (targetDetail.getItems() == null) targetDetail.setItems(new ArrayList<>());
                targetDetail.getItems().add(savedItem);

                for (TableMapResponse.ToppingItemResponse top : topMap.getOrDefault(tItem.getId(), Collections.emptyList())) {
                    OrderDetailItemTopping topping = new OrderDetailItemTopping();
                    topping.setOrderDetailItem(savedItem);
                    topping.setTopping(entityManager.getReference(Topping.class, top.getToppingId()));
                    topping.setToppingName(top.getToppingName());
                    topping.setPrice(top.getPrice());
                    topping.setQuantity(top.getQuantity());
                    if (savedItem.getToppings() == null) savedItem.setToppings(new ArrayList<>());
                    savedItem.getToppings().add(topping);
                    entityManager.persist(topping);
                }
            }

            java.util.Set<Integer> billedIds = billItems.stream().map(OrderTableItem::getId).collect(Collectors.toSet());
            // Cascade + orphanRemoval của OrderTable xóa đúng các item/topping đã chuyển.
            tableOrder.getItems().removeIf(i -> billedIds.contains(i.getId()));
        }

        if (inCartItems.isEmpty()) {
            orderTableRepository.delete(tableOrder);
        } else {
            tableOrder.setVoucher(null);
            orderTableRepository.save(tableOrder);
        }
    }

    public void recalculateOrderDetailTotals(OrderDetail order) {
        List<OrderDetailItem> items = orderItemRepository.findByOrderDetail_Id(order.getId());
        Map<Integer, List<TableMapResponse.ToppingItemResponse>> tops = support.fetchDetailItemToppings(
                items.stream().map(OrderDetailItem::getId).collect(Collectors.toList()));
        java.util.function.Function<OrderDetailItem, BigDecimal> lineTotal = i -> (i.getPrice() == null ? BigDecimal.ZERO : i.getPrice()).add(
                        tops.getOrDefault(i.getId(), Collections.emptyList()).stream()
                                .map(t -> (t.getPrice() == null ? BigDecimal.ZERO : t.getPrice())
                                        .multiply(BigDecimal.valueOf(t.getQuantity() == null ? 1 : t.getQuantity())))
                                .reduce(BigDecimal.ZERO, BigDecimal::add))
                        .multiply(BigDecimal.valueOf(i.getQuantity() == null ? 1 : i.getQuantity()));
        BigDecimal totalAmount = items.stream()
                .filter(i -> i.getStatus() != OrderItemStatus.CANCELLED && i.getStatus() != OrderItemStatus.IN_CART)
                .map(lineTotal)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        Voucher voucher = order.getVoucher();
        BigDecimal eligible = items.stream()
                .filter(i -> i.getStatus() != OrderItemStatus.CANCELLED && i.getStatus() != OrderItemStatus.IN_CART)
                .filter(i -> Voucher.appliesTo(voucher, i.getProduct(), i.getCombo()))
                .map(lineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal finalAmount = totalAmount;
        BigDecimal discountPercent = BigDecimal.ZERO;

        if (voucher != null) {
            Voucher v = voucher;
            if (eligible.signum() > 0 && (v.getMinOrderAmount() == null || eligible.compareTo(v.getMinOrderAmount()) >= 0)) {
                Map<String, BigDecimal> calc = support.calculateDiscount(eligible, v);
                finalAmount = totalAmount.subtract(eligible.subtract(calc.get("finalAmount"))).max(BigDecimal.ZERO);
                discountPercent = calc.get("discountPercent");
            }
        }
        order.setTotalAmount(totalAmount);
        order.setDiscountPercent(discountPercent);
        order.setFinalAmount(finalAmount);
    }

}
