package danang_coffee_api.controller.staff.barista;

import danang_coffee_api.dto.response.staff.BaristaMenuItemResponse;
import danang_coffee_api.service.staff.BaristaQueueService.BartenderService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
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
import java.util.List;
import java.util.Map;
import org.springframework.security.access.prepost.PreAuthorize;

@RestController
@RequestMapping("/api/v1/staff/bartender")
@RequiredArgsConstructor
@CrossOrigin("*")
@PreAuthorize("hasAnyRole('BARISTA', 'MANAGER', 'ADMIN', 'OWNER')")
@Tag(name = "Nhân viên - Pha chế - Quản lý trạng thái menu")
public class BartenderMenuController {

    private final BartenderService bartenderService;

    @GetMapping("/menu/products")
    @Operation(
        summary = "7.1 Xem toàn bộ danh sách Món (không giá) để theo dõi & bật/tắt hoạt động",
        description = "Trả về toàn bộ món chưa bị xóa cùng trạng thái `isAvailable` (true = Đang hoạt động, false = Tạm hết)."
    )
    public ResponseEntity<?> getAllProducts(
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId) {
        try {
            List<BaristaMenuItemResponse> data = bartenderService.getAllProductsForBarista(baristaId);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "data", data
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @PutMapping("/menu/products/{productId}/toggle")
    @Operation(
        summary = "7.2 Bật / Tắt hoạt động của 1 Món (isAvailable)",
        description = "Nếu không truyền `isAvailable`, hệ thống tự động đảo trạng thái hiện tại (Bật <-> Tắt)."
    )
    public ResponseEntity<?> toggleProductAvailability(
            @Parameter(description = "ID món cần bật/tắt", example = "5")
            @PathVariable Integer productId,
            @Parameter(description = "Trạng thái mong muốn (true = Bật, false = Tắt). Để trống để tự đảo trạng thái.")
            @RequestParam(required = false) Boolean isAvailable,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId) {
        try {
            BaristaMenuItemResponse updated = bartenderService.toggleProductAvailability(productId, isAvailable, baristaId);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", Boolean.TRUE.equals(updated.getIsAvailable())
                        ? "Đã BẬT hoạt động món: " + updated.getName()
                        : "Đã TẮT (tạm hết) món: " + updated.getName(),
                "data", updated
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @GetMapping("/menu/toppings")
    @Operation(
        summary = "7.3 Xem toàn bộ danh sách Topping (không giá) để theo dõi & bật/tắt hoạt động",
        description = "Trả về toàn bộ topping chưa bị xóa cùng trạng thái `isAvailable`."
    )
    public ResponseEntity<?> getAllToppings(
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId) {
        try {
            List<BaristaMenuItemResponse> data = bartenderService.getAllToppingsForBarista(baristaId);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "data", data
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @PutMapping("/menu/toppings/{toppingId}/toggle")
    @Operation(
        summary = "7.4 Bật / Tắt hoạt động của 1 Topping (isAvailable)",
        description = "Nếu không truyền `isAvailable`, hệ thống tự động đảo trạng thái hiện tại (Bật <-> Tắt)."
    )
    public ResponseEntity<?> toggleToppingAvailability(
            @Parameter(description = "ID topping cần bật/tắt", example = "2")
            @PathVariable Integer toppingId,
            @Parameter(description = "Trạng thái mong muốn (true = Bật, false = Tắt). Để trống để tự đảo trạng thái.")
            @RequestParam(required = false) Boolean isAvailable,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId) {
        try {
            BaristaMenuItemResponse updated = bartenderService.toggleToppingAvailability(toppingId, isAvailable, baristaId);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", Boolean.TRUE.equals(updated.getIsAvailable())
                        ? "Đã BẬT hoạt động topping: " + updated.getName()
                        : "Đã TẮT (tạm hết) topping: " + updated.getName(),
                "data", updated
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @GetMapping("/menu/combos")
    @Operation(
        summary = "7.5 Xem toàn bộ danh sách Combo (không giá, kèm danh sách món thành phần) để theo dõi & bật/tắt",
        description = "Trả về toàn bộ combo chưa bị xóa cùng trạng thái `isAvailable` và danh sách món con trong combo."
    )
    public ResponseEntity<?> getAllCombos(
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId) {
        try {
            List<BaristaMenuItemResponse> data = bartenderService.getAllCombosForBarista(baristaId);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "data", data
            ));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of(
                "status", "ERROR",
                "message", e.getMessage()
            ));
        }
    }

    @PutMapping("/menu/combos/{comboId}/toggle")
    @Operation(
        summary = "7.6 Bật / Tắt hoạt động của 1 Combo (isAvailable)",
        description = "Cập nhật trạng thái `isAvailable` của Combo và đồng bộ WebSocket realtime tới Khách hàng, Phục vụ và Thu ngân."
    )
    public ResponseEntity<?> toggleComboAvailability(
            @Parameter(description = "ID combo cần bật/tắt", example = "2")
            @PathVariable Integer comboId,
            @Parameter(description = "Trạng thái mong muốn (true = Bật, false = Tắt). Để trống để tự đảo trạng thái.")
            @RequestParam(required = false) Boolean isAvailable,
            @Parameter(description = "ID của nhân viên Pha chế", example = "3")
            @RequestParam(required = false) Long baristaId) {
        try {
            BaristaMenuItemResponse updated = bartenderService.toggleComboAvailability(comboId, isAvailable, baristaId);
            return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", Boolean.TRUE.equals(updated.getIsAvailable())
                        ? "Đã BẬT hoạt động combo: " + updated.getName()
                        : "Đã TẮT (tạm ngừng) combo: " + updated.getName(),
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
