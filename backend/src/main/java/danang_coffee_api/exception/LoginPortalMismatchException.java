package danang_coffee_api.exception;

import danang_coffee_api.enums.LoginPortal;
import java.io.Serial;

public class LoginPortalMismatchException extends RuntimeException {
    @Serial
    private static final long serialVersionUID = 1L;

    public LoginPortalMismatchException(LoginPortal portal) {
        super("Tài khoản của bạn không được phép đăng nhập ở cổng " + portal.getLabel()
                + ". Vui lòng nhập đúng địa chỉ đăng nhập dành cho vai trò của bạn.");
    }
}
