package danang_coffee_api.controller.staff.common;

import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.service.staff.CashierOrderService.CashierPaymentService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import java.util.Map;
import java.math.BigDecimal;

@RestController
@RequestMapping("/api/v1/staff/common/orders")
@RequiredArgsConstructor
@Tag(name = "Nhân viên - Thanh toán chung")
public class StaffPaymentController {
    private final CashierPaymentService paymentService;

    @PutMapping("/{orderId}/confirm-payment")
    @Operation(summary = "Xác nhận đã nhận tiền mặt")
    @PreAuthorize("hasAnyRole('CASHIER','ADMIN','MANAGER','OWNER')")
    public ResponseEntity<?> confirmPayment(@PathVariable Integer orderId,
            @RequestBody(required = false) CashPaymentRequest request) {
        CashPaymentRequest body = request == null
                ? new CashPaymentRequest(PaymentMethod.CASH, "ORDER_DETAIL", null, null, null, null, null, null) : request;
        if (body.paymentMethod() != null && body.paymentMethod() != PaymentMethod.CASH)
            return ResponseEntity.badRequest().body(Map.of("message", "API này chỉ xác nhận CASH!"));
        String source = body.source() == null ? "ORDER_DETAIL" : body.source();
        try {
            InvoiceResponse result = paymentService.confirmCashBySource(orderId, source,
                    body.customerId(), body.customerEmail(), body.customerPhone(), body.cashReceived(),
                    body.expectedAmount(), body.replacedPayPalOrderId());
            return ResponseEntity.ok(result);
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    public record CashPaymentRequest(PaymentMethod paymentMethod, String source,
                                     Long customerId, String customerEmail, String customerPhone,
                                     BigDecimal cashReceived, BigDecimal expectedAmount, String replacedPayPalOrderId) {}
}
