package danang_coffee_api.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class AuthOperationException extends RuntimeException {
    private final HttpStatus status;
    private final String field;

    public AuthOperationException(HttpStatus status, String field, String message) {
        super(message);
        this.status = status;
        this.field = field;
    }
}
