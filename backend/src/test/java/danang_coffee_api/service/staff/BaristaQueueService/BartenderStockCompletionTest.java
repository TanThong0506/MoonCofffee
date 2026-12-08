package danang_coffee_api.service.staff.BaristaQueueService;

import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.service.ProductStockService;
import danang_coffee_api.service.staff.TakeawayFulfillmentService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BartenderStockCompletionTest {
    @Mock private OrderDetailItemRepository detailItems;
    @Mock private OrderDetailRepository detailOrders;
    @Mock private BookingRepository bookings;
    @Mock private OrderTableItemRepository tableItems;
    @Mock private OrderTableRepository orders;
    @Mock private BartenderService.BartenderSupport support;
    @Mock private TakeawayFulfillmentService takeawayFulfillment;
    @Mock private ProductStockService stock;
    @InjectMocks private BartenderPreparationService preparation;

    @Test
    void takeawayPaymentMethodAloneDoesNotReleaseItsItemsToTheBarista() {
        var order = OrderDetail.builder().id(7).orderType(OrderType.TAKEAWAY)
                .paymentStatus(PaymentStatus.UNPAID).paymentMethod(PaymentMethod.CASH).build();
        var item = OrderDetailItem.builder().id(14).orderDetail(order).status(OrderItemStatus.PENDING).build();
        when(detailItems.findById(14)).thenReturn(Optional.of(item));
        when(detailOrders.findById(7)).thenReturn(Optional.of(order));
        when(support.checkBaristaAttendance(3L)).thenReturn(User.builder().id(3L).build());

        assertThrows(IllegalStateException.class, () -> preparation.startItem(14, 3L, "ORDER_DETAIL"));
        order.setPaymentMethod(PaymentMethod.PAYPAL);
        assertThrows(IllegalStateException.class, () -> preparation.startItem(14, 3L, "ORDER_DETAIL"));
        assertThrows(IllegalStateException.class, () -> preparation.confirmOrder(7, 3L, "ORDER_DETAIL"));
        assertThrows(IllegalStateException.class, () -> preparation.completeOrder(7, 3L, "ORDER_DETAIL"));
        assertThrows(IllegalStateException.class, () -> preparation.cancelItem(14, 3L, "Hết món", "ORDER_DETAIL"));

        assertEquals(OrderItemStatus.PENDING, item.getStatus());
        verifyNoInteractions(stock);
    }

    @Test
    void baristaCannotStartOrCompleteDineInItemBeforeWaiterConfirmation() {
        var order = OrderTable.builder().id(7).orderType(OrderType.DINE_IN).build();
        var item = OrderTableItem.builder().id(14).orderTable(order).quantity(1)
                .status(OrderItemStatus.AWAITING_CONFIRMATION).build();
        when(tableItems.findById(14)).thenReturn(Optional.of(item));
        when(support.checkBaristaAttendance(3L)).thenReturn(User.builder().id(3L).build());

        assertThrows(RuntimeException.class, () -> preparation.startItem(14, 3L, "ORDER_TABLE"));
        assertThrows(RuntimeException.class, () -> preparation.completeItem(14, 3L, "ORDER_TABLE"));

        assertEquals(OrderItemStatus.AWAITING_CONFIRMATION, item.getStatus());
        verifyNoInteractions(stock);
    }

    @Test
    void aBillWithPendingKitchenItemsCannotBeCompletedInBulk() {
        var order = OrderTable.builder().id(7).orderType(OrderType.DINE_IN).build();
        var pending = OrderTableItem.builder().id(12).orderTable(order).status(OrderItemStatus.PENDING).build();
        var preparing = OrderTableItem.builder().id(13).orderTable(order).status(OrderItemStatus.PREPARING).build();
        when(orders.findById(7)).thenReturn(Optional.of(order));
        when(tableItems.findByOrderTable_Id(7)).thenReturn(List.of(pending, preparing));
        when(support.checkBaristaAttendance(3L)).thenReturn(User.builder().id(3L).build());

        assertThrows(IllegalStateException.class, () -> preparation.completeOrder(7, 3L, "ORDER_TABLE"));

        assertEquals(OrderItemStatus.PENDING, pending.getStatus());
        assertEquals(OrderItemStatus.PREPARING, preparing.getStatus());
        verifyNoInteractions(stock);
    }

    @Test
    void retryingItemCompletionDoesNotDeductStockAgain() {
        var product = Product.builder().id(42).build();
        var order = OrderTable.builder().id(7).orderType(OrderType.DINE_IN).build();
        var item = OrderTableItem.builder().id(14).orderTable(order).product(product)
                .status(OrderItemStatus.PREPARING).quantity(2).build();
        when(tableItems.findById(14)).thenReturn(Optional.of(item));
        when(support.checkBaristaAttendance(3L)).thenReturn(User.builder().id(3L).build());

        preparation.completeItem(14, 3L, "ORDER_TABLE");
        assertEquals(OrderItemStatus.COMPLETED, item.getStatus());
        assertThrows(RuntimeException.class, () -> preparation.completeItem(14, 3L, "ORDER_TABLE"));
        verify(stock).consume(List.of(new ProductStockService.Line(42, null, 2)), 7);
    }
}
