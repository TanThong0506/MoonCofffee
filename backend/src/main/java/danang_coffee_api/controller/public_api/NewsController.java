package danang_coffee_api.controller.public_api;

import danang_coffee_api.dto.response.NewsResponse;
import danang_coffee_api.service.public_api.NewsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/public/news") // <-- THÊM /public ĐỂ SPRING SECURITY CHO KHÁCH XEM FREELY
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Tin tức & Thông báo (News)", description = "API hiển thị tin tức, thông báo cho nhân viên và khách hàng")
public class NewsController {

    private final NewsService newsService;

    @GetMapping
    @Operation(summary = "Lấy danh sách tin tức mới nhất", description = "Có hỗ trợ phân trang")
    public ResponseEntity<Page<NewsResponse>> getAllNews(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        return ResponseEntity.ok(newsService.getLatestNews(page, size));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Xem chi tiết một bài viết", description = "Dùng khi người dùng bấm vào đọc bài cụ thể")
    public ResponseEntity<NewsResponse> getNewsById(@PathVariable Integer id) {
        return ResponseEntity.ok(newsService.getNewsDetail(id));
    }
}