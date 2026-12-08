package danang_coffee_api.controller.staff.cashier;

import danang_coffee_api.service.staff.CashierOrderService.CashierService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/staff/cashier")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Nhân viên - Thu ngân - Quản lý bàn")
public class CashierTableController {

    private final CashierService cashierService;

    @GetMapping("/table-map")
    @Operation(summary = "1.2 Lấy sơ đồ bàn gom nhóm theo khu vực kèm danh sách hóa đơn & khách hàng")
    public ResponseEntity<?> getTableMap(@RequestParam(required = false) Long cashierId) {
        try {
            return ResponseEntity.ok(cashierService.getTableMapWithOrders(cashierId));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/tables/{tableId}/order")
    @Operation(summary = "2. Lấy chi tiết phiên bàn (Toàn bộ hóa đơn từ lúc mở bàn + trạng thái từng món)")
    public ResponseEntity<?> getTableOrder(
            @PathVariable Integer tableId,
            @RequestParam(required = false) Long cashierId) {
        try {
            return ResponseEntity.ok(cashierService.getTableSessionDetail(tableId, cashierId));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
