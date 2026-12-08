package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.CoffeeTableRequest;
import danang_coffee_api.service.admin.AdminTableService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;


@RestController
@RequestMapping("/api/v1/admin/tables")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Quản lý Bàn (Coffee Tables)", description = "Các API Thêm, Sửa, Xóa và Lấy danh sách Bàn kèm mã định danh QR (tableCode)")
public class AdminTableController {

    private final AdminTableService adminTableService;

    @Operation(summary = "Thêm Bàn mới", description = "Tạo một bàn mới và gắn vào Khu vực. Có thể truyền `tableCode` tùy chỉnh hoặc để hệ thống tự động sinh (VD: T1_BAN01)")
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TABLE_CREATE')")
    public ResponseEntity<?> createTable(@RequestBody CoffeeTableRequest request) {
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(adminTableService.createTable(request));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @Operation(summary = "Sửa thông tin Bàn", description = "Cập nhật tên bàn, mã tableCode (dùng in QR), sức chứa (capacity) hoặc chuyển bàn sang Khu vực khác")
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TABLE_UPDATE')")
    public ResponseEntity<?> updateTable(
            @Parameter(description = "ID của Bàn cần sửa") @PathVariable Integer id,
            @RequestBody CoffeeTableRequest request) {
        try {
            return ResponseEntity.ok(adminTableService.updateTable(id, request));
        } catch (IllegalArgumentException | IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @Operation(summary = "Xóa Bàn", description = "Xóa bàn khỏi hệ thống. Chỉ cho phép xóa khi bàn đang ở trạng thái Trống (AVAILABLE)")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TABLE_DELETE')")
    public ResponseEntity<String> deleteTable(
            @Parameter(description = "ID của Bàn cần xóa") @PathVariable Integer id) {
        try {
            adminTableService.deleteTable(id);
            return ResponseEntity.ok("Xóa bàn thành công!");
        } catch (IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}
