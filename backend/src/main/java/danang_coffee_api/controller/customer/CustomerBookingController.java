package danang_coffee_api.controller.customer;

import danang_coffee_api.dto.response.customer.CustomerHistoryPage;
import danang_coffee_api.dto.response.customer.CustomerCheckedInTable;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.service.customer.BookingService.HistoryTimeFilter;
import danang_coffee_api.dto.request.public_api.CancelBookingRequest;
import danang_coffee_api.dto.request.public_api.CreateBookingRequest;
import danang_coffee_api.dto.request.public_api.UpdateBookingRequest;
import danang_coffee_api.dto.response.public_api.BookingResponse;
import danang_coffee_api.dto.response.public_api.CoffeeTableDTO;
import danang_coffee_api.entity.User;
import danang_coffee_api.service.customer.BookingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;

@RestController
@RequestMapping("/api/v1/customer/bookings")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Customer - Đặt Bàn (Yêu cầu Token)", description = "API cho Khách hàng đã đăng nhập để kiểm tra bàn trống, đặt bàn, đặt món trước, cập nhật/hủy & check-in")
public class CustomerBookingController {

    private final BookingService bookingService;

    @Operation(summary = "Kiểm tra danh sách bàn khả dụng theo ngày giờ khách chọn (chặn 4 tiếng nếu bàn đang có khách)")
    @GetMapping("/tables")
    public ResponseEntity<List<CoffeeTableDTO>> getAvailableTables(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime bookingTime) {
        return ResponseEntity.ok(bookingService.getAvailableTablesForBooking(bookingTime));
    }

    @Operation(summary = "Khách hàng tạo đơn đặt bàn (chỉ đặt bàn hoặc kèm món + size + topping + voucher)")
    @PostMapping
    public ResponseEntity<BookingResponse> createBooking(
            @AuthenticationPrincipal User currentUser,
            @RequestBody CreateBookingRequest request) {
        return ResponseEntity.ok(bookingService.createBooking(currentUser.getId(), request));
    }

    @Operation(summary = "Xem lịch sử đặt bàn của mình, 20 mục mỗi trang")
    @GetMapping("/my-bookings")
    public CustomerHistoryPage<BookingResponse> getMyBookings(
            @AuthenticationPrincipal User currentUser,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "ALL") HistoryTimeFilter time,
            @RequestParam(required = false) BookingStatus status) {
        return bookingService.getMyBookings(currentUser.getId(), page, time, status);
    }

    @Operation(summary = "Xem các bàn đã check-in còn đang phục vụ của tài khoản hiện tại")
    @GetMapping("/active-tables")
    public List<CustomerCheckedInTable> getCheckedInTables(@AuthenticationPrincipal User currentUser) {
        return bookingService.getCheckedInTables(currentUser.getId());
    }

    @Operation(summary = "Xem lịch đặt đã duyệt gần nhất trong 15 phút tới")
    @GetMapping("/upcoming-reminder")
    public ResponseEntity<BookingResponse> getUpcomingReminder(@AuthenticationPrincipal User currentUser) {
        return bookingService.getUpcomingReminder(currentUser.getId())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    @Operation(summary = "Xem chi tiết 1 đơn đặt bàn & hóa đơn thanh toán")
    @GetMapping("/{bookingId}")
    public ResponseEntity<BookingResponse> getBookingDetail(
            @PathVariable Integer bookingId,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(bookingService.getBookingDetail(bookingId, currentUser.getId()));
    }

    @Operation(summary = "Khách hàng gửi yêu cầu hủy đơn đặt bàn (chờ nhân viên duyệt)")
    @PostMapping("/{bookingId}/request-cancel")
    public ResponseEntity<BookingResponse> requestCancelBooking(
            @PathVariable Integer bookingId,
            @RequestBody(required = false) CancelBookingRequest request,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(bookingService.requestCancelBooking(bookingId, currentUser.getId(), request));
    }

    @Operation(summary = "Khách hàng cập nhật đặt bàn (đổi khu vực, bàn, giờ hẹn, món đặt trước - có check trùng lịch)")
    @PutMapping("/{bookingId}/update")
    public ResponseEntity<BookingResponse> updateBooking(
            @PathVariable Integer bookingId,
            @RequestBody UpdateBookingRequest request,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(bookingService.requestUpdateBooking(bookingId, currentUser.getId(), request));
    }

    @Operation(summary = "Khách hàng tự Check-in nhận bàn khi tới quán")
    @PostMapping("/{bookingId}/check-in")
    public ResponseEntity<String> checkInBooking(
            @PathVariable Integer bookingId,
            @AuthenticationPrincipal User currentUser) {
        return ResponseEntity.ok(bookingService.checkInBooking(bookingId, currentUser.getId()));
    }
}
