package danang_coffee_api;

import danang_coffee_api.security.JwtService;
import danang_coffee_api.security.ManagementActivityChannelInterceptor;
import danang_coffee_api.service.ManagementActivityNotifications;
import danang_coffee_api.service.OrderSocketNotifications;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.messaging.Message;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.userdetails.User;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static danang_coffee_api.service.ManagementActivityNotifications.DESTINATION;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class ManagementRealtimeTest {
    private final JwtService jwt = new JwtService();

    @ParameterizedTest
    @ValueSource(strings = {"ADMIN", "MANAGER", "OWNER"})
    void storedStaffJwtCanSubscribeToManagementUpdates(String role) {
        var user = User.withUsername("staff@example.test").password("unused").roles(role).build();
        var interceptor = new ManagementActivityChannelInterceptor(jwt, name -> user);
        var connect = StompHeaderAccessor.create(StompCommand.CONNECT);
        connect.setNativeHeader("Authorization", "Bearer " + jwt.generateToken(user));
        interceptor.preSend(frame(connect), null);
        assertThat(connect.getUser()).isNotNull();

        var subscribe = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        subscribe.setUser(connect.getUser());
        subscribe.setDestination(DESTINATION);
        var message = frame(subscribe);
        assertThat(interceptor.preSend(message, null)).isSameAs(message);

        var send = StompHeaderAccessor.create(StompCommand.SEND);
        send.setUser(connect.getUser());
        send.setDestination(DESTINATION);
        assertThatThrownBy(() -> interceptor.preSend(frame(send), null)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void customerCannotSubscribeToManagementUpdatesDirectlyOrThroughAWildcard() {
        var customer = User.withUsername("customer@example.test").password("unused").roles("CUSTOMER").build();
        var interceptor = new ManagementActivityChannelInterceptor(jwt, name -> customer);
        var connect = StompHeaderAccessor.create(StompCommand.CONNECT);
        connect.setNativeHeader("Authorization", "Bearer " + jwt.generateToken(customer));
        interceptor.preSend(frame(connect), null);

        var subscribe = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        subscribe.setUser(connect.getUser());
        for (String destination : new String[] { DESTINATION, "/topic/**", "/topic/notifications/admin", "/topic/waiters", "/topic/bookings", "/topic/customer/7" }) {
            subscribe.setDestination(destination);
            assertThatThrownBy(() -> interceptor.preSend(frame(subscribe), null)).isInstanceOf(AccessDeniedException.class);
        }
        for (String destination : new String[] { "/topic/table/1", "/topic/order/12" }) {
            subscribe.setDestination(destination);
            var message = frame(subscribe);
            assertThat(interceptor.preSend(message, null)).isSameAs(message);
        }
    }

    @Test
    void cashVoucherAuditRequiresManagementRoleAndViewPermission() {
        var interceptor = new ManagementActivityChannelInterceptor(jwt, name -> null);
        var subscribe = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        subscribe.setDestination("/topic/notifications/cash-vouchers");
        subscribe.setUser(new org.springframework.security.authentication.TestingAuthenticationToken("manager", null, "ROLE_MANAGER"));
        assertThatThrownBy(() -> interceptor.preSend(frame(subscribe), null)).isInstanceOf(AccessDeniedException.class);
        subscribe.setUser(new org.springframework.security.authentication.TestingAuthenticationToken("cashier", null,
                "ROLE_CASHIER", "CASH_VOUCHER_VIEW"));
        assertThatThrownBy(() -> interceptor.preSend(frame(subscribe), null)).isInstanceOf(AccessDeniedException.class);
        subscribe.setUser(new org.springframework.security.authentication.TestingAuthenticationToken("manager", null,
                "ROLE_MANAGER", "CASH_VOUCHER_VIEW"));
        var permitted = frame(subscribe);
        assertThat(interceptor.preSend(permitted, null)).isSameAs(permitted);
    }

    @Test
    void personalTopicsUseTheLoggedInDatabaseUserId() {
        var user = new danang_coffee_api.entity.User();
        user.setId(7L);
        user.setEmail("staff@example.test");
        user.setRole(new danang_coffee_api.entity.Role(3, "WAITER"));
        var interceptor = new ManagementActivityChannelInterceptor(jwt, name -> user);
        var connect = StompHeaderAccessor.create(StompCommand.CONNECT);
        connect.setNativeHeader("Authorization", "Bearer " + jwt.generateToken(user));
        interceptor.preSend(frame(connect), null);
        var subscribe = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
        subscribe.setUser(connect.getUser());

        for (String destination : new String[] { "/topic/waiters", "/topic/bookings", "/topic/notifications/7", "/topic/user/7", "/topic/customer/7" }) {
            subscribe.setDestination(destination);
            var message = frame(subscribe);
            assertThat(interceptor.preSend(message, null)).isSameAs(message);
        }
        for (String destination : new String[] { "/topic/notifications/8", "/topic/user/8" }) {
            subscribe.setDestination(destination);
            assertThatThrownBy(() -> interceptor.preSend(frame(subscribe), null)).isInstanceOf(AccessDeniedException.class);
        }
    }

    @Test
    void takeawayNotificationIsSentAfterCommit() {
        var socket = mock(SimpMessagingTemplate.class);
        var activity = new ManagementActivityNotifications(socket);
        TransactionSynchronizationManager.setActualTransactionActive(true);
        TransactionSynchronizationManager.initSynchronization();
        try {
            activity.publish("TAKEAWAY_READY", 12, "Ready");
            verifyNoInteractions(socket);
            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            verify(socket).convertAndSend(eq(DESTINATION), argThat((ManagementActivityNotifications.Activity item) ->
                    item.orderId() == 12 && item.type().equals("TAKEAWAY_READY")));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
            TransactionSynchronizationManager.setActualTransactionActive(false);
        }
    }

    @Test
    void dineInNotificationCarriesItsTableAndIsSentAfterCommit() {
        var messaging = mock(SimpMessagingTemplate.class);
        var socket = new OrderSocketNotifications(messaging);
        TransactionSynchronizationManager.initSynchronization();
        try {
            socket.publishTableActivity("DINE_IN_READY", 12, 3, "Bàn 03 đã pha xong.");
            verifyNoInteractions(messaging);
            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            verify(messaging).convertAndSend(eq(DESTINATION), argThat((ManagementActivityNotifications.Activity item) ->
                    item.orderId() == 12 && item.tableId() == 3 && item.type().equals("DINE_IN_READY")));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    private Message<byte[]> frame(StompHeaderAccessor headers) {
        headers.setLeaveMutable(true);
        return MessageBuilder.createMessage(new byte[0], headers.getMessageHeaders());
    }
}
