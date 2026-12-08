package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.response.admin.FeedbackGroupResponse;
import danang_coffee_api.dto.response.admin.FeedbackResponse;
import danang_coffee_api.dto.response.admin.ReviewableProductSearchResponse;
import danang_coffee_api.dto.request.customer.FeedbackRequestDTO;
import danang_coffee_api.dto.response.customer.FeedbackResponseDTO;
import danang_coffee_api.service.admin.AdminFeedbackService;
import danang_coffee_api.service.customer.CustomerFeedbackService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/v1/feedbacks")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Quản lý Đánh giá/Nhận xét (Feedback)", description = "API Xem đánh giá theo sản phẩm và Xóa đánh giá (Admin)")
public class FeedbackController {

    private final AdminFeedbackService feedbackService;
    private final CustomerFeedbackService customerFeedbackService;

    private static final String CAN_VIEW =
            "hasAnyRole('ADMIN', 'OWNER', 'MANAGER') or hasAnyAuthority('FEEDBACK_VIEW', 'FEEDBACK_MANAGE')";
    private static final String CAN_MANAGE = "hasRole('ADMIN') or hasAuthority('FEEDBACK_MANAGE')";

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize(CAN_MANAGE)
    public FeedbackResponseDTO create(@RequestBody FeedbackRequestDTO request) {
        return customerFeedbackService.createFeedbackForManagement(request);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(CAN_MANAGE)
    public FeedbackResponseDTO createWithImage(@RequestPart("request") FeedbackRequestDTO request,
                                               @RequestPart(value = "imageFile", required = false) MultipartFile imageFile) {
        return customerFeedbackService.createFeedbackForManagement(request, imageFile);
    }

    @PutMapping(value = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize(CAN_MANAGE)
    public FeedbackResponseDTO update(@PathVariable Integer id, @RequestBody FeedbackRequestDTO request) {
        return customerFeedbackService.updateFeedbackForManagement(id, request);
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(CAN_MANAGE)
    public FeedbackResponseDTO updateWithImage(@PathVariable Integer id, @RequestPart("request") FeedbackRequestDTO request,
                                               @RequestPart(value = "imageFile", required = false) MultipartFile imageFile) {
        return customerFeedbackService.updateFeedbackForManagement(id, request, imageFile);
    }

    @GetMapping("/reviewable-products")
    @PreAuthorize(CAN_MANAGE)
    public ResponseEntity<ReviewableProductSearchResponse> searchReviewableProducts(
            @RequestParam String q, @RequestParam(defaultValue = "0") int page) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(customerFeedbackService.searchReviewableProductsForManagement(q, page));
    }

    @GetMapping("/groups")
    @PreAuthorize(CAN_VIEW)
    public List<FeedbackGroupResponse> getReviewGroups(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime until) {
        validatePeriod(from, until);
        return feedbackService.getReviewGroups(from, until);
    }

    @GetMapping("/groups/{type}")
    @PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'MANAGER')")
    public ResponseEntity<List<FeedbackResponse>> getReviewGroupDetails(
            @PathVariable String type,
            @RequestParam(required = false) Integer itemId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime until) {
        validatePeriod(from, until);
        if (("PRODUCT".equals(type) || "COMBO".equals(type)) ? itemId == null || itemId < 1
                : !"OTHER".equals(type) || itemId != null) {
            throw new IllegalArgumentException("Nhóm đánh giá không hợp lệ.");
        }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(feedbackService.getReviewGroupDetails(type, itemId, from, until));
    }

    private void validatePeriod(LocalDateTime from, LocalDateTime until) {
        if (from != null && until != null && !from.isBefore(until)) {
            throw new IllegalArgumentException("Khoảng thời gian không hợp lệ.");
        }
    }

    @Operation(summary = "Xóa một nhận xét (Admin)", description = "Xóa đánh giá tiêu cực hoặc spam ra khỏi hệ thống")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('FEEDBACK_DELETE', 'FEEDBACK_MANAGE')")
    public ResponseEntity<String> deleteFeedback(
            @Parameter(description = "ID của nhận xét cần xóa") @PathVariable Integer id) {
        try {
            feedbackService.deleteFeedback(id);
            return ResponseEntity.ok("Đã xóa nhận xét thành công!");
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
}
