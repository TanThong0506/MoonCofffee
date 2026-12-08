package danang_coffee_api.controller.staff.barista;

import danang_coffee_api.dto.response.staff.BaristaBillResponse;
import danang_coffee_api.service.staff.BaristaQueueService.BartenderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;

@RestController
@RequestMapping("/api/v1/staff/bartender")
@RequiredArgsConstructor
@CrossOrigin("*")
@PreAuthorize("hasAnyRole('BARISTA', 'MANAGER', 'ADMIN', 'OWNER')")
@Tag(name = "Nhân viên - Pha chế - Hàng đợi")
public class BartenderOrderController {

    private final BartenderService bartenderService;

    @GetMapping("/bills/pending")
    @Operation(
        summary = "1B. Xem hàng đợi gom theo từng Bill (toàn bộ món & combo trong bill)",
        description = "Gom toàn bộ món/combo theo từng Bill (`orderId` + `source`) giúp Pha chế nhìn tổng quan cả bill, đồng thời có thể hoàn thành từng món lẻ hoặc từng món trong combo."
    )
    public ResponseEntity<?> getPendingBills(
            @Parameter(description = "ID của nhân viên Pha chế (tùy chọn nếu đã chấm công vào ca)", example = "3")
            @RequestParam(required = false) Long baristaId) {
        try {
            List<BaristaBillResponse> data = bartenderService.getPendingBills(baristaId);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "data", data
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }
}
