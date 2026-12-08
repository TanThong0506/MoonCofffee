package danang_coffee_api.service.public_api;

import danang_coffee_api.entity.OrderDetail;
import jakarta.servlet.http.HttpServletRequest;
import danang_coffee_api.service.StoreNetworkService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Set;

@Component
@RequiredArgsConstructor
public class TakeawayAccess {
    public static final String HEADER = "X-Takeaway-Token";
    private static final Set<String> STAFF = Set.of("ROLE_ADMIN", "ROLE_OWNER", "ROLE_MANAGER", "ROLE_CASHIER", "ROLE_WAITER");
    private final StoreNetworkService storeNetworkService;

    public void requireStoreNetwork(HttpServletRequest request) {
        storeNetworkService.requireStoreNetwork(request);
    }

    public void requireOrderAccess(OrderDetail order, String token) {
        if (order == null || order.getTakeawayAccessHash() == null) return;
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.isAuthenticated()
                && (authentication.getAuthorities().stream().anyMatch(authority -> STAFF.contains(authority.getAuthority()))
                || (order.getCustomer() != null && authentication.getName().equalsIgnoreCase(order.getCustomer().getEmail())))) return;
        if (token == null || token.length() != 36 || !MessageDigest.isEqual(
                hash(token).getBytes(StandardCharsets.US_ASCII), order.getTakeawayAccessHash().getBytes(StandardCharsets.US_ASCII))) {
            throw new AccessDeniedException("Bạn không có quyền truy cập đơn mang về này.");
        }
    }

    public static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("Không thể bảo vệ đơn mang về", e);
        }
    }
}
