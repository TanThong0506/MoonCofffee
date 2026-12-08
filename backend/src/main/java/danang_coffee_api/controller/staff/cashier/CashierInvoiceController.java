package danang_coffee_api.controller.staff.cashier;

import danang_coffee_api.service.staff.CashierOrderService.CashierService;
import danang_coffee_api.service.staff.CashierOrderService.InvoiceDeliveryService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import danang_coffee_api.dto.response.staff.CashierShiftInvoicesResponse;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/staff/cashier")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Nhân viên - Thu ngân - Hóa đơn")
public class CashierInvoiceController {

    private final CashierService cashierService;
    private final InvoiceDeliveryService invoiceDelivery;

    @GetMapping("/orders/{orderId}/invoice-email")
    @PreAuthorize("hasRole('MANAGER')")
    public ResponseEntity<InvoiceEmailRecipient> getInvoiceEmail(@PathVariable Integer orderId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(new InvoiceEmailRecipient(invoiceDelivery.getRecipient(orderId)));
    }

    @PostMapping("/orders/{orderId}/invoice-email")
    @PreAuthorize("hasRole('MANAGER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void sendInvoiceEmail(@PathVariable Integer orderId, @Valid @RequestBody InvoiceEmailRequest request) {
        invoiceDelivery.send(orderId, request.email());
    }

    public record InvoiceEmailRecipient(String email) {}

    public record InvoiceEmailRequest(
            @NotBlank(message = "Vui lòng nhập email nhận hóa đơn.")
            @Email(message = "Email nhận hóa đơn không đúng định dạng.")
            @Size(max = 254, message = "Email nhận hóa đơn tối đa 254 ký tự.") String email) {}

    @GetMapping("/orders/{orderId}/invoice")
    @Operation(summary = "6.1 In lại hóa đơn theo Order ID")
    public ResponseEntity<?> getInvoice(
            @PathVariable Integer orderId,
            @RequestParam(required = false) Long cashierId,
            @RequestParam(defaultValue = "ORDER_DETAIL") String source) {
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                    .body(cashierService.getInvoiceByOrderId(orderId, cashierId, source));
        } catch (AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/invoices/current-shift")
    @Operation(summary = "Xem danh sách hóa đơn đã thanh toán trong khung giờ ca đang mở")
    public ResponseEntity<CashierShiftInvoicesResponse> getCurrentShiftInvoices() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(cashierService.getCurrentShiftInvoices());
    }

}
