package danang_coffee_api.service.public_api;

import com.paypal.core.PayPalHttpClient;
import com.paypal.http.HttpResponse;
import com.paypal.orders.Order;
import com.paypal.orders.OrdersGetRequest;
import com.paypal.orders.PurchaseUnit;
import com.paypal.orders.PaymentCollection;
import com.paypal.orders.OrdersCaptureRequest;
import com.paypal.orders.Money;
import com.paypal.orders.Capture;
import com.paypal.orders.AmountWithBreakdown;
import danang_coffee_api.dto.response.customer.CustomerOrderResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.ManagementActivityNotifications;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.staff.CashierOrderService.CashierInvoiceService;
import danang_coffee_api.service.staff.CashierOrderService.CashierShiftService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderActivityPaymentTest {
    @Mock private EntityManager entityManager;
    @Mock private UserRepository userRepository;
    @Mock private AttendanceRepository attendanceRepository;
    @Mock private CoffeeTableRepository coffeeTableRepository;
    @Mock private OrderDetailRepository orderDetailRepository;
    @Mock private OrderDetailItemRepository orderDetailItemRepository;
    @Mock private BookingRepository bookingRepository;
    @Mock private PublicOrderSupport orderSupport;
    @Mock private CashierShiftService cashierShifts;
    @Mock private CashierInvoiceService invoiceService;
    @Mock private ManagementActivityNotifications managementActivity;
    @Mock private OrderSocketNotifications orderSocket;
    @Mock private TakeawayAccess takeawayAccess;
    @Mock private SimpMessagingTemplate messagingTemplate;
    @Mock private PayPalHttpClient payPalHttpClient;
    @Mock private HttpResponse<Order> paypalResponse;
    @Mock private AuditLogService auditLogService;
    @InjectMocks private OrderPaymentService payment;

    @BeforeEach
    void wirePersistenceContext() {
        ReflectionTestUtils.setField(payment, "entityManager", entityManager);
    }

    @AfterEach
    void clearContexts() {
        SecurityContextHolder.clearContext();
        if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.clearSynchronization();
    }

    @Test
    void waiterCancelsOnlyTheSelectedCashRequestAndCanReopenTheTable() {
        signIn("WAITER", 3);
        when(attendanceRepository.existsByUserIdAndCheckOutIsNull(7L)).thenReturn(true);
        var table = new CoffeeTable();
        table.setId(4);
        table.setTableName("Bàn 04");
        table.setStatus(TableStatus.PAYMENT_REQUESTED);
        var requested = unpaidTableOrder(41, table, true);
        var otherUnpaid = unpaidTableOrder(42, table, false);
        when(coffeeTableRepository.findById(4)).thenReturn(Optional.of(table));
        when(orderSupport.findCurrentUnpaidBills(table)).thenReturn(List.of(requested, otherUnpaid));
        when(orderSupport.getFullTableName(table)).thenReturn("Bàn 04");

        payment.cancelStaffCashRequest(4, 41);

        assertThat(requested.hasCashPaymentRequest()).isFalse();
        assertThat(requested.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(otherUnpaid.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(table.getStatus()).isEqualTo(TableStatus.OCCUPIED);
        verify(orderDetailRepository, never()).delete(any());
        verify(orderSocket).convertAndSend(eq("/topic/table/4"), argThat(event -> event instanceof Map<?, ?> payload
                && "PAYMENT_REQUEST_CANCELLED".equals(payload.get("type")) && Integer.valueOf(41).equals(payload.get("orderId"))));
    }

    @Test
    void waiterCannotConfirmCashCollection() {
        signIn("WAITER", 3);
        when(attendanceRepository.existsByUserIdAndCheckOutIsNull(7L)).thenReturn(true);
        assertThatThrownBy(() -> payment.confirmCashPayment(41, null, null, null, BigDecimal.ZERO, null))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(entityManager, orderDetailRepository);
    }

    @Test
    void customerCanRequestCashImmediatelyAfterSubmitting() {
        var order = OrderDetail.builder().id(8).orderType(OrderType.TAKEAWAY).paymentStatus(PaymentStatus.UNPAID)
                .takeawayAccessHash("token-hash").build();
        when(entityManager.find(OrderDetail.class, 8)).thenReturn(order);
        when(orderDetailItemRepository.findByOrderDetail_Id(8)).thenReturn(List.of(
                OrderDetailItem.builder().status(OrderItemStatus.PENDING).build()));
        when(orderSupport.getCustomerDisplayName(null, 8)).thenReturn("Khách vãng lai");
        when(orderSupport.mapDetailToResponse(order)).thenReturn(CustomerOrderResponse.builder().id(8).build());
        TransactionSynchronizationManager.initSynchronization();

        assertThat(payment.requestTakeawayCash(8, "token").getId()).isEqualTo(8);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(order.getPaymentMethod()).isEqualTo(PaymentMethod.CASH);
        assertThat(order.getTakeawayConfirmedAt()).isNull();
        verify(takeawayAccess).requireOrderAccess(order, "token");
    }

    @Test
    void cashierCashConfirmationDispatchesOnlyThePaidTakeawayAfterCommit() {
        User cashier = signIn("CASHIER", 4);
        var order = OrderDetail.builder().id(51).orderType(OrderType.TAKEAWAY).paymentStatus(PaymentStatus.UNPAID)
                .takeawayAccessHash("token-hash").build();
        BigDecimal due = BigDecimal.valueOf(45000);
        var item = OrderDetailItem.builder().price(due).quantity(1).status(OrderItemStatus.PENDING).build();
        when(entityManager.find(OrderDetail.class, 51)).thenReturn(order);
        when(orderDetailItemRepository.findByOrderDetail_Id(51)).thenReturn(List.of(item));
        when(orderSupport.calculateDetailItemToppingsUnitPrice(item)).thenReturn(BigDecimal.ZERO);
        TransactionSynchronizationManager.initSynchronization();

        payment.confirmCashPayment(51, null, null, null, BigDecimal.valueOf(50000), due);

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(order.getCashChange()).isEqualByComparingTo("5000");
        assertThat(order.getCashier()).isEqualTo(cashier);
        verifyNoInteractions(messagingTemplate);

        TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
        verify(messagingTemplate).convertAndSend(eq("/topic/bartender"), argThat((Object event) -> event instanceof Map<?, ?> payload
                && "NEW_TAKEAWAY_ORDER".equals(payload.get("type")) && Integer.valueOf(51).equals(payload.get("orderId"))
                && "PAID".equals(payload.get("paymentStatus"))));
    }

    @Test
    void closingStaffQrKeepsTheTakeawayAndItsItemsUnpaid() throws Exception {
        signIn("MANAGER", 2);
        var order = OrderDetail.builder().id(77).orderType(OrderType.TAKEAWAY).paymentStatus(PaymentStatus.UNPAID)
                .paymentMethod(PaymentMethod.PAYPAL).paypalOrderId("CHECKOUT-77").build();
        when(entityManager.find(OrderDetail.class, 77)).thenReturn(order);
        when(orderSupport.getCustomerDisplayName(null, 77)).thenReturn("Khách vãng lai");
        mockRemotePayPal("CREATED");
        TransactionSynchronizationManager.initSynchronization();

        payment.cancelStaffPayPalAttempt(77, "CHECKOUT-77");

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(order.getPaymentMethod()).isNull();
        assertThat(order.getPaypalOrderId()).isNull();
        verifyNoInteractions(orderDetailItemRepository);
        verify(auditLogService).log(eq("CANCEL_PAYPAL_PAYMENT"), eq("order_detail"), eq(77), anyString(), isNull(), isNull());
    }

    @Test
    void cancellingAtPayPalReopensTheTableForOrdering() throws Exception {
        var table = new CoffeeTable();
        table.setId(4);
        table.setStatus(TableStatus.PAYMENT_REQUESTED);
        var order = unpaidTableOrder(77, table, false);
        order.setPaymentMethod(PaymentMethod.PAYPAL);
        order.setPaypalOrderId("CHECKOUT-77");
        when(entityManager.find(OrderDetail.class, 77)).thenReturn(order);
        when(orderSupport.findCurrentUnpaidBills(table)).thenReturn(List.of(order));
        mockRemotePayPal("CREATED");
        TransactionSynchronizationManager.initSynchronization();

        assertThat(payment.cancelPayPalCheckout(77, "CHECKOUT-77")).isTrue();

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(order.getPaypalOrderId()).isNull();
        assertThat(table.getStatus()).isEqualTo(TableStatus.OCCUPIED);
        verifyNoInteractions(orderDetailItemRepository);
    }

    @Test
    void cancellationPreservesTheCurrentCheckoutIfTheTokenIsStaleOrPaymentIsAlreadyApproved() throws Exception {
        var order = OrderDetail.builder().id(77).paymentStatus(PaymentStatus.UNPAID)
                .paymentMethod(PaymentMethod.PAYPAL).paypalOrderId("CHECKOUT-77").build();
        when(entityManager.find(OrderDetail.class, 77)).thenReturn(order);
        mockRemotePayPal("APPROVED");

        assertThatThrownBy(() -> payment.cancelPayPalCheckout(77, "OLD-CHECKOUT"))
                .hasMessageContaining("Mã PayPal của đơn đã thay đổi");
        assertThatThrownBy(() -> payment.cancelPayPalCheckout(77, "CHECKOUT-77"))
                .hasMessageContaining("Chưa thể xác nhận");
        order.setPaymentStatus(PaymentStatus.PAID);
        assertThatThrownBy(() -> payment.cancelPayPalCheckout(77, "CHECKOUT-77"))
                .hasMessageContaining("Đơn không còn ở trạng thái chưa thanh toán");

        assertThat(order.getPaypalOrderId()).isEqualTo("CHECKOUT-77");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        verify(payPalHttpClient).execute(any(OrdersGetRequest.class));
    }

    @Test
    void mobileCheckDoesNotCaptureBeforeBuyerApproval() throws Exception {
        var order = mobileCheckout();
        when(entityManager.find(OrderDetail.class, 77)).thenReturn(order);
        mockRemotePayPal("CREATED");

        var status = payment.checkPublicPayPalPayment(77, "CHECKOUT-77", null);

        assertThat(status.paymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(status.failed()).isFalse();
        verify(payPalHttpClient, never()).execute(any(OrdersCaptureRequest.class));
        verifyNoInteractions(orderDetailRepository);
    }

    @Test
    void mobileCheckCapturesApprovedCheckoutWithoutBrowserCallbackAndIsIdempotent() throws Exception {
        var order = mobileCheckout();
        when(entityManager.find(OrderDetail.class, 77)).thenReturn(order);
        var expectedAmount = new AmountWithBreakdown().currencyCode("USD").value("4.00");
        var capture = new Capture().id("CAPTURE-77").status("COMPLETED")
                .amount(new Money().currencyCode("USD").value("4.00"));
        var approved = new Order().id("CHECKOUT-77").status("APPROVED")
                .purchaseUnits(List.of(new PurchaseUnit().referenceId("ORDER_77").amountWithBreakdown(expectedAmount)));
        var completed = new Order().id("CHECKOUT-77").status("COMPLETED")
                .purchaseUnits(List.of(new PurchaseUnit().referenceId("ORDER_77").amountWithBreakdown(expectedAmount)
                        .payments(new PaymentCollection().captures(List.of(capture)))));
        when(payPalHttpClient.execute(any(OrdersGetRequest.class))).thenReturn(paypalResponse);
        when(paypalResponse.result()).thenReturn(approved).thenReturn(completed);
        TransactionSynchronizationManager.initSynchronization();

        assertThat(payment.checkPublicPayPalPayment(77, "CHECKOUT-77", null).paymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(payment.checkPublicPayPalPayment(77, "CHECKOUT-77", null).paymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(order.getPaypalCaptureId()).isEqualTo("CAPTURE-77");
        verify(payPalHttpClient).execute(any(OrdersCaptureRequest.class));
        verify(payPalHttpClient, times(2)).execute(any(OrdersGetRequest.class));
    }

    @Test
    void mobileCheckRejectsStaleCheckoutAndRespectsGuestTakeawayAccess() {
        var order = mobileCheckout();
        when(entityManager.find(OrderDetail.class, 77)).thenReturn(order);
        assertThatThrownBy(() -> payment.checkPublicPayPalPayment(77, "OLD-CHECKOUT", null))
                .isInstanceOf(IllegalArgumentException.class);

        order.setTakeawayAccessHash("stored-access-hash");
        doThrow(new AccessDeniedException("Không có quyền")).when(takeawayAccess).requireOrderAccess(order, null);
        assertThatThrownBy(() -> payment.checkPublicPayPalPayment(77, "CHECKOUT-77", null))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(payPalHttpClient);
    }

    private static OrderDetail mobileCheckout() {
        return OrderDetail.builder().id(77).orderType(OrderType.DINE_IN).paymentStatus(PaymentStatus.UNPAID)
                .paymentMethod(PaymentMethod.PAYPAL).paypalOrderId("CHECKOUT-77")
                .finalAmount(new BigDecimal("100000")).paypalExpectedVnd(new BigDecimal("100000"))
                .paypalExpectedUsd(new BigDecimal("4.00")).build();
    }

    private void mockRemotePayPal(String status) throws Exception {
        when(payPalHttpClient.execute(any(OrdersGetRequest.class))).thenReturn(paypalResponse);
        when(paypalResponse.result()).thenReturn(new Order().id("CHECKOUT-77").status(status)
                .purchaseUnits(List.of(new PurchaseUnit().referenceId("ORDER_77"))));
    }

    private User signIn(String role, int roleId) {
        var actor = User.builder().id(7L).email("staff@example.test").role(new Role(roleId, role)).isActive(true).build();
        SecurityContextHolder.getContext().setAuthentication(
                new TestingAuthenticationToken(actor.getEmail(), null, "ROLE_" + role));
        when(userRepository.findByEmail(actor.getEmail())).thenReturn(Optional.of(actor));
        return actor;
    }

    private static OrderDetail unpaidTableOrder(int id, CoffeeTable table, boolean requested) {
        return OrderDetail.builder().id(id).table(table).paymentStatus(PaymentStatus.UNPAID)
                .paymentMethod(PaymentMethod.CASH).cashRequested(requested).build();
    }
}
