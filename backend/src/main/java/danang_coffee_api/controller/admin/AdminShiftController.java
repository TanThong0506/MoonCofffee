package danang_coffee_api.controller.admin;

import danang_coffee_api.entity.Shift;
import danang_coffee_api.service.admin.AdminShiftService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/shifts")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Quản lý Khuôn mẫu Ca làm", description = "Tạo, sửa, xóa các Ca làm chuẩn (Ca Sáng, Ca Chiều...) và giới hạn số người")
public class AdminShiftController {

    private final AdminShiftService adminShiftService;

    @Operation(summary = "Lấy danh sách các ca làm chuẩn của quán")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SHIFT_VIEW')")
    public ResponseEntity<List<Shift>> getAllShifts() {
        return ResponseEntity.ok(adminShiftService.getAllShifts());
    }

    @Operation(summary = "Tạo ca làm mới")
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SHIFT_CREATE')")
    public ResponseEntity<?> createShift(@RequestBody Shift shift) {
        try {
            Shift newShift = adminShiftService.createShift(shift);
            return ResponseEntity.ok(newShift);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @Operation(summary = "Cập nhật giờ hoặc giới hạn người của ca")
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SHIFT_UPDATE')")
    public ResponseEntity<?> updateShift(@PathVariable Integer id, @RequestBody Shift request) {
        try {
            Shift updatedShift = adminShiftService.updateShift(id, request);
            return ResponseEntity.ok(updatedShift);
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }

    @Operation(summary = "Xóa ca làm")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SHIFT_DELETE')")
    public ResponseEntity<?> deleteShift(@PathVariable Integer id) {
        try {
            adminShiftService.deleteShift(id);
            return ResponseEntity.ok("Đã xóa khuôn mẫu ca làm thành công!");
        } catch (IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (RuntimeException e) {
            return ResponseEntity.notFound().build();
        }
    }
}