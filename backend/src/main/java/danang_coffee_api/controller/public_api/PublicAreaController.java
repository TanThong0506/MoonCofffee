package danang_coffee_api.controller.public_api;

import danang_coffee_api.dto.response.public_api.AreaDTO;
import danang_coffee_api.service.public_api.PublicAreaService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/public/areas")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Public - Không gian quán (Area)", description = "API hiển thị danh sách khu vực cho khách hàng xem")
public class PublicAreaController {

    private final PublicAreaService publicAreaService;

    @GetMapping
    @Operation(summary = "Lấy toàn bộ danh sách khu vực", description = "Dành cho trang chủ hoặc trang đặt bàn của khách")
    public ResponseEntity<List<AreaDTO>> getAllAreas() {
        // Đã sửa kiểu trả về thành ResponseEntity<List<AreaDTO>>
        return ResponseEntity.ok(publicAreaService.getAllAreas());
    }

}