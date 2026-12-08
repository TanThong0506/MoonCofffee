package danang_coffee_api.controller.staff.waiter;

import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.service.staff.StaffAttendance.WaiterService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/staff/waiter")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Nhân viên - Phục vụ - Quản lý bàn")
public class WaiterTableController {

    private final WaiterService waiterService;

    @GetMapping("/tables/map")
    @Operation(
        summary = "1. Lấy sơ đồ bàn toàn quán",
        description = "Trả về danh sách bàn nhóm theo khu vực kèm trạng thái EMPTY/RESERVED/OCCUPIED/PAYMENT_REQUESTED, " +
                      "thông tin lịch đặt trước (bookingInfo), toàn bộ hóa đơn (bills) và trạng thái từng món."
    )
    @ApiResponses(value = {
        @ApiResponse(
            responseCode = "200",
            description = "Lấy sơ đồ bàn thành công",
            content = @Content(mediaType = "application/json", schema = @Schema(implementation = TableMapResponse.class))
        ),
        @ApiResponse(responseCode = "400", description = "Chưa chấm công hoặc nhân viên không tồn tại")
    })
    public ResponseEntity<?> getTableMapWithOrders(
            @Parameter(description = "ID Nhân viên Phục vụ", example = "1")
            @RequestParam Long waiterId) {
        try {
            return ResponseEntity.ok(waiterService.getTableMapWithOrders(waiterId));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/tables/{tableId}")
    @Operation(summary = "1.5. Xem chi tiết bàn, lịch đặt trước và toàn bộ hóa đơn/trạng thái món trong phiên")
    public ResponseEntity<?> getTableDetail(
            @PathVariable Integer tableId,
            @RequestParam Long waiterId) {
        try {
            return ResponseEntity.ok(waiterService.getTableDetail(tableId, waiterId));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/tables/{tableId}/release")
    @Operation(summary = "6. Giải phóng bàn (Dọn bàn đón khách mới)")
    public ResponseEntity<?> releaseTable(
            @PathVariable Integer tableId,
            @RequestParam Long waiterId) {
        try {
            String resultMessage = waiterService.releaseTable(tableId, waiterId);
            return ResponseEntity.ok(Map.of("message", resultMessage));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/tables/{fromTableId}/transfer/{toTableId}")
    @Operation(summary = "8. Đổi bàn cho khách đang ngồi (Chuyển toàn bộ đơn hàng, hóa đơn phiên & lịch đặt sang bàn trống mới)")
    public ResponseEntity<?> transferTable(
            @PathVariable Integer fromTableId,
            @PathVariable Integer toTableId,
            @RequestParam Long waiterId) {
        try {
            String msg = waiterService.transferTable(fromTableId, toTableId, waiterId);
            return ResponseEntity.ok(Map.of("message", msg));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
