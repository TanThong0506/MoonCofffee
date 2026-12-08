package danang_coffee_api.enums;

import java.util.Set;

public enum PaymentStatus {
    UNPAID,         // Chưa thanh toán
    PAID_ADVANCE,   // Đã trả trước toàn bộ
    PAID,            // Đã thanh toán xong xuôi
    PARTIALLY_PAID;

    public static final Set<PaymentStatus> FULLY_PAID = Set.of(PAID, PAID_ADVANCE);

    public static boolean isFullyPaid(PaymentStatus status) {
        return status != null && FULLY_PAID.contains(status);
    }
}
