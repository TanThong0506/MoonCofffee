package danang_coffee_api.service.staff.StaffAttendance;

import danang_coffee_api.dto.request.public_api.OrderRequest;
import danang_coffee_api.dto.response.TableQRStatusResponse;
import danang_coffee_api.entity.Area;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderTableItemRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.ProductSizeRepository;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.ProductStockService;
import danang_coffee_api.service.customer.BookingSupport;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class WaiterOrderDispatchTest {
    @Mock private EntityManager entityManager;
    @Mock private CoffeeTableRepository tables;
    @Mock private OrderTableRepository orders;
    @Mock private OrderTableItemRepository items;
    @Mock private ProductRepository products;
    @Mock private ProductSizeRepository sizes;
    @Mock private OrderSocketNotifications socket;
    @Mock private ProductStockService stock;
    @Mock private BookingSupport bookings;
    @Mock private WaiterSupport support;
    @InjectMocks private WaiterOrderService service;

    @Test
    void staffSendsDineInItemsStraightToTheBarista() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        var table = new CoffeeTable();
        table.setId(4);
        table.setTableName("Bàn 04");
        table.setStatus(TableStatus.EMPTY);
        var area = new Area();
        area.setAreaName("Sân");
        table.setArea(area);
        var product = new Product();
        product.setId(6);
        product.setName("Cà phê");
        product.setPrice(BigDecimal.valueOf(35000));
        var line = new OrderRequest.OrderItemRequest();
        line.setProductId(6);
        line.setQuantity(1);
        var request = new OrderRequest();
        request.setItems(List.of(line));

        when(support.checkWaiterAttendance(10L)).thenReturn(User.builder().id(10L).build());
        when(tables.findById(4)).thenReturn(Optional.of(table));
        when(bookings.getTableOrderAvailability(eq(4), any())).thenReturn(TableQRStatusResponse.builder().isAvailable(true).build());
        when(orders.save(any(OrderTable.class))).thenAnswer(call -> {
            OrderTable saved = call.getArgument(0);
            saved.setId(91);
            return saved;
        });
        when(products.findById(6)).thenReturn(Optional.of(product));
        when(sizes.findByProduct_IdAndSizeNameIgnoreCase(eq(6), anyString())).thenReturn(Optional.empty());
        when(items.save(any(OrderTableItem.class))).thenAnswer(call -> call.getArgument(0));
        when(support.resolveStaffName(any())).thenReturn("Nhân viên");

        service.orderForTable(4, request, 10L);

        assertThat(table.getStatus()).isEqualTo(TableStatus.OCCUPIED);
        verify(items).save(argThat(item -> item.getStatus() == OrderItemStatus.PENDING));
        verify(socket).convertAndSend(eq("/topic/bartender"), argThat(event -> event instanceof Map<?, ?> payload
                && "NEW_ORDER".equals(payload.get("type")) && "ORDER_TABLE".equals(payload.get("source"))
                && Integer.valueOf(91).equals(payload.get("orderId")) && "Bàn 04".equals(payload.get("tableName"))
                && "Sân".equals(payload.get("areaName"))));
    }
}
