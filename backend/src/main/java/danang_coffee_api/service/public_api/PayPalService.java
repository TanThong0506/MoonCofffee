package danang_coffee_api.service.public_api;

import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
public class PayPalService {

    private final OrderPaymentService paymentService;

    public Map<String, Object> createPayPalQrForOrder(Integer orderId) throws Exception {
        return paymentService.createPayPalQrForOrder(orderId);
    }

    public Map<String, Object> createPayPalQrForOrder(Integer orderId, String returnUrl) throws Exception {
        return paymentService.createPayPalQrForOrder(orderId, returnUrl);
    }

    public boolean captureOrder(String paypalToken, Integer orderId) throws Exception {
        return paymentService.captureOrder(paypalToken, orderId);
    }

    public Map<String, Object> createPayPalQrForOrder(Integer orderId, String returnUrl, String accessToken) throws Exception {
        return paymentService.createPayPalQrForOrder(orderId, returnUrl, accessToken);
    }

    public OrderPaymentService.PayPalPaymentCheck checkPublicPayPalPayment(
            Integer orderId, String paypalOrderId, String accessToken) throws Exception {
        return paymentService.checkPublicPayPalPayment(orderId, paypalOrderId, accessToken);
    }

    public void cancelPublicDraft(Integer orderId, String token, String accessToken, boolean keepTakeaway) {
        paymentService.cancelPublicDraft(orderId, token, accessToken, keepTakeaway);
    }

    public void cancelCheckout(Integer orderId, String paypalOrderId) {
        paymentService.cancelPayPalCheckout(orderId, paypalOrderId);
    }

    public void cancelPayPalFromClient(Integer orderId, String reason, String token) {
        paymentService.cancelPayPalFromClient(orderId, reason, token);
    }

    public boolean isPaidBookingReviewRequired(Integer orderId) {
        return paymentService.isPaidBookingReviewRequired(orderId);
    }

    public Integer findBookingIdByOrderId(Integer orderId) {
        return paymentService.findBookingIdByOrderId(orderId);
    }

    public String getFrontendUrl() {
        return paymentService.getFrontendUrl();
    }
}
