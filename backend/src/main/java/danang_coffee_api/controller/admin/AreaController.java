package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.AreaRequest;
import danang_coffee_api.dto.response.admin.CoffeeTableResponse;
import danang_coffee_api.dto.response.public_api.AreaDTO;
import danang_coffee_api.service.admin.AdminTableService;
import danang_coffee_api.service.admin.AreaService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/admin/areas")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Quản lý Khu Vực", description = "Các API Thêm, Sửa, Xóa và Lấy danh sách Khu vực")
public class AreaController {

    private final AreaService areaService;
    private final AdminTableService adminTableService;

    @Operation(summary = "Lấy danh sách tất cả Khu vực")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('AREA_VIEW')")
    public ResponseEntity<List<AreaDTO>> getAllAreas() {
        return ResponseEntity.ok(areaService.getAllAreas());
    }

    @Operation(summary = "Lấy danh sách Bàn theo Khu vực")
    @GetMapping("/{areaId}/tables")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('TABLE_VIEW')")
    public ResponseEntity<List<CoffeeTableResponse>> getTablesByArea(@PathVariable Integer areaId) {
        return ResponseEntity.ok(adminTableService.getTablesByArea(areaId));
    }

    @Operation(summary = "Thêm Khu vực mới")
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('AREA_CREATE')")
    public ResponseEntity<?> createArea(@ModelAttribute AreaRequest request) {
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(areaService.createArea(request));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Lỗi hệ thống: " + e.getMessage());
        }
    }

    @Operation(summary = "Cập nhật Khu vực")
    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('AREA_UPDATE')")
    public ResponseEntity<?> updateArea(@PathVariable Integer id, @ModelAttribute AreaRequest request) {
        try {
            return ResponseEntity.ok(areaService.updateArea(id, request));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Lỗi hệ thống: " + e.getMessage());
        }
    }

    @Operation(summary = "Xóa Khu vực")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('AREA_DELETE')")
    public ResponseEntity<String> deleteArea(@PathVariable Integer id) {
        try {
            areaService.deleteArea(id);
            return ResponseEntity.ok("Xóa khu vực thành công!");
        } catch (IllegalStateException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (RuntimeException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(e.getMessage());
        }
    }
}