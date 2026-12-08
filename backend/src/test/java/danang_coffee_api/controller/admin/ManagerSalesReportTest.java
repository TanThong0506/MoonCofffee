package danang_coffee_api.controller.admin;

import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.dto.response.admin.ManagerSalesResponse;
import danang_coffee_api.repository.CashVoucherRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailItemToppingRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.admin.AdminInvoiceStatisticService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.authorization.method.AuthorizationManagerBeforeMethodInterceptor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class ManagerSalesReportTest {
    private static final LocalDate MONDAY = LocalDate.of(2025, 12, 29);
    private final AdminInvoiceStatisticService sales = mock(AdminInvoiceStatisticService.class);
    private final AdminInvoiceStatisticController controller = securedController();

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void managerWithoutRevenuePermissionCanRequestASelectedDateRange() {
        signIn("ROLE_MANAGER", "INVOICE_VIEW");
        var report = new ManagerSalesResponse(List.of(new ManagerSalesResponse.InvoiceRow(42, "DINE_IN", "CASH", "PAID",
                MONDAY.atStartOfDay(), "Bàn 01", BigDecimal.valueOf(42000))), List.of(new ManagerSalesResponse.Day(MONDAY,
                List.of(new ManagerSalesResponse.ProductCount(1, null, "Cà phê", 3L)),
                List.of(new ManagerSalesResponse.ToppingCount(1, "Trân châu", 2L)))));
        LocalDate end = LocalDate.of(2026, 1, 8);
        when(sales.getManagerSales(MONDAY, end, true)).thenReturn(report);

        assertThat(controller.getManagerSales(MONDAY, end).getBody()).isEqualTo(report);
        verify(sales).getManagerSales(MONDAY, end, true);
        var payload = new ObjectMapper().findAndRegisterModules().valueToTree(report);
        assertThat(payload.path("invoices").get(0).path("finalAmount").intValue()).isEqualTo(42000);
        assertThat(payload.toString()).doesNotContain("revenue", "Revenue");
        assertThat(payload.path("days").toString()).doesNotContain("Amount", "price").contains("totalQuantity");
    }

    @Test
    void managerWithoutInvoicePermissionCanOnlyRequestProductStatistics() {
        signIn("ROLE_MANAGER");
        var report = new ManagerSalesResponse(List.of(), List.of(new ManagerSalesResponse.Day(MONDAY, List.of(), List.of())));
        when(sales.getManagerSales(MONDAY, MONDAY, false)).thenReturn(report);

        assertThat(controller.getManagerSales(MONDAY, MONDAY).getBody()).isEqualTo(report);
        verify(sales).getManagerSales(MONDAY, MONDAY, false);
        assertThatThrownBy(() -> controller.getManagerInvoice(42, MONDAY, MONDAY)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> controller.getInvoiceDetail(42)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void invalidDateRangeNeverQueriesSales() {
        signIn("ROLE_MANAGER");

        assertThatThrownBy(() -> controller.getManagerSales(MONDAY.plusDays(1), MONDAY)).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(sales);
    }

    @Test
    void managerCannotUseBroaderRevenueEndpointsWithLegacyPermission() {
        signIn("ROLE_MANAGER", "REVENUE_VIEW", "INVOICE_VIEW", "INVOICE_UPDATE", "INVOICE_DELETE");

        assertThatThrownBy(() -> controller.getSummary(null, null)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> controller.getRevenueChart(MONDAY, MONDAY.plusMonths(1))).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> controller.getTopProducts(MONDAY, MONDAY.plusMonths(1))).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(sales);
    }

    @Test
    void ownerAndManagerRequireIndependentInvoicePermissions() {
        for (String role : List.of("ROLE_OWNER", "ROLE_MANAGER")) {
            signIn(role, "INVOICE_UPDATE", "INVOICE_DELETE");
            assertThatThrownBy(() -> controller.getInvoiceDetail(42)).isInstanceOf(AccessDeniedException.class);
            assertThatThrownBy(() -> controller.updateInvoice(42, Map.of())).isInstanceOf(AccessDeniedException.class);
            assertThatThrownBy(() -> controller.deleteInvoice(42, "Kiểm tra quyền", null)).isInstanceOf(AccessDeniedException.class);

            signIn(role, "INVOICE_VIEW");
            assertThat(controller.getInvoicesByDate(MONDAY, MONDAY).getStatusCode().value()).isEqualTo(200);
            assertThat(controller.getInvoiceDetail(42).getStatusCode().value()).isEqualTo(200);
            assertThatThrownBy(() -> controller.updateInvoice(42, Map.of())).isInstanceOf(AccessDeniedException.class);
            assertThatThrownBy(() -> controller.deleteInvoice(42, "Kiểm tra quyền", null)).isInstanceOf(AccessDeniedException.class);

            signIn(role, "INVOICE_VIEW", "INVOICE_UPDATE");
            assertThat(controller.updateInvoice(42, Map.of("reason", "Chỉnh sửa ghi chú")).getStatusCode().value()).isEqualTo(200);
            assertThatThrownBy(() -> controller.deleteInvoice(42, "Kiểm tra quyền", null)).isInstanceOf(AccessDeniedException.class);

            signIn(role, "INVOICE_VIEW", "INVOICE_DELETE");
            assertThat(controller.deleteInvoice(42, "Đã ghi trùng", null).getStatusCode().value()).isEqualTo(200);
            assertThatThrownBy(() -> controller.updateInvoice(42, Map.of())).isInstanceOf(AccessDeniedException.class);
        }
    }

    @Test
    void adminCanReadAndManageInvoicesWithoutExplicitGrants() {
        signIn("ROLE_ADMIN");
        assertThat(controller.getInvoiceDetail(42).getStatusCode().value()).isEqualTo(200);
        assertThat(controller.updateInvoice(42, Map.of("reason", "Chỉnh sửa ghi chú")).getStatusCode().value()).isEqualTo(200);
        assertThat(controller.deleteInvoice(42, null, Map.of("reason", "Đã ghi trùng")).getStatusCode().value()).isEqualTo(200);
        verify(sales).deleteInvoice(42, "Đã ghi trùng");
    }

    @Test
    void invoiceEndpointReturns404WhenInvoiceIsOutsideTheRequestedDates() {
        signIn("ROLE_MANAGER", "INVOICE_VIEW");
        when(sales.findManagerInvoice(42, MONDAY, MONDAY)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> controller.getManagerInvoice(42, MONDAY, MONDAY)).isInstanceOfSatisfying(ResponseStatusException.class,
                error -> assertThat(error.getStatusCode().value()).isEqualTo(404));
    }

    @Test
    void invoiceDetailsUseEffectivePaymentDateAndExcludeUnpaidOrders() {
        var repository = mock(OrderDetailRepository.class);
        var toppings = mock(OrderDetailItemToppingRepository.class);
        var service = new AdminInvoiceStatisticService(repository, mock(OrderDetailItemRepository.class),
                toppings, mock(CashVoucherRepository.class), mock(AuditLogService.class));
        var header = mock(OrderDetailRepository.InvoiceProjection.class);
        when(repository.findInvoiceSummaryById(42)).thenReturn(Optional.of(header));
        when(header.getId()).thenReturn(42);
        when(header.getPaymentStatus()).thenReturn("PAID");
        when(header.getStartTime()).thenReturn(MONDAY.atStartOfDay());
        when(header.getPaymentTime()).thenReturn(MONDAY.plusDays(7).atStartOfDay());

        assertThat(service.findManagerInvoice(42, MONDAY, MONDAY.plusDays(6))).isEmpty();
        verify(repository, never()).findInvoiceItemsByOrderId(42);

        when(header.getPaymentTime()).thenReturn(null);
        when(header.getTotalAmount()).thenReturn(BigDecimal.valueOf(45000));
        when(header.getFinalAmount()).thenReturn(BigDecimal.valueOf(42000));
        var item = mock(OrderDetailRepository.InvoiceItemProjection.class);
        when(item.getId()).thenReturn(7);
        when(item.getPrice()).thenReturn(BigDecimal.valueOf(40000));
        when(repository.findInvoiceItemsByOrderId(42)).thenReturn(List.of(item));
        var topping = mock(OrderDetailItemToppingRepository.ItemToppingProjection.class);
        when(topping.getOrderDetailItemId()).thenReturn(7);
        when(topping.getPrice()).thenReturn(BigDecimal.valueOf(5000));
        when(toppings.findToppingsByItemIds(List.of(7))).thenReturn(List.of(topping));
        assertThat(service.findManagerInvoice(42, MONDAY, MONDAY)).hasValueSatisfying(invoice -> {
            assertThat(invoice.id()).isEqualTo(42);
            assertThat(invoice.totalAmount()).isEqualByComparingTo("45000");
            assertThat(invoice.finalAmount()).isEqualByComparingTo("42000");
            assertThat(invoice.items()).singleElement().satisfies(line -> {
                assertThat(line.price()).isEqualByComparingTo("40000");
                assertThat(line.toppings()).singleElement().satisfies(addition ->
                        assertThat(addition.price()).isEqualByComparingTo("5000"));
            });
        });

        when(header.getPaymentStatus()).thenReturn("UNPAID");
        assertThat(service.findManagerInvoice(42, MONDAY, MONDAY.plusDays(6))).isEmpty();
    }

    @Test
    void ownersKeepExistingRevenuePermissionAndCashiersCannotOpenManagerStatistics() {
        signIn("ROLE_OWNER", "REVENUE_VIEW");
        controller.getSummary(MONDAY, MONDAY.plusMonths(1));
        verify(sales).getDashboardSummary(MONDAY, MONDAY.plusMonths(1));
        assertThatThrownBy(() -> controller.getManagerInvoice(42, MONDAY, MONDAY)).isInstanceOf(AccessDeniedException.class);

        signIn("ROLE_CASHIER");
        assertThatThrownBy(() -> controller.getManagerSales(MONDAY, MONDAY)).isInstanceOf(AccessDeniedException.class);
    }

    private AdminInvoiceStatisticController securedController() {
        var proxyFactory = new ProxyFactory(new AdminInvoiceStatisticController(sales));
        proxyFactory.addAdvisor(AuthorizationManagerBeforeMethodInterceptor.preAuthorize());
        return (AdminInvoiceStatisticController) proxyFactory.getProxy();
    }

    private void signIn(String... authorities) {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("staff", null, authorities));
    }
}
