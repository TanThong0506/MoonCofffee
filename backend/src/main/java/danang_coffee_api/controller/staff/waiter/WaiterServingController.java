package danang_coffee_api.controller.staff.waiter;

import danang_coffee_api.service.staff.StaffAttendance.WaiterService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/staff/waiter")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Nhân viên - Phục vụ - Giao món")
public class WaiterServingController {

    private final WaiterService waiterService;

    @PutMapping("/items/{itemId}/serve")
    @Operation(summary = "4. Xác nhận bưng món (cập nhật SERVED cho cả nhân viên & khách hàng)")
    public ResponseEntity<?> serveItem(
            @PathVariable Integer itemId,
            @RequestParam(required = false) String source,
            @RequestParam Long waiterId) {
        try {
            waiterService.confirmItemServed(itemId, source, waiterId);
            return ResponseEntity.ok(Map.of("message", "Đã xác nhận bưng nước thành công!"));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
