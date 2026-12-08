package danang_coffee_api.controller.staff.barista;

import danang_coffee_api.service.staff.BaristaQueueService.BartenderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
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
import org.springframework.security.access.prepost.PreAuthorize;

@RestController
@RequestMapping("/api/v1/staff/bartender")
@RequiredArgsConstructor
@CrossOrigin("*")
@PreAuthorize("hasAnyRole('BARISTA', 'MANAGER', 'ADMIN', 'OWNER')")
@Tag(name = "Nhân viên - Pha chế - Xử lý pha chế")
public class BartenderPreparationController {

    private final BartenderService bartenderService;

    @PutMapping("/orders/{orderId}/confirm")
    @Operation(
        summary = "2. Xác nhận bắt đầu làm cả Bill (PENDING -> PREPARING)",
        description = "Chuyển toàn bộ món/combo đang chờ (`PENDING`) trong bill sang `PREPARING`."
    )
    public ResponseEntity<?> confirmOrder(
            @Parameter(description = "Số Bill / Mã đơn hàng", example = "105")
            @PathVariable Integer orderId,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId,
            @Parameter(description = "Nguồn bảng dữ liệu (ORDER_TABLE hoặc ORDER_DETAIL)", example = "ORDER_TABLE")
            @RequestParam(required = false) String source) {
        try {
            bartenderService.confirmOrder(orderId, baristaId, source);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Đã nhận bill! Bắt đầu pha chế."
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @PutMapping("/items/{itemId}/start")
    @Operation(
        summary = "3. Bắt đầu làm từng món lẻ hoặc combo trong bill (PENDING -> PREPARING)",
        description = "Pha chế bấm nhận làm 1 món lẻ hoặc combo đang ở trạng thái `PENDING`."
    )
    public ResponseEntity<?> startItem(
            @Parameter(description = "ID chi tiết món/combo cần bắt đầu làm", example = "301")
            @PathVariable Integer itemId,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId,
            @Parameter(description = "Nguồn bảng dữ liệu (ORDER_TABLE hoặc ORDER_DETAIL)", example = "ORDER_TABLE")
            @RequestParam(required = false) String source) {
        try {
            bartenderService.startItem(itemId, baristaId, source);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Đã bắt đầu làm món!"
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @PutMapping("/orders/{orderId}/complete")
    @Operation(
        summary = "4. Báo hoàn thành cả Bill (PREPARING -> COMPLETED)",
        description = "Chuyển toàn bộ món/combo đang pha chế (`PREPARING`) trong bill sang `COMPLETED`."
    )
    public ResponseEntity<?> completeOrder(
            @Parameter(description = "Số Bill / Mã đơn hàng", example = "105")
            @PathVariable Integer orderId,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId,
            @Parameter(description = "Nguồn bảng dữ liệu (ORDER_TABLE hoặc ORDER_DETAIL)", example = "ORDER_TABLE")
            @RequestParam(required = false) String source) {
        try {
            bartenderService.completeOrder(orderId, baristaId, source);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Pha chế hoàn tất cả bill!"
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @PutMapping("/items/{itemId}/complete")
    @Operation(
        summary = "5A. Báo hoàn thành từng món lẻ hoặc hoàn thành toàn bộ Combo (PREPARING -> COMPLETED)",
        description = "Chuyển 1 món/combo đang làm (`PREPARING`) sang `COMPLETED`."
    )
    public ResponseEntity<?> completeItem(
            @Parameter(description = "ID chi tiết món/combo cần hoàn thành", example = "301")
            @PathVariable Integer itemId,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId,
            @Parameter(description = "Nguồn bảng dữ liệu (ORDER_TABLE hoặc ORDER_DETAIL)", example = "ORDER_TABLE")
            @RequestParam(required = false) String source) {
        try {
            bartenderService.completeItem(itemId, baristaId, source);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Đã hoàn thành món!"
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @PutMapping("/items/{itemId}/cancel")
    @Operation(
        summary = "6. Hủy món / Combo kèm lý do (PENDING/PREPARING -> CANCELLED)",
        description = "Pha chế hủy món/combo (hết nguyên liệu, lỗi máy...) đối với các đơn chưa thanh toán (`UNPAID`) và lưu lý do."
    )
    public ResponseEntity<?> cancelItem(
            @Parameter(description = "ID chi tiết món/combo cần hủy", example = "301")
            @PathVariable Integer itemId,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId,
            @Parameter(description = "Lý do hủy món", example = "Hết nguyên liệu pha chế")
            @RequestParam String cancelReason,
            @Parameter(description = "Nguồn bảng dữ liệu (ORDER_TABLE hoặc ORDER_DETAIL)", example = "ORDER_TABLE")
            @RequestParam(required = false) String source) {
        try {
            bartenderService.cancelItem(itemId, baristaId, cancelReason, source);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Đã hủy món thành công!"
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }
}
