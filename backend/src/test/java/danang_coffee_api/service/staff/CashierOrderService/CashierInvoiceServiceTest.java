package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.entity.Area;
import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.AttendanceRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Answers.RETURNS_SELF;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class CashierInvoiceServiceTest {
    @Test
    @SuppressWarnings("unchecked")
    void openShiftIncludesOtherCashiersAndAutomaticPayPalAndCanOpenTheirDetails() {
        var orders = mock(OrderDetailRepository.class);
        var items = mock(OrderDetailItemRepository.class);
        var support = mock(CashierService.CashierSupport.class);
        var attendance = mock(AttendanceRepository.class);
        var entityManager = mock(EntityManager.class);
        TypedQuery<OrderDetail> listQuery = mock(TypedQuery.class, RETURNS_SELF);
        TypedQuery<OrderDetail> detailQuery = mock(TypedQuery.class, RETURNS_SELF);
        var cashier = User.builder().id(4L).role(new Role(4, "CASHIER")).build();
        var otherCashier = User.builder().id(9L).fullName("Thu ngân ca trước").build();
        LocalDateTime opened = LocalDateTime.now().minusMinutes(30);
        var shift = new Attendance();
        shift.setCheckIn(opened);
        shift.setShiftDate(LocalDate.now());
        var cashOrder = OrderDetail.builder().id(37).startTime(opened.minusMinutes(10))
                .paymentTime(opened.plusMinutes(15)).paymentMethod(PaymentMethod.CASH)
                .paymentStatus(PaymentStatus.PAID).cashier(otherCashier).build();
        var paypalOrder = OrderDetail.builder().id(38).startTime(opened.plusMinutes(6))
                .paymentTime(opened.plusMinutes(20)).paymentMethod(PaymentMethod.PAYPAL)
                .paymentStatus(PaymentStatus.PAID_ADVANCE).build();
        var item = OrderDetailItem.builder().id(8).status(OrderItemStatus.SERVED).build();
        when(support.resolveStaff(null)).thenReturn(cashier);
        when(attendance.findByUserIdAndCheckOutIsNullAndCheckInIsNotNullOrderByCheckInDesc(4L))
                .thenReturn(List.of(shift));
        when(entityManager.createQuery(argThat(query -> query != null && query.contains("ORDER BY")
                && includesShiftInvoiceFilter(query)), eq(OrderDetail.class))).thenReturn(listQuery);
        when(entityManager.createQuery(argThat(query -> query != null && query.endsWith("AND o.id = :id")
                && includesShiftInvoiceFilter(query)), eq(OrderDetail.class))).thenReturn(detailQuery);
        when(listQuery.getResultList()).thenReturn(List.of(paypalOrder, cashOrder));
        when(detailQuery.getResultStream()).thenReturn(Stream.of(cashOrder), Stream.empty());
        when(items.findByOrderDetail_Id(37)).thenReturn(List.of(item));
        when(support.resolveItemDisplayName(null, null)).thenReturn("Cà phê");
        var service = new CashierInvoiceService(orders, items, support, new CashierShiftService(attendance));
        ReflectionTestUtils.setField(service, "entityManager", entityManager);

        var result = service.getCurrentShiftInvoices();
        assertEquals(opened, result.openedAt());
        assertTrue(result.asOf().isAfter(paypalOrder.getPaymentTime()));
        assertEquals(List.of(38, 37), result.invoices().stream().map(invoice -> invoice.getOrderId()).toList());
        verify(listQuery).setParameter("opened", opened);
        verify(listQuery).setParameter("now", result.asOf());
        verify(listQuery).setParameter("fullyPaid", PaymentStatus.FULLY_PAID);
        verifyNoInteractions(items);

        var detail = service.getInvoiceByOrderId(37, null, "ORDER_DETAIL");
        assertEquals(9L, detail.getCashierId());
        assertEquals("SERVED", detail.getItems().getFirst().getStatus());
        assertThrows(AccessDeniedException.class, () -> service.getInvoiceByOrderId(40, null, "ORDER_DETAIL"));
    }

    private static boolean includesShiftInvoiceFilter(String query) {
        return query.contains("o.paymentStatus IN :fullyPaid")
                && query.contains("COALESCE(o.paymentTime, o.startTime) BETWEEN :opened AND :now")
                && !query.contains(":staff");
    }

    @Test
    void cashierCannotReadHistoryOrAnInvoiceByIdAfterTheirShiftCloses() {
        var orders = mock(OrderDetailRepository.class);
        var orderItems = mock(OrderDetailItemRepository.class);
        var support = mock(CashierService.CashierSupport.class);
        var attendance = mock(AttendanceRepository.class);
        var role = new Role();
        role.setRoleName("CASHIER");
        var cashier = User.builder().id(4L).role(role).build();
        when(support.resolveStaff(null)).thenReturn(cashier);
        var service = new CashierInvoiceService(orders, orderItems, support, new CashierShiftService(attendance));

        assertThrows(AccessDeniedException.class, service::getCurrentShiftInvoices);
        assertThrows(AccessDeniedException.class, () -> service.getInvoiceByOrderId(37, null, "ORDER_DETAIL"));
        verifyNoInteractions(orders, orderItems);
    }

    @Test
    void unpaidAndPartiallyPaidOrdersCannotBeOpenedAsInvoices() {
        var orders = mock(OrderDetailRepository.class);
        var orderItems = mock(OrderDetailItemRepository.class);
        var service = new CashierInvoiceService(orders, orderItems, mock(CashierService.CashierSupport.class),
                mock(CashierShiftService.class));
        when(orders.findById(37)).thenReturn(Optional.of(OrderDetail.builder().id(37)
                .paymentStatus(PaymentStatus.UNPAID).build()));
        when(orders.findById(38)).thenReturn(Optional.of(OrderDetail.builder().id(38)
                .paymentStatus(PaymentStatus.PARTIALLY_PAID).build()));

        assertThrows(IllegalArgumentException.class, () -> service.getInvoiceByOrderId(37, null, "ORDER_DETAIL"));
        assertThrows(IllegalArgumentException.class, () -> service.getInvoiceByOrderId(38, null, "ORDER_DETAIL"));
        assertThrows(IllegalArgumentException.class, () -> service.getInvoiceByOrderId(37, null, "ORDER_TABLE"));
        verifyNoInteractions(orderItems);
    }

    @Test
    void includesVoucherAndServedItemDetailsInHistoricalInvoice() {
        var orders = mock(OrderDetailRepository.class);
        var orderItems = mock(OrderDetailItemRepository.class);
        var support = mock(CashierService.CashierSupport.class);
        var table = CoffeeTable.builder().tableName("Bàn 2")
                .area(Area.builder().areaName("Tầng 1").build()).build();
        var order = OrderDetail.builder().id(37).table(table).paymentStatus(PaymentStatus.PAID)
                .voucher(Voucher.builder().code("GOLD20").build())
                .totalAmount(new BigDecimal("100000")).finalAmount(new BigDecimal("80000")).build();
        var product = new Product();
        var item = OrderDetailItem.builder().id(8).product(product).quantity(2).sizeName("L")
                .price(new BigDecimal("45000")).note("Ít đá").status(OrderItemStatus.SERVED).build();
        var topping = TableMapResponse.ToppingItemResponse.builder()
                .toppingName("Thạch").price(new BigDecimal("5000")).quantity(1).build();
        when(orders.findById(37)).thenReturn(Optional.of(order));
        when(orderItems.findByOrderDetail_Id(37)).thenReturn(List.of(item));
        when(support.resolveItemDisplayName(product, null)).thenReturn("Cà phê");
        when(support.fetchDetailItemToppings(List.of(8))).thenReturn(Map.of(8, List.of(topping)));

        var invoice = new CashierInvoiceService(orders, orderItems, support,
                mock(CashierShiftService.class)).getInvoiceByOrderId(37, null, "ORDER_DETAIL");

        assertEquals("Tầng 1", invoice.getAreaName());
        assertEquals("GOLD20", invoice.getVoucherCode());
        assertEquals(new BigDecimal("20000"), invoice.getDiscountAmount());
        assertEquals(1, invoice.getItems().size());
        var detail = invoice.getItems().getFirst();
        assertEquals(8, detail.getItemId());
        assertEquals("Cà phê (L) [+Thạch]", detail.getProductName());
        assertEquals("SERVED", detail.getStatus());
        assertEquals("Ít đá", detail.getNote());
        assertEquals(new BigDecimal("100000"), detail.getSubTotal());
    }

    @Test
    void paidInAdvanceOrderIsAnInvoiceWhileItemsStillWaitForPreparation() {
        var orders = mock(OrderDetailRepository.class);
        var orderItems = mock(OrderDetailItemRepository.class);
        var support = mock(CashierService.CashierSupport.class);
        var service = new CashierInvoiceService(orders, orderItems, support, mock(CashierShiftService.class));
        var order = OrderDetail.builder().id(39).paymentStatus(PaymentStatus.PAID_ADVANCE).build();
        var product = new Product();
        var pendingItem = OrderDetailItem.builder().id(9).product(product).status(OrderItemStatus.PENDING).build();
        when(orders.findById(39)).thenReturn(Optional.of(order));
        when(orderItems.findByOrderDetail_Id(39)).thenReturn(List.of(pendingItem));
        when(support.resolveItemDisplayName(product, null)).thenReturn("Cà phê");

        var invoice = service.getInvoiceByOrderId(39, null, "ORDER_DETAIL");

        assertEquals("PAID_ADVANCE", invoice.getPaymentStatus());
        assertEquals("PENDING", invoice.getItems().getFirst().getStatus());
    }
}
