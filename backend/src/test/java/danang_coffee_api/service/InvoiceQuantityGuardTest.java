package danang_coffee_api.service;

import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.service.admin.AdminInvoiceStatisticService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class InvoiceQuantityGuardTest {
    @Test
    void invoiceCorrectionCannotRecordMorePreparedUnits() {
        var orders = mock(OrderDetailRepository.class);
        var invoices = new AdminInvoiceStatisticService(orders, null, null, null, null);
        var update = Map.<String, Object>of("reason", "Sửa thông tin", "items",
                List.of(Map.of("id", 23, "quantity", 5)));

        var error = assertThrows(IllegalArgumentException.class, () -> invoices.updateInvoice(19, update));
        assertTrue(error.getMessage().contains("Không sửa số lượng món"));
        verifyNoInteractions(orders);
    }

    @Test
    void invoiceMutationsDoNotAffectAnUnpaidOrder() {
        var orders = mock(OrderDetailRepository.class);
        var invoices = new AdminInvoiceStatisticService(orders, null, null, null, null);
        ReflectionTestUtils.setField(invoices, "entityManager", mock(EntityManager.class));
        var order = new OrderDetail();
        order.setPaymentStatus(PaymentStatus.UNPAID);
        when(orders.findById(19)).thenReturn(Optional.of(order));

        assertThrows(IllegalStateException.class, () -> invoices.updateInvoice(19, Map.of("reason", "Sửa ghi chú")));
        assertThrows(IllegalStateException.class, () -> invoices.deleteInvoice(19, "Kiểm tra chặn đơn chưa thanh toán"));
        verify(orders, never()).save(order);
        verify(orders, never()).deleteOrderById(19);
    }
}
