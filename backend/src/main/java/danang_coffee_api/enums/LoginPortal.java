package danang_coffee_api.enums;

import java.util.Locale;
import java.util.Set;

public enum LoginPortal {
    CUSTOMER("khách hàng", Set.of("CUSTOMER")),
    STAFF("nhân viên", Set.of("WAITER", "BARISTA", "CASHIER")),
    MANAGEMENT("quản lý và quản trị", Set.of("MANAGER", "OWNER", "ADMIN"));

    private final String label;
    private final Set<String> roles;

    LoginPortal(String label, Set<String> roles) {
        this.label = label;
        this.roles = roles;
    }

    public boolean allows(String roleName) {
        return roleName != null && roles.contains(roleName.trim().toUpperCase(Locale.ROOT).replaceFirst("^ROLE_", ""));
    }

    public String getLabel() {
        return label;
    }
}
