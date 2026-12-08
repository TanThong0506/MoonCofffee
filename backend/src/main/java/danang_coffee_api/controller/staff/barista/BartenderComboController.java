package danang_coffee_api.controller.staff.barista;

import danang_coffee_api.dto.response.staff.BaristaItemResponse;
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
@Tag(name = "Nhân viên - Pha chế - Món thành phần combo")
public class BartenderComboController {

    private final BartenderService bartenderService;

    @PutMapping("/items/{itemId}/combo-items/{comboItemId}/toggle")
    @Operation(
        summary = "5C. Đảo trạng thái hoàn thành từng món con trong Combo (Tích xong <-> Bỏ tích)",
        description = "Cho phép Pha chế tích hoàn thành hoặc bỏ tích nếu bấm nhầm 1 món con trong Combo."
    )
    public ResponseEntity<?> toggleComboSubItem(
            @Parameter(description = "ID dòng combo trong đơn hàng", example = "301")
            @PathVariable Integer itemId,
            @Parameter(description = "ID món thành phần trong bảng combo_items", example = "12")
            @PathVariable Integer comboItemId,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId,
            @Parameter(description = "Nguồn bảng dữ liệu (ORDER_TABLE hoặc ORDER_DETAIL)", example = "ORDER_TABLE")
            @RequestParam(required = false) String source) {
        try {
            BaristaItemResponse updated = bartenderService.toggleComboSubItem(itemId, comboItemId, baristaId, source);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Đã cập nhật trạng thái món trong Combo!",
                "data", updated
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }
}
