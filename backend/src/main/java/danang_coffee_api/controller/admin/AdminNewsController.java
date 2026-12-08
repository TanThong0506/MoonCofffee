package danang_coffee_api.controller.admin;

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
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'MANAGER')")
@RequestMapping("/api/v1/admin/news")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Quản lý Tin tức & Bài viết")
public class AdminNewsController {

    private final NewsWorkflowService newsWorkflowService;

    @GetMapping("/capabilities")
    public Map<String, Boolean> getCapabilities() {
        return Map.of("canPublishDirectly", newsWorkflowService.canPublishDirectly());
    }

    @GetMapping
    @Operation(summary = "Lấy danh sách tất cả tin tức")
    public ResponseEntity<List<NewsAdminResponse>> getAllNews() {
        return ResponseEntity.ok(newsWorkflowService.getAllNews());
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Tạo bài viết mới (Chọn từ 0 đến 3 ảnh)")
    public ResponseEntity<?> createNews(
            @Valid @RequestPart("request") NewsAdminRequest request,
            BindingResult bindingResult,
            @Parameter(description = "Danh sách từ 0 đến 3 ảnh")
            @RequestPart(value = "imageFiles", required = false) List<MultipartFile> imageFiles) {

        if (bindingResult.hasErrors()) {
            return ResponseEntity.badRequest().body(bindingResult.getFieldError().getDefaultMessage());
        }

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(newsWorkflowService.createNews(request, imageFiles));
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Operation(summary = "Cập nhật bài viết")
    public ResponseEntity<?> updateNews(
            @PathVariable Integer id,
            @Valid @RequestPart("request") NewsAdminRequest request,
            BindingResult bindingResult,
            @Parameter(description = "Danh sách ảnh mới (Nếu có)")
            @RequestPart(value = "imageFiles", required = false) List<MultipartFile> imageFiles) {

        if (bindingResult.hasErrors()) {
            return ResponseEntity.badRequest().body(bindingResult.getFieldError().getDefaultMessage());
        }

        return ResponseEntity.ok(newsWorkflowService.updateNews(id, request, imageFiles));
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Xóa bài viết")
    public ResponseEntity<String> deleteNews(@PathVariable Integer id) {
        newsWorkflowService.deleteNews(id);
        return ResponseEntity.ok("Đã xóa bài viết thành công!");
    }

    @PatchMapping("/{id}/workflow")
    public NewsAdminResponse applyAction(@PathVariable Integer id, @Valid @RequestBody NewsWorkflowRequest request) {
        return newsWorkflowService.applyAction(id, request);
    }

}
