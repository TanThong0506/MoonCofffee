package danang_coffee_api.exception;

public class TableAlreadyBookedException extends IllegalStateException {
    private static final String ORDER_MESSAGE = "Bạn không thể gọi món vì bàn đã được đặt trước. Vui lòng chọn bàn khác.";

    private TableAlreadyBookedException(String message) {
        super(message);
    }

    public static TableAlreadyBookedException forOrder() {
        return new TableAlreadyBookedException(ORDER_MESSAGE);
    }

    public static TableAlreadyBookedException forBooking(String tableName) {
        return new TableAlreadyBookedException("Bạn không thể đặt vì " + tableName
                + " đã được đặt trước. Vui lòng chọn bàn khác hoặc chọn giờ cách lịch hiện có ít nhất 4 tiếng.");
    }
}
