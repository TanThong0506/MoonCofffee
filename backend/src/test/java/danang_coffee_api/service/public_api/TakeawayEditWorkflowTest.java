package danang_coffee_api.service.public_api;

import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.service.ProductStockService;
import danang_coffee_api.service.staff.CashierOrderService.CashierPaymentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TakeawayEditWorkflowTest {
    @Mock private EntityManager entityManager;
    @Mock private ProductStockService stock;
    @Mock private CashierPaymentService cashierPayment;
    @Mock private OrderPaymentService paymentService;
    @Mock private OrderDetailItemRepository items;
    @InjectMocks private TakeawayOrderService takeaway;
    @InjectMocks private PublicOrderSupport orderSupport;

    private final OrderDetail order = OrderDetail.builder().id(8).orderType(OrderType.TAKEAWAY)
            .paymentStatus(PaymentStatus.UNPAID).takeawayConfirmedAt(LocalDateTime.now()).build();
    private final OrderDetailItem item = OrderDetailItem.builder().orderDetail(order)
            .status(OrderItemStatus.PENDING).quantity(1).build();

    @BeforeEach
    void setPersistenceContext() {
        ReflectionTestUtils.setField(takeaway, "entityManager", entityManager);
    }

    @Test
    void submittedOrderRemainsEditableBeforePayment() {
        takeaway.editPendingItem(order, item, 2, " ít đá ");

        assertThat(item.getQuantity()).isEqualTo(2);
        assertThat(item.getNote()).isEqualTo("ít đá");
        verify(stock).requireIncrease(null, null, 1, 2);
        verify(cashierPayment).recalculateOrderDetailTotals(order);
        verify(paymentService).publishTakeawayEvent(eq(order), eq("TAKEAWAY_UPDATED"), anyString(), eq(""));
    }

    @Test
    void pendingPayPalAndPaidOrdersCannotBeEdited() {
        order.setPaypalOrderId("paypal-test");
        assertThatThrownBy(() -> takeaway.editPendingItem(order, item, 2, null))
                .isInstanceOf(IllegalStateException.class);

        order.setPaypalOrderId(null);
        order.setPaymentStatus(PaymentStatus.PAID);
        assertThatThrownBy(() -> takeaway.editPendingItem(order, item, null, null))
                .isInstanceOf(IllegalStateException.class);

        assertThat(item.getQuantity()).isEqualTo(1);
        assertThat(item.getStatus()).isEqualTo(OrderItemStatus.PENDING);
        verifyNoInteractions(stock, entityManager, cashierPayment, paymentService);
    }

    @Test
    void aCancelledItemKeepsItsReasonInTheCustomerResponseAndIsExcludedFromTheBillItems() {
        item.setId(12);
        item.setProduct(Product.builder().id(7).name("Cà phê sữa").build());
        when(items.findByOrderDetail_Id(order.getId())).thenReturn(List.of(item));

        takeaway.editPendingItem(order, item, null, "Hết sữa");

        var receipt = orderSupport.mapDetailToResponse(order);
        assertThat(receipt.getItems()).isEmpty();
        assertThat(receipt.getCancelledItems()).singleElement().satisfies(cancelled -> {
            assertThat(cancelled.productName()).isEqualTo("Cà phê sữa");
            assertThat(cancelled.reason()).isEqualTo("Hết sữa");
        });
        verify(paymentService).publishTakeawayEvent(eq(order), eq("ITEM_CANCELLED"), anyString(), eq(""));
    }
}
