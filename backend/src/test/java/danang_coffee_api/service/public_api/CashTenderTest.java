package danang_coffee_api.service.public_api;

import com.paypal.core.PayPalHttpClient;
import com.paypal.http.HttpResponse;
import com.paypal.orders.Order;
import com.paypal.orders.OrdersGetRequest;
import com.paypal.orders.PurchaseUnit;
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
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.MembershipService;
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
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CashTenderTest {
    @Mock private EntityManager entityManager;
    @Mock private BookingRepository bookingRepository;
    @Mock private CoffeeTableRepository coffeeTableRepository;
    @Mock private UserRepository userRepository;
    @Mock private OrderDetailRepository orderDetailRepository;
    @Mock private OrderDetailItemRepository orderDetailItemRepository;
    @Mock private PublicOrderSupport orderSupport;
    @Mock private CashierInvoiceService invoiceService;
    @Mock private CashierShiftService cashierShifts;
    @Mock private ManagementActivityNotifications managementActivity;
    @Mock private OrderSocketNotifications orderSocket;
    @Mock private PayPalHttpClient payPalHttpClient;
    @Mock private HttpResponse<Order> paypalResponse;
    @InjectMocks private OrderPaymentService service;

    private final BigDecimal amountDue = new BigDecimal("65000");
    private OrderDetail order;

    @BeforeEach
    void prepareBill() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        var cashier = User.builder().id(3L).email("cashier@example.test")
                .role(new Role(4, "CASHIER")).isActive(true).build();
        SecurityContextHolder.getContext().setAuthentication(
                new TestingAuthenticationToken(cashier.getEmail(), null, "ROLE_CASHIER"));
        when(userRepository.findByEmail(cashier.getEmail())).thenReturn(Optional.of(cashier));
        order = OrderDetail.builder().id(37).orderType(OrderType.DINE_IN)
                .paymentStatus(PaymentStatus.UNPAID).paymentMethod(PaymentMethod.CASH).build();
        var item = OrderDetailItem.builder().price(amountDue).quantity(1).status(OrderItemStatus.COMPLETED).build();
        when(entityManager.find(OrderDetail.class, 37)).thenReturn(order);
        when(orderDetailItemRepository.findByOrderDetail_Id(37)).thenReturn(List.of(item));
        when(orderSupport.calculateDetailItemToppingsUnitPrice(item)).thenReturn(BigDecimal.ZERO);
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
        if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.clearSynchronization();
    }

    @Test
    void rejectsUnderpaymentAndAStaleAmountWithoutChangingTheBill() {
        assertThatThrownBy(() -> service.confirmCashPayment(37, null, null, null, new BigDecimal("60000"), amountDue))
                .hasMessageContaining("chưa đủ");
        assertThatThrownBy(() -> service.confirmCashPayment(37, null, null, null, new BigDecimal("100000"), new BigDecimal("55000")))
                .hasMessageContaining("đã thay đổi");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        verifyNoInteractions(orderDetailRepository);
    }

    @Test
    void keepsBillUnpaidForUnknownContactAndAllowsGuestPaymentAfterCorrection() {
        String phone = "0900000000";
        when(userRepository.findByPhone(phone)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.confirmCashPayment(37, null, null, phone, amountDue, amountDue))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("số điện thoại")
                .hasMessageContaining("khách vãng lai");
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        verifyNoInteractions(orderDetailRepository);

        TransactionSynchronizationManager.initSynchronization();
        service.confirmCashPayment(37, null, "", " ", amountDue, amountDue);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(order.getCustomer()).isNull();
    }

    @Test
    void persistsTenderAndChangeAndDoesNotCollectTwiceOnRetry() {
        TransactionSynchronizationManager.initSynchronization();
        service.confirmCashPayment(37, null, null, null, new BigDecimal("100000"), amountDue);
        service.confirmCashPayment(37, null, null, null, new BigDecimal("200000"), amountDue);

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(order.getCashReceived()).isEqualByComparingTo("100000");
        assertThat(order.getCashChange()).isEqualByComparingTo("35000");
        verify(orderDetailRepository).save(order);
    }

    @Test
    void collectsTheSelectedBillAndKeepsTheOtherRequestOpen() {
        CoffeeTable table = CoffeeTable.builder().id(1).tableName("Bàn 01").status(TableStatus.PAYMENT_REQUESTED).build();
        OrderDetail otherBill = OrderDetail.builder().id(36).table(table)
                .paymentStatus(PaymentStatus.UNPAID).paymentMethod(PaymentMethod.CASH).cashRequested(true).build();
        order.setTable(table);
        when(orderSupport.findCurrentUnpaidBills(table)).thenReturn(List.of(otherBill));
        TransactionSynchronizationManager.initSynchronization();

        service.confirmCashPayment(37, null, null, null, new BigDecimal("100000"), amountDue);

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(otherBill.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(table.getStatus()).isEqualTo(TableStatus.PAYMENT_REQUESTED);
        verify(orderDetailRepository).save(order);
        verify(coffeeTableRepository).save(table);
    }

    @Test
    void collectsAnUnpaidGuestTableBillWithoutAPreselectedMethod() {
        CoffeeTable table = CoffeeTable.builder().id(1).tableName("Bàn 01").status(TableStatus.OCCUPIED).build();
        order.setTable(table);
        order.setPaymentMethod(null);
        TransactionSynchronizationManager.initSynchronization();

        service.confirmCashPayment(37, null, null, null, new BigDecimal("100000"), amountDue);

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(order.getPaymentMethod()).isEqualTo(PaymentMethod.CASH);
        assertThat(order.getCustomer()).isNull();
        assertThat(order.getCashChange()).isEqualByComparingTo("35000");
        verify(orderDetailRepository).save(order);
    }

    @Test
    void earnsPointsFromTheFinalBillAmountWithoutCountingTenderOrPaymentRetries() {
        var customer = User.builder().id(6L).role(new Role(6, "CUSTOMER"))
                .totalSpent(new BigDecimal("35000")).build();
        order.setCustomer(customer);
        when(orderSupport.isCustomerRole(customer)).thenReturn(true);
        when(userRepository.findById(customer.getId())).thenReturn(Optional.of(customer));

        TransactionSynchronizationManager.initSynchronization();
        service.confirmCashPayment(37, null, null, null, new BigDecimal("150000"), amountDue);
        service.confirmCashPayment(37, null, null, null, new BigDecimal("150000"), amountDue);

        assertThat(customer.getTotalSpent()).isEqualByComparingTo("100000");
        assertThat(MembershipService.points(customer.getTotalSpent())).isEqualTo(2);
        verify(userRepository).save(customer);
    }

    @Test
    void switchesAnUncapturedTakeawayToCashWithoutCancellingItems() throws Exception {
        order.setOrderType(OrderType.TAKEAWAY);
        preparePayPal("CREATED");
        TransactionSynchronizationManager.initSynchronization();

        service.confirmCashPayment(37, null, null, null, new BigDecimal("100000"), amountDue, "PAYPAL-37");
        service.confirmCashPayment(37, null, null, null, new BigDecimal("100000"), amountDue, "PAYPAL-37");

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(order.getPaymentMethod()).isEqualTo(PaymentMethod.CASH);
        assertThat(order.getPaypalOrderId()).isNull();
        assertThat(order.getCashChange()).isEqualByComparingTo("35000");
        assertThat(orderDetailItemRepository.findByOrderDetail_Id(37).get(0).getStatus())
                .isEqualTo(OrderItemStatus.COMPLETED);
        verify(orderDetailRepository).save(order);
        verify(payPalHttpClient).execute(any(OrdersGetRequest.class));
    }

    @Test
    void collectsCashAfterClosingPayPalForAStaffCreatedTakeaway() throws Exception {
        order.setOrderType(OrderType.TAKEAWAY);
        preparePayPal("CREATED");
        when(orderSupport.getCustomerDisplayName(null, 37)).thenReturn("Khách vãng lai");
        TransactionSynchronizationManager.initSynchronization();

        service.cancelPayPalCheckout(37, "PAYPAL-37");

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(order.getPaymentMethod()).isNull();
        assertThat(order.getTakeawayAccessHash()).isNull();
        assertThat(order.getPaypalOrderId()).isNull();

        service.confirmCashPayment(37, null, null, null, new BigDecimal("100000"), amountDue);

        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PAID);
        assertThat(order.getPaymentMethod()).isEqualTo(PaymentMethod.CASH);
        assertThat(order.getCashChange()).isEqualByComparingTo("35000");
        assertThat(orderDetailItemRepository.findByOrderDetail_Id(37).get(0).getStatus())
                .isEqualTo(OrderItemStatus.COMPLETED);
        verify(payPalHttpClient).execute(any(OrdersGetRequest.class));
    }

    @Test
    void preservesPayPalWhenTheQrIsStaleOrTheCustomerAlreadyApproved() throws Exception {
        preparePayPal("APPROVED");

        assertThatThrownBy(() -> service.confirmCashPayment(
                37, null, null, null, new BigDecimal("100000"), amountDue, "OLD-QR"))
                .hasMessageContaining("Mã PayPal đã thay đổi");
        assertThatThrownBy(() -> service.confirmCashPayment(
                37, null, null, null, new BigDecimal("100000"), amountDue, "PAYPAL-37"))
                .hasMessageContaining("Chưa thể xác nhận");

        assertThat(order.getPaymentMethod()).isEqualTo(PaymentMethod.PAYPAL);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        assertThat(order.getPaypalOrderId()).isEqualTo("PAYPAL-37");
        verifyNoInteractions(orderDetailRepository);
        verify(payPalHttpClient).execute(any(OrdersGetRequest.class));
    }

    private void preparePayPal(String remoteStatus) throws Exception {
        order.setPaymentMethod(PaymentMethod.PAYPAL);
        order.setPaypalOrderId("PAYPAL-37");
        when(payPalHttpClient.execute(any(OrdersGetRequest.class))).thenReturn(paypalResponse);
        when(paypalResponse.result()).thenReturn(new Order().id("PAYPAL-37").status(remoteStatus)
                .purchaseUnits(List.of(new PurchaseUnit().referenceId("ORDER_37"))));
    }
}
