package danang_coffee_api.controller.staff.common;

import danang_coffee_api.dto.request.public_api.OrderRequest;
import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.service.staff.CashierOrderService.StaffActivityService;
import danang_coffee_api.service.TableCallService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/staff/common/activity")
@PreAuthorize("hasAnyRole('WAITER','CASHIER','ADMIN','MANAGER','OWNER')")
@RequiredArgsConstructor
public class StaffActivityController {
    private final StaffActivityService activity;
    private final TableCallService tableCalls;

    @GetMapping("/orders/takeaway")
    public List<Map<String, Object>> getTakeawayOrders() {
        return activity.takeawayOrders();
    }

    @PostMapping("/orders/takeaway")
    public Map<String, Object> createTakeawayOrder(@RequestBody OrderRequest request) {
        return activity.createOrder(null, request);
    }

    @PostMapping("/orders/takeaway/{orderId}/items")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void appendTakeaway(@PathVariable Integer orderId, @RequestParam String source,
                              @RequestBody OrderRequest request) {
        activity.appendTakeaway(orderId, source, request);
    }

    @PostMapping("/tables/{tableId}/orders")
    public Map<String, Object> createTableOrder(@PathVariable Integer tableId, @RequestBody OrderRequest request) {
        return activity.createOrder(tableId, request);
    }

    @PostMapping("/orders/{orderId}/paypal")
    public Map<String, Object> createPayPalQr(@PathVariable Integer orderId, @RequestBody PayPalRequest request) throws Exception {
        return activity.preparePayPal(orderId, request.source(), request.customerId(), request.customerEmail(), request.customerPhone());
    }

    @DeleteMapping("/orders/{orderId}/paypal")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelPayPalQr(@PathVariable Integer orderId,
            @RequestHeader("X-PayPal-Order-Id") String paypalOrderId) {
        activity.cancelPayPal(orderId, paypalOrderId);
    }

    @GetMapping("/orders/{orderId}/payment-status")
    public ResponseEntity<Map<String, Object>> getPaymentStatus(@PathVariable Integer orderId,
            @RequestHeader(value = "X-PayPal-Order-Id", required = false) String paypalOrderId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(activity.paymentStatus(orderId, paypalOrderId));
    }

    @PutMapping("/orders/{orderId}/confirm-items")
    @PreAuthorize("hasAnyRole('WAITER','ADMIN','MANAGER','OWNER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmItems(@PathVariable Integer orderId, @RequestBody ConfirmItemsRequest request) {
        activity.confirmDineInItems(orderId, request.source(), request.itemIds());
    }

    @PutMapping("/orders/{orderId}/confirm-takeaway")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void confirmTakeaway(@PathVariable Integer orderId, @RequestParam String source) {
        activity.confirmTakeaway(orderId, source);
    }

    @PutMapping("/orders/{orderId}/complete-takeaway")
    @PreAuthorize("hasAnyRole('WAITER','ADMIN','MANAGER','OWNER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void completeTakeaway(@PathVariable Integer orderId, @RequestParam String source) {
        activity.completeTakeaway(orderId, source);
    }

    @GetMapping("/vouchers")
    public List<AvailableVoucherResponse> getVoucherOptionsForCustomer(@RequestParam(required = false) Long customerId) {
        return activity.voucherOptionsForCustomer(customerId);
    }

    @GetMapping("/orders/{orderId}/voucher")
    public List<AvailableVoucherResponse> getVoucherOptionsForOrder(@PathVariable Integer orderId, @RequestParam String source) {
        return activity.voucherOptionsForOrder(orderId, source);
    }

    @PutMapping("/orders/{orderId}/voucher")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void applyVoucher(@PathVariable Integer orderId, @RequestParam String source, @RequestParam String voucherCode) {
        activity.applyVoucher(orderId, source, voucherCode);
    }

    @PostMapping("/tables/{tableId}/orders/{orderId}/request-cash")
    public InvoiceResponse requestCash(@PathVariable Integer tableId, @PathVariable Integer orderId,
                                       @RequestParam String source, @RequestParam(defaultValue = "false") boolean acknowledge) {
        return activity.requestCash(tableId, orderId, source, acknowledge);
    }

    @DeleteMapping("/tables/{tableId}/orders/{orderId}/request-cash")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelCash(@PathVariable Integer tableId, @PathVariable Integer orderId) {
        activity.cancelCash(tableId, orderId);
    }

    @PutMapping("/tables/{tableId}/assign-customer")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void assignCustomer(@PathVariable Integer tableId, @RequestParam(required = false) Long customerId,
                               @RequestParam(required = false) String customerEmail, @RequestParam(required = false) String customerPhone) {
        activity.assignCustomer(tableId, customerId, customerEmail, customerPhone);
    }

    @DeleteMapping("/items/{itemId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void cancelItem(@PathVariable Integer itemId, @RequestParam String source, @RequestParam(required = false) String reason) {
        activity.cancelItem(itemId, source, reason);
    }

    @PatchMapping("/items/{itemId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void updateItem(@PathVariable Integer itemId, @RequestParam String source, @RequestBody ItemUpdate request) {
        activity.updateItem(itemId, source, request.quantity(), request.note());
    }

    @PostMapping("/tables/{tableId}/acknowledge-call")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void acknowledgeCall(@PathVariable Integer tableId) {
        activity.acknowledgeCall(tableId);
    }

    @GetMapping("/tables/calls")
    public List<TableCallService.CallEvent> getPendingCalls() {
        return tableCalls.pendingCalls();
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> handleDenied(AccessDeniedException error) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of("message", error.getMessage()));
    }

    public record ConfirmItemsRequest(String source, List<Integer> itemIds) {}
    public record PayPalRequest(String source, Long customerId, String customerEmail, String customerPhone) {}
    public record ItemUpdate(Integer quantity, String note) {}
}
