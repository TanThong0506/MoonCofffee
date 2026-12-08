package danang_coffee_api.service.public_api;

import danang_coffee_api.entity.Area;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CustomerInvoiceMappingTest {
    @Mock private OrderDetailItemRepository items;
    @InjectMocks private PublicOrderSupport support;

    @Test
    void includesAreaTableAndActualPaymentMethod() {
        var table = CoffeeTable.builder().tableName("Bàn 01")
                .area(Area.builder().areaName("Tầng trệt").build()).build();
        var order = OrderDetail.builder().id(17).table(table).orderType(OrderType.DINE_IN)
                .paymentStatus(PaymentStatus.PAID).paymentMethod(PaymentMethod.PAYPAL).build();
        when(items.findByOrderDetail_Id(17)).thenReturn(List.of());

        var receipt = support.mapDetailToResponse(order);

        assertEquals("Bàn 01", receipt.getTableLabel());
        assertEquals("Tầng trệt", receipt.getAreaName());
        assertEquals("PAYPAL", receipt.getPaymentMethod());
    }

    @Test
    void retainsUnknownPaymentMethodForOldPaidOrders() {
        var order = OrderDetail.builder().id(18).orderType(OrderType.TAKEAWAY)
                .paymentStatus(PaymentStatus.PAID).build();
        when(items.findByOrderDetail_Id(18)).thenReturn(List.of());

        var receipt = support.mapDetailToResponse(order);

        assertNull(receipt.getPaymentMethod());
        assertNull(receipt.getAreaName());
        assertNull(receipt.getTableLabel());
    }
}
