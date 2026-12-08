package danang_coffee_api.controller.staff;

import danang_coffee_api.dto.request.admin.NewsAdminRequest;
import danang_coffee_api.dto.request.admin.NewsWorkflowRequest;
import danang_coffee_api.dto.response.admin.NewsAdminResponse;
import danang_coffee_api.service.NewsWorkflowService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.BindingResult;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.Map;

@RestController
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'MANAGER', 'CASHIER', 'WAITER', 'BARISTA', 'STAFF')")
@RequestMapping("/api/v1/staff/news")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Staff - Quản lý Tin tức (Nhân viên)")
public class StaffNewsController {

    private final NewsWorkflowService newsWorkflowService;

    @GetMapping("/capabilities")
    public Map<String, Boolean> getCapabilities() {
        return Map.of("canPublishDirectly", newsWorkflowService.canPublishDirectly());
    }

    @GetMapping
    @Operation(summary = "Xem danh sách tất cả bài viết trên hệ thống")
    public ResponseEntity<List<NewsAdminResponse>> getAllNews() {
        return ResponseEntity.ok(newsWorkflowService.getAllNews());
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Tạo bài viết mới (Trạng thái mặc định: Chờ duyệt, tối đa 3 ảnh)")
    public ResponseEntity<?> createNews(
            @Valid @ModelAttribute NewsAdminRequest request,
            BindingResult bindingResult,
            @Parameter(description = "Chọn từ 0 đến 3 ảnh bài viết")
            @RequestParam(value = "imageFiles", required = false) List<MultipartFile> imageFiles) {

        if (bindingResult.hasErrors()) {
            return ResponseEntity.badRequest().body(Map.of("message", bindingResult.getFieldError().getDefaultMessage()));
        }

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(newsWorkflowService.createNews(request, imageFiles));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Sửa bài viết (Nhân viên chỉ sửa được bài do chính mình tạo)")
    public ResponseEntity<?> updateNews(
            @PathVariable Integer id,
            @Valid @ModelAttribute NewsAdminRequest request,
            BindingResult bindingResult,
            @Parameter(description = "Chọn danh sách ảnh mới (Nếu có)")
            @RequestParam(value = "imageFiles", required = false) List<MultipartFile> imageFiles) {

        if (bindingResult.hasErrors()) {
            return ResponseEntity.badRequest().body(Map.of("message", bindingResult.getFieldError().getDefaultMessage()));
        }

        return ResponseEntity.ok(newsWorkflowService.updateNews(id, request, imageFiles));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Xóa bài viết (Nhân viên chỉ xóa được bài do chính mình tạo)")
    public ResponseEntity<Map<String, String>> deleteNews(@PathVariable Integer id) {
        newsWorkflowService.deleteNews(id);
        return ResponseEntity.ok(Map.of("message", "Đã xóa bài viết thành công!"));
    }
    @PatchMapping("/{id}/workflow")
    public NewsAdminResponse applyAction(@PathVariable Integer id, @Valid @RequestBody NewsWorkflowRequest request) {
        return newsWorkflowService.applyAction(id, request);
    }

}
