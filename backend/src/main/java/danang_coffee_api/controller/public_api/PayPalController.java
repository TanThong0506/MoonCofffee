package danang_coffee_api.controller.public_api;

import danang_coffee_api.service.public_api.PayPalService;
import danang_coffee_api.service.public_api.TakeawayAccess;
import org.springframework.security.access.AccessDeniedException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/public/paypal")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Public - PayPal QR Payment", description = "Tạo mã QR PayPal và nhận kết quả thanh toán cho đơn hàng")
public class PayPalController {

    private final PayPalService payPalService;

    @Operation(summary = "Tạo link thanh toán & ảnh QR Code Base64 từ PayPal cho đơn hàng")
    @PostMapping("/create-qr/{orderId}")
    public ResponseEntity<?> createPayPalQr(
            @PathVariable Integer orderId,
            @RequestParam(value = "returnUrl", required = false) String returnUrl,
            @RequestHeader(value = TakeawayAccess.HEADER, required = false) String accessToken) {
        try {
            Map<String, Object> result = payPalService.createPayPalQrForOrder(orderId, returnUrl, accessToken);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "Tạo mã QR PayPal thành công!",
                    "data", result
            ));
        } catch (AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", e.getMessage() != null ? e.getMessage() : "Lỗi tạo thanh toán PayPal"
            ));
        }
    }

    @Operation(summary = "Kiểm tra và hoàn tất giao dịch đã được khách duyệt trên PayPal")
    @PostMapping("/check/{orderId}")
    public ResponseEntity<?> checkPayPal(
            @PathVariable Integer orderId,
            @RequestHeader("X-PayPal-Order-Id") String paypalOrderId,
            @RequestHeader(value = TakeawayAccess.HEADER, required = false) String accessToken) {
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(payPalService.checkPublicPayPalPayment(orderId, paypalOrderId, accessToken));
        } catch (RuntimeException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Chưa thể xác minh với PayPal. Vui lòng kiểm tra lại từ đơn hiện tại.", e);
        }
    }

    @Operation(summary = "Callback khi khách thanh toán thành công trên PayPal")
    @GetMapping("/success")
    public void paymentSuccess(@RequestParam("token") String token,
                               @RequestParam("orderId") Integer orderId,
                               @RequestParam(value = "returnUrl", required = false) String returnUrl,
                               HttpServletResponse response) throws IOException {
        Integer bookingId = payPalService.findBookingIdByOrderId(orderId);
        try {
            boolean isPaid = payPalService.captureOrder(token, orderId);
            if (isPaid && bookingId != null && payPalService.isPaidBookingReviewRequired(orderId)) {
                response.sendRedirect(buildRedirectUrl(returnUrl, "error", orderId, bookingId,
                        "PayPal đã thu tiền nhưng quán chưa thể xác nhận lịch. Vui lòng liên hệ quán để đối soát."));
            } else if (isPaid) {
                response.sendRedirect(buildRedirectUrl(returnUrl, "success", orderId, bookingId, null));
            } else {
                response.sendRedirect(buildRedirectUrl(returnUrl, "failed", orderId, bookingId, null));
            }
        } catch (Exception e) {
            response.sendRedirect(buildRedirectUrl(
                    returnUrl,
                    "error",
                    orderId,
                    bookingId,
                    e.getMessage() != null ? e.getMessage() : "Lỗi xác nhận thanh toán"
            ));
        }
    }

    @Operation(summary = "Callback khi khách hủy thanh toán trên PayPal")
    @GetMapping("/cancel")
    public void paymentCancel(@RequestParam("orderId") Integer orderId,
                              @RequestParam(value = "token", required = false) String token,
                              @RequestParam(value = "returnUrl", required = false) String returnUrl,
                              HttpServletResponse response) throws IOException {
        Integer bookingId = payPalService.findBookingIdByOrderId(orderId);
        if (bookingId == null) {
            try {
                payPalService.cancelCheckout(orderId, token);
            } catch (RuntimeException e) {
                response.sendRedirect(buildRedirectUrl(returnUrl, "error", orderId, null,
                        "Chưa xác minh được việc hủy PayPal. Vui lòng kiểm tra trạng thái đơn."));
                return;
            }
        }

        response.sendRedirect(buildRedirectUrl(returnUrl, "cancelled", orderId, bookingId, null));
    }

    @Operation(summary = "Hủy giao dịch PayPal đang chờ")
    @DeleteMapping("/cancel-draft/{orderId}")
    public ResponseEntity<?> cancelDraftFromFrontend(@PathVariable Integer orderId,
            @RequestParam(required = false) String token,
            @RequestParam(defaultValue = "false") boolean keepTakeaway,
            @RequestHeader(value = TakeawayAccess.HEADER, required = false) String accessToken) {
        try {
            payPalService.cancelPublicDraft(orderId, token, accessToken, keepTakeaway);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "message", "Đã hủy giao dịch nháp PayPal thành công!"
            ));
        } catch (AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "message", e.getMessage() != null ? e.getMessage() : "Không thể hủy giao dịch nháp"
            ));
        }
    }

    private String buildRedirectUrl(String returnUrl, String status, Integer orderId, Integer bookingId, String message) {
        // Nếu có returnUrl hợp lệ thuộc frontend -> trả khách về đúng trang cũ kèm trạng thái PayPal
        if (returnUrl != null && !returnUrl.isBlank() && isAllowedFrontendReturnUrl(returnUrl)) {
            String separator = returnUrl.contains("?") ? "&" : "?";
            StringBuilder sb = new StringBuilder(returnUrl.trim())
                    .append(separator)
                    .append("paypalStatus=").append(status)
                    .append("&orderId=").append(orderId);
            if (bookingId != null) {
                sb.append("&bookingId=").append(bookingId);
            }
            if (message != null && !message.isBlank()) {
                sb.append("&message=").append(URLEncoder.encode(message, StandardCharsets.UTF_8));
            }
            return sb.toString();
        }

        // Mặc định nếu không truyền returnUrl
        StringBuilder fallback = new StringBuilder(payPalService.getFrontendUrl())
                .append("/payment-result?status=").append(status)
                .append("&orderId=").append(orderId);
        if (bookingId != null) {
            fallback.append("&type=booking&bookingId=").append(bookingId);
        }
        if (message != null && !message.isBlank()) {
            fallback.append("&message=").append(URLEncoder.encode(message, StandardCharsets.UTF_8));
        }
        return fallback.toString();
    }

    private boolean isAllowedFrontendReturnUrl(String returnUrl) {
        URI target = frontendUri(returnUrl);
        if (target == null) return false;
        if ("http".equalsIgnoreCase(target.getScheme())
                && ("localhost".equalsIgnoreCase(target.getHost()) || "127.0.0.1".equals(target.getHost()))) {
            return true;
        }
        URI frontend = frontendUri(payPalService.getFrontendUrl());
        return frontend != null && frontend.getScheme().equalsIgnoreCase(target.getScheme())
                && frontend.getHost().equalsIgnoreCase(target.getHost())
                && effectivePort(frontend) == effectivePort(target);
    }

    private static URI frontendUri(String url) {
        if (url == null) return null;
        try {
            URI uri = URI.create(url.trim());
            String protocol = uri.getScheme();
            return uri.getHost() != null && uri.getUserInfo() == null
                    && ("http".equalsIgnoreCase(protocol) || "https".equalsIgnoreCase(protocol)) ? uri : null;
        } catch (IllegalArgumentException error) {
            return null;
        }
    }

    private static int effectivePort(URI uri) {
        if (uri.getPort() != -1) return uri.getPort();
        return "https".equalsIgnoreCase(uri.getScheme()) ? 443 : 80;
    }
}
