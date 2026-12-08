package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.dto.response.staff.InvoiceResponse;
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
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.service.public_api.OrderPaymentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class SelectedBillPaymentTest {
    @Mock private EntityManager entityManager;
    @Mock private OrderTableRepository orderTableRepository;
    @Mock private OrderTableItemRepository orderTableItemRepository;
    @Mock private OrderDetailRepository orderDetailRepository;
    @Mock private OrderDetailItemRepository orderItemRepository;
    @Mock private CashierService.CashierSupport support;
    @Mock private OrderPaymentService paymentService;
    @Mock private InvoiceResponse invoice;
    @InjectMocks private CashierPaymentService service;

    @Test
    void collectsTheTemporaryBillAtAnOccupiedTableByItsOwnSource() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        BigDecimal due = new BigDecimal("45000");
        BigDecimal tender = new BigDecimal("100000");
        CoffeeTable table = CoffeeTable.builder().id(1).status(TableStatus.OCCUPIED).build();
        OrderTableItem item = OrderTableItem.builder().id(70).status(OrderItemStatus.PREPARING)
                .quantity(1).currentPrice(due).build();
        OrderTable temporary = OrderTable.builder().id(40).table(table).orderType(OrderType.DINE_IN)
                .items(new ArrayList<>(List.of(item))).build();
        var transferred = new AtomicReference<OrderDetailItem>();
        when(entityManager.find(OrderTable.class, 40)).thenReturn(temporary);
        when(orderTableItemRepository.findByOrderTable_Id(40)).thenReturn(List.of(item));
        when(support.fetchTableItemToppings(List.of(70))).thenReturn(Map.of());
        when(support.fetchDetailItemToppings(List.of(80))).thenReturn(Map.of());
        when(orderDetailRepository.save(any(OrderDetail.class))).thenAnswer(call -> {
            OrderDetail detail = call.getArgument(0);
            detail.setId(51);
            return detail;
        });
        when(orderItemRepository.save(any(OrderDetailItem.class))).thenAnswer(call -> {
            OrderDetailItem copy = call.getArgument(0);
            copy.setId(80);
            transferred.set(copy);
            return copy;
        });
        when(orderItemRepository.findByOrderDetail_Id(51)).thenAnswer(call -> List.of(transferred.get()));
        when(paymentService.confirmCashPayment(51, null, null, null, tender, due)).thenReturn(invoice);

        var result = service.confirmCashBySource(40, "ORDER_TABLE", null, null, null, tender, due, null);

        assertThat(result).isSameAs(invoice);
        assertThat(transferred.get().getStatus()).isEqualTo(OrderItemStatus.PREPARING);
        assertThat(transferred.get().getOrderDetail().getFinalAmount()).isEqualByComparingTo(due);
        verify(orderDetailRepository, never()).findFirstByTableIdAndPaymentStatusOrderByIdDesc(1, PaymentStatus.UNPAID);
        verify(orderTableRepository).delete(temporary);
    }
}
