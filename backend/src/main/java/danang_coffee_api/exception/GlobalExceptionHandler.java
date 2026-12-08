package danang_coffee_api.exception;

import jakarta.persistence.OptimisticLockException;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.StaleStateException;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.LinkedHashMap;

@RestControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    @ExceptionHandler(LoginPortalMismatchException.class)
    public ResponseEntity<?> handleWrongLoginPortal(LoginPortalMismatchException error) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).cacheControl(CacheControl.noStore()).body(Map.of(
                "status", "ERROR", "code", "LOGIN_PORTAL_MISMATCH", "message", error.getMessage()));
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<?> handleValidation(MethodArgumentNotValidException error) {
        Map<String, String> fields = new LinkedHashMap<>();
        for (var violation : error.getBindingResult().getFieldErrors()) {
            String message = violation.getDefaultMessage() != null
                    ? violation.getDefaultMessage() : "Giá trị không hợp lệ.";
            if ("NotBlank".equals(violation.getCode())) {
                fields.put(violation.getField(), message);
            } else {
                fields.putIfAbsent(violation.getField(), message);
            }
        }
        return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR", "code", "VALIDATION_ERROR",
                "message", "Vui lòng kiểm tra thông tin đã nhập.", "fieldErrors", fields));
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<?> handleUnreadableRequest() {
        return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR", "code", "INVALID_REQUEST",
                "message", "Dữ liệu gửi lên không đúng định dạng."));
    }

    @ExceptionHandler(TableAlreadyBookedException.class)
    public ResponseEntity<?> handleTableAlreadyBooked(TableAlreadyBookedException error) {
        return ResponseEntity.status(HttpStatus.CONFLICT).cacheControl(CacheControl.noStore()).body(Map.of(
                "status", "ERROR", "code", "TABLE_ALREADY_BOOKED", "message", error.getMessage()));
    }

    @ExceptionHandler(StoreNetworkRequiredException.class)
    public ResponseEntity<?> handleStoreNetworkRequired(StoreNetworkRequiredException error) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).cacheControl(CacheControl.noStore()).body(Map.of(
                "status", "ERROR", "code", "STORE_NETWORK_REQUIRED", "message", error.getMessage()));
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<?> handleAccessDenied(AccessDeniedException error) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                "status", "ERROR", "message", error.getMessage() == null ? "Bạn không có quyền thao tác." : error.getMessage()
        ));
    }

    @ExceptionHandler({ConcurrencyFailureException.class, OptimisticLockException.class, StaleStateException.class})
    public ResponseEntity<?> handleConcurrentUpdate() {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                "status", "ERROR",
                "code", "CONCURRENT_UPDATE",
                "message", "Dữ liệu vừa thay đổi. Vui lòng kiểm tra lại rồi thử lại."
        ));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<?> handleMissingRoute() {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                "status", "ERROR",
                "message", "Không tìm thấy đường dẫn yêu cầu."
        ));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<?> handleResponseStatus(ResponseStatusException error) {
        return ResponseEntity.status(error.getStatusCode()).body(Map.of(
                "status", "ERROR",
                "message", error.getReason() == null ? "Không thể xử lý yêu cầu." : error.getReason()
        ));
    }

    // 1. Cái cũ của bồ (đã chuẩn hóa lại cấu trúc JSON cho đồng bộ)
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<?> handleIllegalArgument(IllegalArgumentException ex) {
        return ResponseEntity.badRequest().body(Map.of(
            "status", "ERROR",
            "message", ex.getMessage() != null ? ex.getMessage() : "Dữ liệu không hợp lệ."
        ));
    }

    // 2. Bắt các lỗi nghiệp vụ (ví dụ: bàn đang bận, món không thể hủy...)
    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<?> handleIllegalStateException(IllegalStateException e) {
        return ResponseEntity.badRequest().body(Map.of(
            "status", "ERROR",
            "message", e.getMessage() != null ? e.getMessage() : "Lỗi nghiệp vụ không hợp lệ."
        ));
    }

    // 3. Bắt lỗi truyền sai kiểu dữ liệu (Ví dụ: truyền sai giá trị Enum PaymentMethod)
    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    public ResponseEntity<?> handleTypeMismatch(MethodArgumentTypeMismatchException e) {
        return ResponseEntity.badRequest().body(Map.of(
            "status", "ERROR",
            "message", "Tham số truyền vào không hợp lệ: " + e.getName()
        ));
    }

    // 4. Bắt lỗi không tìm thấy dữ liệu (để trả về 404 như API hủy món)
    @ExceptionHandler(RuntimeException.class)
    public ResponseEntity<?> handleRuntimeException(RuntimeException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
            "status", "ERROR",
            "message", e.getMessage() != null ? e.getMessage() : "Không tìm thấy dữ liệu yêu cầu."
        ));
    }

    // 5. Bắt các lỗi hệ thống còn lại (Lỗi 500)
    @ExceptionHandler(Exception.class)
    public ResponseEntity<?> handleException(Exception e) {
        log.error("Unhandled API error", e);
        return ResponseEntity.internalServerError().body(Map.of(
            "status", "ERROR",
            "message", "Đã xảy ra lỗi hệ thống. Vui lòng thử lại."
        ));
    }
}
