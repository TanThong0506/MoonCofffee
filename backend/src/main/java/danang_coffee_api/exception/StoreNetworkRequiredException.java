package danang_coffee_api.exception;

import org.springframework.security.access.AccessDeniedException;

public class StoreNetworkRequiredException extends AccessDeniedException {
    public StoreNetworkRequiredException() {
        super("Bạn không thể gọi món vì không ở trong khu vực quán. Vui lòng đến quán và kết nối Wi-Fi của quán.");
    }
}
