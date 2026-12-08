package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.controller.staff.common.StaffActivityController;
import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.service.public_api.OrderPaymentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class StaffPaymentStatusTest {
    @Mock private OrderPaymentService payments;
    @Mock private CashierInvoiceService invoices;
    @Mock private EntityManager entityManager;
    @InjectMocks private StaffActivityService activity;

    private final User cashier = User.builder().id(4L).role(new Role(4, "CASHIER")).build();

    @BeforeEach
    void injectEntityManager() {
        ReflectionTestUtils.setField(activity, "em", entityManager);
    }

    @Test
    void cashierCanTrackTheMatchingPendingQrWithoutAccessToItsInvoice() throws Exception {
        when(payments.resolveCashPaymentActor()).thenReturn(cashier);
        when(entityManager.find(OrderDetail.class, 37)).thenReturn(OrderDetail.builder()
                .id(37).paymentStatus(PaymentStatus.UNPAID).paypalOrderId("PAYPAL-37").build());

        MockMvcBuilders.standaloneSetup(new StaffActivityController(activity, null)).build()
                .perform(get("/api/v1/staff/common/activity/orders/37/payment-status")
                        .header("X-PayPal-Order-Id", "PAYPAL-37"))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.orderId").value(37))
                .andExpect(jsonPath("$.paymentStatus").value("UNPAID"))
                .andExpect(jsonPath("$.paypalPending").value(true))
                .andExpect(jsonPath("$.invoice").doesNotExist());

        verifyNoInteractions(invoices);
    }

    @Test
    void mismatchedQrReportsThatItEndedWithoutExposingOrderDetails() {
        when(payments.resolveCashPaymentActor()).thenReturn(cashier);
        when(entityManager.find(OrderDetail.class, 37)).thenReturn(OrderDetail.builder()
                .id(37).paymentStatus(PaymentStatus.PAID).paypalOrderId("CURRENT-QR").build());

        assertThat(activity.paymentStatus(37, "OLD-QR"))
                .hasSize(3)
                .containsEntry("orderId", 37)
                .containsEntry("qrCurrent", false)
                .containsEntry("paypalPending", false);
        verifyNoInteractions(invoices);
    }

    @Test
    void paidQrStillRespectsInvoicePermission() {
        when(payments.resolveCashPaymentActor()).thenReturn(cashier);
        var order = OrderDetail.builder().id(37).paymentStatus(PaymentStatus.PAID).paypalOrderId("PAYPAL-37").build();
        when(entityManager.find(OrderDetail.class, 37)).thenReturn(order);
        when(invoices.findOrderForStaff(37, cashier))
                .thenThrow(new AccessDeniedException("Hóa đơn ngoài ca"));

        assertThat(activity.paymentStatus(37, "PAYPAL-37"))
                .containsEntry("paymentStatus", "PAID")
                .containsEntry("paypalPending", false)
                .doesNotContainKey("invoice");
    }

    @Test
    void paidQrIncludesTheInvoiceForItsCashier() {
        when(payments.resolveCashPaymentActor()).thenReturn(cashier);
        var order = OrderDetail.builder().id(37).paymentStatus(PaymentStatus.PAID).paypalOrderId("PAYPAL-37").build();
        var invoice = InvoiceResponse.builder().orderId(37).paymentStatus("PAID").build();
        when(entityManager.find(OrderDetail.class, 37)).thenReturn(order);
        when(invoices.findOrderForStaff(37, cashier)).thenReturn(order);
        when(invoices.generateInvoice(order)).thenReturn(invoice);

        assertThat(activity.paymentStatus(37, "PAYPAL-37")).containsEntry("invoice", invoice);
    }

    @Test
    void cashierWithAClosedShiftCannotPollPaymentByToken() {
        when(payments.resolveCashPaymentActor()).thenThrow(new AccessDeniedException("Bạn chưa mở ca"));

        assertThatThrownBy(() -> activity.paymentStatus(37, "PAYPAL-37")).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(entityManager, invoices);
    }
}
