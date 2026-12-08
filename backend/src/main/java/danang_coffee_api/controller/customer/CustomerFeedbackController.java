package danang_coffee_api.controller.customer;

import danang_coffee_api.dto.request.customer.FeedbackRequestDTO;
import danang_coffee_api.service.customer.CustomerFeedbackService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/customer/feedback")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Customer Feedback API", description = "Đánh giá đơn hàng & sản phẩm dành cho Khách hàng")
public class CustomerFeedbackController {

    private final CustomerFeedbackService feedbackService;

    @DeleteMapping("/{feedbackId}")
    public ResponseEntity<Void> deleteOwnFeedback(@PathVariable Integer feedbackId) {
        feedbackService.deleteOwnFeedback(feedbackId);
        return ResponseEntity.noContent().build();
    }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Gửi đánh giá (Yêu cầu đã đăng nhập, đã thanh toán và món đã phục vụ)")
    public ResponseEntity<?> createFeedback(@RequestBody FeedbackRequestDTO request) {
        try {
            return ResponseEntity.ok(feedbackService.createFeedback(request));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @GetMapping("/check-eligibility")
    @Operation(summary = "Kiểm tra đơn hàng có đủ điều kiện để đánh giá hay không")
    public ResponseEntity<?> checkEligibility(
            @RequestParam Integer orderDetailId,
            @RequestParam(required = false) Long customerId) {
        try {
            return ResponseEntity.ok(feedbackService.checkOrderEligibility(orderDetailId, customerId));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @GetMapping("/product/{productId}")
    @Operation(summary = "Xem thống kê sao và đánh giá của một sản phẩm")
    public ResponseEntity<?> getFeedbacksByProduct(@PathVariable Integer productId) {
        try {
            return ResponseEntity.ok(feedbackService.getFeedbacksByProduct(productId));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @GetMapping("/order/{orderDetailId}")
    @Operation(summary = "Xem đánh giá của một đơn hàng cụ thể")
    public ResponseEntity<?> getFeedbackByOrder(@PathVariable Integer orderDetailId) {
        try {
            return ResponseEntity.ok(feedbackService.getFeedbackByOrder(orderDetailId));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PutMapping(value = "/{feedbackId}", consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Chỉnh sửa đánh giá đã gửi của khách hàng")
    public ResponseEntity<?> updateFeedback(
            @PathVariable Integer feedbackId,
            @RequestBody FeedbackRequestDTO request) {
        try {
            return ResponseEntity.ok(feedbackService.updateFeedback(feedbackId, request));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }
    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> createFeedbackWithImage(@RequestPart("request") FeedbackRequestDTO request,
            @RequestPart(value = "imageFile", required = false) MultipartFile imageFile) {
        try {
            return ResponseEntity.ok(feedbackService.createFeedback(request, imageFile));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

    @PutMapping(value = "/{feedbackId}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> updateFeedbackWithImage(@PathVariable Integer feedbackId,
            @RequestPart("request") FeedbackRequestDTO request,
            @RequestPart(value = "imageFile", required = false) MultipartFile imageFile) {
        try {
            return ResponseEntity.ok(feedbackService.updateFeedback(feedbackId, request, imageFile));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        }
    }

}
