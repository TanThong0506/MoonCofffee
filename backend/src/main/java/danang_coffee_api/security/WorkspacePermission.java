package danang_coffee_api.security;

import java.util.Set;

public enum WorkspacePermission {
    BARISTA_QUEUE_VIEW("Xem hóa đơn chờ pha chế", "BARISTA"),
    BARISTA_PREPARE("Bắt đầu, hoàn thành và xử lý món trong quầy pha chế", "BARISTA"),
    BARISTA_MENU_VIEW("Xem thực đơn tại quầy pha chế", "BARISTA"),
    BARISTA_MENU_TOGGLE("Bật hoặc ngừng bán món, topping và combo tại quầy pha chế", false, "BARISTA"),
    WAITER_ACTIVITY("Xem bàn và phục vụ món tại bàn hoặc mang về", "WAITER"),
    CASHIER_ACTIVITY("Xem và xử lý thanh toán, hóa đơn trong ca", "CASHIER"),
    INVOICE_VIEW("Xem danh sách và chi tiết hóa đơn đã thanh toán", false, "MANAGER", "OWNER"),
    INVOICE_UPDATE("Sửa phương thức thanh toán và ghi chú trên hóa đơn", false, "MANAGER", "OWNER"),
    INVOICE_DELETE("Xóa hóa đơn đã thanh toán và ghi lý do vào nhật ký", false, "MANAGER", "OWNER"),
    CASH_VOUCHER_VIEW("Xem phiếu thu chi, với Thu ngân chỉ xem trong ca đang mở", "CASHIER", "MANAGER", "OWNER"),
    CASH_VOUCHER_CREATE("Lập phiếu thu chi", "CASHIER", "MANAGER", "OWNER"),
    CASH_VOUCHER_APPROVE("Duyệt hoặc từ chối phiếu thu chi", "MANAGER", "OWNER"),
    CASH_VOUCHER_UPDATE("Chỉnh sửa phiếu thu chi", false, "MANAGER", "OWNER"),
    CASH_VOUCHER_DELETE("Xóa phiếu thu chi", false, "MANAGER", "OWNER"),
    TABLE_ACTIVITY_VIEW("Xem và vận hành tại bàn, đặt bàn và mang về", "MANAGER", "OWNER"),
    RANK_VIEW("Xem cấu hình hạng thành viên", "MANAGER", "OWNER"),
    RANK_MANAGE("Thêm, sửa và xóa cấu hình hạng thành viên", "MANAGER", "OWNER"),
    STAFF_SCHEDULE_VIEW("Xem lịch làm của mình", "BARISTA", "WAITER", "CASHIER"),
    STAFF_SCHEDULE_REGISTER("Đăng ký, sửa và xóa lịch làm của mình", "BARISTA", "WAITER", "CASHIER"),
    STAFF_SCHEDULE_LEAVE("Gửi yêu cầu nghỉ ca", "BARISTA", "WAITER", "CASHIER"),
    STAFF_SCHEDULE_SWAP("Gửi và xử lý yêu cầu đổi ca", "BARISTA", "WAITER", "CASHIER"),
    STAFF_ATTENDANCE_CHECK("Chấm công vào và ra ca", "BARISTA", "WAITER", "CASHIER"),
    STAFF_SALARY_VIEW("Xem kết quả chấm công và lương của mình", "BARISTA", "WAITER", "CASHIER"),
    STAFF_NEWS("Quản lý bài viết của mình", "BARISTA", "WAITER", "CASHIER", "STAFF"),
    CUSTOMER_DINE_IN("Gọi món tại bàn bằng tài khoản thành viên", "CUSTOMER"),
    CUSTOMER_TAKEAWAY("Gọi món mang về bằng tài khoản thành viên", "CUSTOMER"),
    CUSTOMER_BOOKING("Đặt bàn, xem và quản lý lịch đặt của mình", "CUSTOMER"),
    CUSTOMER_ORDER_HISTORY("Xem lịch sử và chi tiết hóa đơn của mình", "CUSTOMER"),
    CUSTOMER_FEEDBACK("Gửi, sửa và xóa đánh giá của mình", "CUSTOMER"),
    CUSTOMER_VOUCHER("Xem ưu đãi dành cho tài khoản thành viên", "CUSTOMER");

    private final String description;
    private final boolean enabledByDefault;
    private final Set<String> roles;

    WorkspacePermission(String description, String... roles) {
        this(description, true, roles);
    }

    WorkspacePermission(String description, boolean enabledByDefault, String... roles) {
        this.description = description;
        this.enabledByDefault = enabledByDefault;
        this.roles = Set.of(roles);
    }

    public String description() { return description; }
    public boolean enabledByDefault() { return enabledByDefault; }
    public Set<String> roles() { return roles; }

    public static boolean appliesTo(String code, String role) {
        for (WorkspacePermission permission : values()) {
            if (permission.name().equals(code)) return permission.roles.contains(role);
        }
        return true;
    }
}
