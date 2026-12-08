package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.public_api.OrderPaymentService;
import jakarta.persistence.EntityManager;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DineInConfirmationTest {
    @Mock private EntityManager entityManager;
    @Mock private OrderTableItemRepository tableItems;
    @Mock private OrderDetailItemRepository detailItems;
    @Mock private OrderPaymentService payment;
    @Mock private OrderSocketNotifications socket;
    @Mock private AuditLogService audit;
    @InjectMocks private StaffActivityService activity;

    private final LocalDateTime opened = LocalDateTime.of(2026, 12, 1, 9, 0);
    private final CoffeeTable table = CoffeeTable.builder()
            .id(1).tableName("Bàn 01").status(TableStatus.OCCUPIED)
            .sessionStartTime(opened).build();

    @BeforeEach
    void injectEntityManager() {
        ReflectionTestUtils.setField(activity, "em", entityManager);
    }

    @Test
    void onlySelectedItemsEnterTheKitchenAndRetryDoesNotNotifyAgain() {
        prepareOrderTable(OrderType.DINE_IN);
        var selected = OrderTableItem.builder().id(12).status(OrderItemStatus.AWAITING_CONFIRMATION).build();
        var later = OrderTableItem.builder().id(13).status(OrderItemStatus.AWAITING_CONFIRMATION).build();
        when(tableItems.findByOrderTable_Id(7)).thenReturn(List.of(selected, later));

        activity.confirmDineInItems(7, "ORDER_TABLE", List.of(12));
        activity.confirmDineInItems(7, "ORDER_TABLE", List.of(12));

        assertThat(selected.getStatus()).isEqualTo(OrderItemStatus.PENDING);
        assertThat(later.getStatus()).isEqualTo(OrderItemStatus.AWAITING_CONFIRMATION);
        verify(socket).convertAndSend(eq("/topic/bartender"), argThat(event -> event instanceof Map<?, ?> payload
                && "NEW_ORDER".equals(payload.get("type")) && "ORDER_TABLE".equals(payload.get("source"))));
        verify(socket).convertAndSend(eq("/topic/table/1"), argThat(event ->
                event instanceof Map<?, ?> payload && "TABLE_UPDATED".equals(payload.get("type"))
                        && Integer.valueOf(7).equals(payload.get("orderId"))
                        && String.valueOf(payload.get("message")).contains("Phục vụ đã xác nhận 1 món")));
        verify(audit).log(eq("CONFIRM_DINE_IN_ITEMS"), eq("order_table"), eq(7), anyString(), isNull(),
                eq(Map.of("itemIds", List.of(12), "status", OrderItemStatus.PENDING)));
    }

    @Test
    void anAlreadyPaidDineInBillCanStillBeConfirmedInItsActiveSession() {
        var order = OrderDetail.builder().id(7).table(table).startTime(opened)
                .orderType(OrderType.DINE_IN).paymentStatus(PaymentStatus.PAID).build();
        var first = OrderDetailItem.builder().id(12).status(OrderItemStatus.AWAITING_CONFIRMATION).build();
        var second = OrderDetailItem.builder().id(13).status(OrderItemStatus.AWAITING_CONFIRMATION).build();
        when(entityManager.find(OrderDetail.class, 7)).thenReturn(order);
        when(detailItems.findByOrderDetail_Id(7)).thenReturn(List.of(first, second));

        activity.confirmDineInItems(7, "ORDER_DETAIL", List.of(12, 13));

        assertThat(first.getStatus()).isEqualTo(OrderItemStatus.PENDING);
        assertThat(second.getStatus()).isEqualTo(OrderItemStatus.PENDING);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
    }

    @Test
    void selectingAnItemFromAnotherOrderDoesNotConfirmAnyItems() {
        prepareOrderTable(OrderType.DINE_IN);
        var selected = OrderTableItem.builder().id(12).status(OrderItemStatus.AWAITING_CONFIRMATION).build();
        when(tableItems.findByOrderTable_Id(7)).thenReturn(List.of(selected));

        assertThatThrownBy(() -> activity.confirmDineInItems(7, "ORDER_TABLE", List.of(12, 41)))
                .isInstanceOf(IllegalStateException.class);

        assertThat(selected.getStatus()).isEqualTo(OrderItemStatus.AWAITING_CONFIRMATION);
        verifyNoInteractions(socket, audit);
    }

    private void prepareOrderTable(OrderType type) {
        var order = OrderTable.builder().id(7).table(table).startTime(opened).orderType(type).build();
        when(entityManager.find(OrderTable.class, 7)).thenReturn(order);
    }
}
