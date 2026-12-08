package danang_coffee_api;

import danang_coffee_api.repository.StoreNetworkSettingsRepository;
import danang_coffee_api.service.StoreNetworkService;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.TakeawayOrderHistory;
import danang_coffee_api.entity.TakeawayOrderHistoryItem;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.public_api.OrderPaymentService;
import danang_coffee_api.service.public_api.TakeawayAccess;
import danang_coffee_api.service.staff.CashierOrderService.StaffActivityService;
import danang_coffee_api.service.staff.CashierOrderService.CashierShiftService;
import danang_coffee_api.service.staff.TakeawayFulfillmentService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class TakeawayWorkflowTest {
    @Spy private TakeawayAccess access = new TakeawayAccess(new StoreNetworkService(org.mockito.Mockito.mock(StoreNetworkSettingsRepository.class), "192.168.30.0/24"));
    @Mock private EntityManager entityManager;
    @Mock private UserRepository users;
    @Mock private OrderDetailItemRepository items;
    @Mock private OrderPaymentService paymentEvents;
    @Mock private CashierShiftService cashierShifts;
    @InjectMocks private OrderPaymentService payments;
    @InjectMocks private TakeawayFulfillmentService fulfillment;
    @InjectMocks private StaffActivityService activity;

    @BeforeEach
    void wirePersistenceContext() {
        ReflectionTestUtils.setField(payments, "entityManager", entityManager);
        ReflectionTestUtils.setField(activity, "em", entityManager);
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void orderAccessUsesConnectionNetworkAndTheOrderSpecificToken() {
        var request = new MockHttpServletRequest();
        request.setRemoteAddr("203.0.113.8");
        request.addHeader("X-Forwarded-For", "192.168.30.8");
        assertThatThrownBy(() -> access.requireStoreNetwork(request)).isInstanceOf(AccessDeniedException.class);
        request.setRemoteAddr("192.168.30.8");
        access.requireStoreNetwork(request);

        String token = UUID.randomUUID().toString();
        OrderDetail order = newOrder(token);
        assertThatThrownBy(() -> access.requireOrderAccess(order, UUID.randomUUID().toString()))
                .isInstanceOf(AccessDeniedException.class);
        access.requireOrderAccess(order, token);
    }

    @Test
    void directLocalBrowserCanOrderOverIpv4OrIpv6WithoutCafeWifi() {
        var request = new MockHttpServletRequest();
        request.setServerName("localhost");
        request.setRemoteAddr("127.0.0.1");
        request.setLocalAddr("127.0.0.1");
        access.requireStoreNetwork(request);

        request.setRemoteAddr("0:0:0:0:0:0:0:1");
        request.setLocalAddr("0:0:0:0:0:0:0:1");
        access.requireStoreNetwork(request);

        request.setServerName("coffee.example.test");
        assertThatThrownBy(() -> access.requireStoreNetwork(request)).isInstanceOf(AccessDeniedException.class);
        request.setServerName("localhost");
        request.addHeader("Forwarded", "for=203.0.113.8");
        assertThatThrownBy(() -> access.requireStoreNetwork(request)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void legacyManagerConfirmationIsIdempotent() {
        User manager = authenticateManager();
        when(paymentEvents.resolveCashPaymentActor()).thenReturn(manager);
        OrderDetail order = newOrder(UUID.randomUUID().toString());
        when(entityManager.find(OrderDetail.class, 8)).thenReturn(order);
        when(items.findByOrderDetail_Id(8)).thenReturn(List.of(item(OrderItemStatus.PENDING)));

        activity.confirmTakeaway(8, "ORDER_DETAIL");
        activity.confirmTakeaway(8, "ORDER_DETAIL");

        assertThat(order.isAwaitingTakeawayConfirmation()).isFalse();
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.UNPAID);
        verify(paymentEvents).publishTakeawayEvent(eq(order), eq("TAKEAWAY_CONFIRMED"), anyString(), eq(""));
    }

    @Test
    void fulfillmentWaitsForEveryItemThenArchivesTheInvoiceAndItems() {
        OrderDetail order = newOrder(UUID.randomUUID().toString());
        var first = item(OrderItemStatus.COMPLETED);
        var last = item(OrderItemStatus.PREPARING);
        var orderItems = List.of(first, last);
        assertThatThrownBy(() -> fulfillment.requireReadyToServe(order)).hasMessageContaining("đã thanh toán");

        order.setPaymentStatus(PaymentStatus.PAID);
        when(items.findForTakeawayFulfillment(8)).thenReturn(orderItems);
        assertThatThrownBy(() -> fulfillment.requireReadyToServe(order)).hasMessageContaining("chưa pha xong");
        last.setStatus(OrderItemStatus.COMPLETED);
        fulfillment.preparationUpdated(order);
        verify(paymentEvents).publishTakeawayEvent(eq(order), eq("TAKEAWAY_READY"), anyString(), eq(""));

        first.setStatus(OrderItemStatus.SERVED);
        fulfillment.archiveIfDelivered(order, orderItems);
        verify(entityManager, never()).persist(any());
        last.setStatus(OrderItemStatus.SERVED);
        fulfillment.archiveIfDelivered(order, orderItems);
        verify(entityManager).persist(any(TakeawayOrderHistory.class));
        verify(entityManager, times(2)).persist(any(TakeawayOrderHistoryItem.class));
        verify(paymentEvents).publishTakeawayEvent(eq(order), eq("TAKEAWAY_COMPLETED"), anyString(), eq(""));
    }

    private OrderDetail newOrder(String token) {
        OrderDetail order = new OrderDetail();
        order.setId(8);
        order.setOrderType(OrderType.TAKEAWAY);
        order.setPaymentStatus(PaymentStatus.UNPAID);
        order.setTakeawayAccessHash(TakeawayAccess.hash(token));
        order.prePersist();
        return order;
    }

    private OrderDetailItem item(OrderItemStatus status) {
        return OrderDetailItem.builder().status(status).build();
    }

    private User authenticateManager() {
        User manager = new User();
        manager.setId(12L);
        manager.setEmail("manager@example.test");
        manager.setIsActive(true);
        manager.setRole(new Role(2, "MANAGER"));
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(manager.getEmail(), null, "ROLE_MANAGER"));
        return manager;
    }
}
