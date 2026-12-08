package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.controller.staff.cashier.CashierInvoiceController;
import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.TakeawayOrderHistory;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.service.public_api.EmailService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.authorization.method.AuthorizationManagerBeforeMethodInterceptor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class InvoiceDeliveryServiceTest {
    private static final String ADDRESS = "guest@example.test";

    private final EntityManager entityManager = mock(EntityManager.class);
    private final OrderDetailItemRepository items = mock(OrderDetailItemRepository.class);
    private final CashierInvoiceService invoices = mock(CashierInvoiceService.class);
    private final EmailService email = mock(EmailService.class);
    private final PlatformTransactionManager transactions = mock(PlatformTransactionManager.class);
    private final InvoiceDeliveryService service = new InvoiceDeliveryService(entityManager, items, invoices, transactions, email);

    @Test
    void assignsGuestReceiptEmailAndSendsTheVoucherOnTheAttachment() {
        OrderDetail order = atTable();
        var invoice = InvoiceResponse.builder().orderId(41).voucherCode("MOON10")
                .finalAmount(new BigDecimal("45000"))
                .items(List.of(InvoiceResponse.InvoiceItem.builder().productName("Cà phê <sữa>").quantity(1).build()))
                .build();
        when(invoices.generateInvoice(order)).thenReturn(invoice);
        when(transactions.getTransaction(any())).thenReturn(new SimpleTransactionStatus());

        service.send(41, ADDRESS);

        assertThat(order.getInvoiceEmail()).isEqualTo(ADDRESS);
        assertThat(order.getCustomer()).isNull();
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        var attachment = org.mockito.ArgumentCaptor.forClass(byte[].class);
        verify(email).sendInvoiceEmail(eq(ADDRESS), eq(41), attachment.capture());
        assertThat(new String(attachment.getValue(), StandardCharsets.UTF_8))
                .contains("MOON10", "Cà phê &lt;sữa&gt;", "45.000");
        invoice.setVoucherCode(null);
        assertThat(InvoiceDeliveryService.renderReceipt(invoice)).contains("Không áp dụng");
    }

    @Test
    void rejectsClearedTablesAndPreviousSessions() {
        OrderDetail order = atTable();
        CoffeeTable table = order.getTable();
        table.setStatus(TableStatus.EMPTY);
        assertThatThrownBy(() -> service.getRecipient(41))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("đã kết thúc");

        table.setStatus(TableStatus.OCCUPIED);
        table.setSessionStartTime(order.getStartTime().plusSeconds(1));
        assertThatThrownBy(() -> service.getRecipient(41))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("đã kết thúc");
        verifyNoInteractions(email);
    }

    @Test
    void allowsPaidTakeawayUntilDelivery() {
        OrderDetail order = OrderDetail.builder().id(42).orderType(OrderType.TAKEAWAY)
                .paymentStatus(PaymentStatus.PAID).invoiceEmail(ADDRESS).build();
        when(entityManager.find(OrderDetail.class, 42)).thenReturn(order);
        when(items.findByOrderDetail_Id(42)).thenReturn(List.of(
                OrderDetailItem.builder().status(OrderItemStatus.COMPLETED).build()));
        assertThat(service.getRecipient(42)).isEqualTo(ADDRESS);

        when(entityManager.find(TakeawayOrderHistory.class, 42))
                .thenReturn(new TakeawayOrderHistory(order, LocalDateTime.now()));
        assertThatThrownBy(() -> service.getRecipient(42))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("đã kết thúc");
    }

    @Test
    void onlyManagerCanReadOrSendTheRecipient() {
        InvoiceDeliveryService delivery = mock(InvoiceDeliveryService.class);
        ProxyFactory proxy = new ProxyFactory(new CashierInvoiceController(mock(CashierService.class), delivery));
        proxy.setProxyTargetClass(true);
        proxy.addAdvisor(AuthorizationManagerBeforeMethodInterceptor.preAuthorize());
        CashierInvoiceController controller = (CashierInvoiceController) proxy.getProxy();
        var request = new CashierInvoiceController.InvoiceEmailRequest(ADDRESS);
        try {
            for (String role : List.of("ADMIN", "OWNER", "WAITER", "CASHIER")) {
                authenticate(role);
                assertThatThrownBy(() -> controller.getInvoiceEmail(41)).isInstanceOf(AccessDeniedException.class);
                assertThatThrownBy(() -> controller.sendInvoiceEmail(41, request)).isInstanceOf(AccessDeniedException.class);
            }
            verifyNoInteractions(delivery);
            authenticate("MANAGER");
            controller.getInvoiceEmail(41);
            controller.sendInvoiceEmail(41, request);
            verify(delivery).getRecipient(41);
            verify(delivery).send(41, ADDRESS);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    private OrderDetail atTable() {
        LocalDateTime opened = LocalDateTime.of(2026, 11, 30, 14, 0);
        CoffeeTable table = CoffeeTable.builder().id(1).status(TableStatus.OCCUPIED)
                .sessionStartTime(opened).build();
        OrderDetail order = OrderDetail.builder().id(41).table(table).orderType(OrderType.DINE_IN)
                .startTime(opened.plusMinutes(1)).paymentStatus(PaymentStatus.PAID).build();
        when(entityManager.find(OrderDetail.class, 41)).thenReturn(order);
        return order;
    }

    private void authenticate(String role) {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("staff", null, "ROLE_" + role));
    }
}
