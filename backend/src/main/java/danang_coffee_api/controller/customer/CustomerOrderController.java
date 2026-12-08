package danang_coffee_api.controller.customer;

import danang_coffee_api.service.customer.CustomerOrderService;
import danang_coffee_api.service.customer.CustomerOrderService.ReviewFilter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/customer/orders") // Đuôi /customer/... bắt buộc đăng nhập
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Customer - Lịch sử Hóa đơn", description = "Các API tra cứu lịch sử hóa đơn của tài khoản")
public class CustomerOrderController {

    private final CustomerOrderService customerOrderService;

    @Operation(summary = "Xem hóa đơn của mình, 20 mục mỗi trang")
    @GetMapping
    public ResponseEntity<?> getMyOrders(
            Principal principal,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "ALL") ReviewFilter review,
            @RequestParam(required = false) Integer highlightedId) {
        try {
            if (principal == null) {
                return ResponseEntity.status(401).body(Map.of("error", "Vui lòng đăng nhập để xem lịch sử!"));
            }
            String email = principal.getName();
            return ResponseEntity.ok(customerOrderService.getMyOrders(email, page, review, highlightedId));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Xem chi tiết một hóa đơn theo ID")
    @GetMapping("/{orderId}")
    public ResponseEntity<?> getOrderDetailById(Principal principal, @PathVariable Integer orderId) {
        try {
            if (principal == null) {
                return ResponseEntity.status(401).body(Map.of("error", "Vui lòng đăng nhập!"));
            }
            String email = principal.getName();
            return ResponseEntity.ok(customerOrderService.getOrderDetailById(email, orderId));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }
}
