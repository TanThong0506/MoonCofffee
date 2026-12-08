package danang_coffee_api.exception;

public class VoucherFieldException extends IllegalArgumentException {
    private final String field;

    public VoucherFieldException(String field, String message) {
        super(message);
        this.field = field;
    }

    public String getField() {
        return field;
    }
}
