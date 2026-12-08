package danang_coffee_api.security;

import danang_coffee_api.entity.User;
import danang_coffee_api.service.ManagementActivityNotifications;
import io.jsonwebtoken.JwtException;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Component;

import java.util.Set;

@Component
@RequiredArgsConstructor
public class ManagementActivityChannelInterceptor implements ChannelInterceptor {
    private static final Set<String> MANAGEMENT_ROLES = Set.of("ROLE_OWNER", "ROLE_MANAGER", "ROLE_ADMIN");
    private static final Set<String> WORKFORCE_ROLES = Set.of("ROLE_WAITER", "ROLE_CASHIER", "ROLE_BARISTA",
            "ROLE_OWNER", "ROLE_MANAGER", "ROLE_ADMIN", "ROLE_STAFF");
    private static final Set<String> WORKFORCE_TOPICS = Set.of("/topic/waiters", "/topic/cashiers", "/topic/bartender");
    private static final String AUDIT_TOPIC = "/topic/notifications/";
    private static final String CUSTOMER_TOPIC = "/topic/user/";
    private static final String LEGACY_CUSTOMER_TOPIC = "/topic/customer/";
    private final JwtService jwtService;
    private final UserDetailsService users;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        var headers = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (headers == null) return message;
        if (StompCommand.CONNECT.equals(headers.getCommand()) || StompCommand.STOMP.equals(headers.getCommand())) {
            authenticate(headers);
        }
        String destination = headers.getDestination();
        if (StompCommand.SEND.equals(headers.getCommand()) && destination != null
                && (destination.startsWith("/topic/") || destination.startsWith("/queue/"))) {
            throw new AccessDeniedException("Chỉ máy chủ được gửi sự kiện cập nhật.");
        }
        if (StompCommand.SUBSCRIBE.equals(headers.getCommand()) && destination != null) {
            authorizeSubscription(headers, destination);
        }
        return message;
    }

    private void authorizeSubscription(StompHeaderAccessor headers, String destination) {
        if (destination.contains("*") || destination.contains("?") || destination.contains("{")) {
            throw new AccessDeniedException("Vui lòng đăng ký một kênh thông báo cụ thể.");
        }
        Authentication auth = headers.getUser() instanceof Authentication principal && principal.isAuthenticated()
                ? principal : null;
        if (destination.equals(AUDIT_TOPIC + "cash-vouchers")) {
            requireRole(auth, MANAGEMENT_ROLES);
            if (auth.getAuthorities().stream().noneMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority())
                    || "CASH_VOUCHER_VIEW".equals(authority.getAuthority()))) {
                throw new AccessDeniedException("Bạn không có quyền xem nhật ký phiếu thu chi.");
            }
        } else if (destination.equals(ManagementActivityNotifications.DESTINATION) || destination.equals(AUDIT_TOPIC + "admin")) {
            requireRole(auth, MANAGEMENT_ROLES);
        } else if ("/topic/bookings".equals(destination) || WORKFORCE_TOPICS.contains(destination)) {
            requireRole(auth, WORKFORCE_ROLES);
        } else if (destination.startsWith(AUDIT_TOPIC) || destination.startsWith(CUSTOMER_TOPIC)
                || destination.startsWith(LEGACY_CUSTOMER_TOPIC)) {
            String topicPrefix = destination.startsWith(AUDIT_TOPIC) ? AUDIT_TOPIC
                    : destination.startsWith(CUSTOMER_TOPIC) ? CUSTOMER_TOPIC : LEGACY_CUSTOMER_TOPIC;
            if (auth == null || !(auth.getPrincipal() instanceof User user)
                    || !destination.equals(topicPrefix + user.getId())) {
                throw new AccessDeniedException("Bạn chỉ có thể nhận thông báo của tài khoản mình.");
            }
        }
    }

    private void requireRole(Authentication auth, Set<String> roles) {
        if (auth == null || auth.getAuthorities().stream().noneMatch(role -> roles.contains(role.getAuthority()))) {
            throw new AccessDeniedException("Không có quyền truy cập kênh thông báo này.");
        }
    }

    private void authenticate(StompHeaderAccessor headers) {
        String bearer = headers.getFirstNativeHeader("Authorization");
        if (bearer == null || !bearer.startsWith("Bearer ")) return;
        String token = bearer.substring(7);
        try {
            var user = users.loadUserByUsername(jwtService.extractUsername(token));
            if (user.isEnabled() && user.isAccountNonLocked() && jwtService.isTokenValid(token, user)) {
                headers.setUser(UsernamePasswordAuthenticationToken.authenticated(user, null, user.getAuthorities()));
            }
        } catch (JwtException | IllegalArgumentException | UsernameNotFoundException ignored) {
            // Public subscriptions still work; the management channel requires an authenticated role.
        }
    }
}
