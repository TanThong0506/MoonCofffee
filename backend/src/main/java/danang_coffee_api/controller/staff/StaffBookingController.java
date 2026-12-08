package danang_coffee_api.controller.staff;

import danang_coffee_api.exception.TableAlreadyBookedException;
import org.springframework.security.access.AccessDeniedException;

import danang_coffee_api.dto.request.staff.StaffBookingRequest;
import danang_coffee_api.service.staff.StaffBookingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/staff/bookings")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(
    name = "Quản lý Đặt Bàn (Admin / Quản lý / Chủ quán / Thu ngân)",
    description = "Xem lịch, tạo yêu cầu, duyệt, từ chối, check-in và xử lý yêu cầu thay đổi đặt bàn."
)
public class StaffBookingController {

    private static final String REVIEW_BOOKING_ACCESS =
            "hasAnyRole('ADMIN', 'CASHIER') or (hasAnyRole('OWNER', 'MANAGER') and hasAuthority('BOOKING_APPROVE'))";

    private final StaffBookingService staffBookingService;

    // =========================================================================
    // XEM DANH SÁCH ĐẶT BÀN
    // =========================================================================
    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'CASHIER', 'MANAGER')")
    @Operation(summary = "2.1 Lấy danh sách đặt bàn (Hỗ trợ lọc theo status, ngày, bàn, từ khóa khách hàng)")
    public ResponseEntity<?> getAllBookings(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(required = false) Integer tableId,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) Long staffId,
            Principal principal) {
        try {
            return ResponseEntity.ok(
                    staffBookingService.getAllBookings(principal, staffId, status, date, tableId, keyword)
            );
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // =========================================================================
    // TẠO MỚI ĐẶT BÀN
    // =========================================================================
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('BOOKING_CREATE')")
    @Operation(
        summary = "3.1 Tạo mới đặt bàn (Admin tạo thẳng APPROVED không cần gửi yêu cầu; tự động gán tài khoản nếu khớp Email/SĐT)"
    )
    public ResponseEntity<?> createBooking(
            @RequestBody StaffBookingRequest request,
            @RequestParam(required = false) Long staffId,
            Principal principal) {
        try {
            return ResponseEntity.ok(Map.of(
                    "status", "SUCCESS",
                    "message", "Tạo lịch đặt bàn thành công!",
                    "data", staffBookingService.createBooking(request, principal, staffId)
            ));
        } catch (TableAlreadyBookedException | AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // =========================================================================
    // 4. DUYỆT / TỪ CHỐI / CHECK-IN / DUYỆT HỦY / DUYỆT ĐỔI MÓN
    // =========================================================================
    @PutMapping("/{bookingId}/approve")
    @PreAuthorize(REVIEW_BOOKING_ACCESS)
    @Operation(summary = "4.1 Duyệt đặt bàn")
    public ResponseEntity<?> approveBooking(
            @PathVariable Integer bookingId,
            @RequestParam(required = false) Long staffId,
            Principal principal) {
        try {
            return ResponseEntity.ok(
                    staffBookingService.approveBooking(bookingId, principal, staffId)
            );
        } catch (TableAlreadyBookedException | AccessDeniedException e) {
            throw e;
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/{bookingId}/reject")
    @PreAuthorize(REVIEW_BOOKING_ACCESS)
    @Operation(summary = "4.2 Từ chối yêu cầu đặt bàn của khách (Bắt buộc ghi rõ lý do)")
    public ResponseEntity<?> rejectBooking(
            @PathVariable Integer bookingId,
            @RequestParam(required = false) String reason,
            @RequestBody(required = false) Map<String, Object> body,
            @RequestParam(required = false) Long staffId,
            Principal principal) {
        try {
            String resolvedReason = reason;
            if ((resolvedReason == null || resolvedReason.isBlank()) && body != null) {
                Object raw = body.get("reason") != null ? body.get("reason") : body.get("cancelReason");
                if (raw != null) {
                    resolvedReason = String.valueOf(raw);
                }
            }
            return ResponseEntity.ok(
                    staffBookingService.rejectBooking(bookingId, resolvedReason, principal, staffId)
            );
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/{bookingId}/check-in")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('BOOKING_CHECKIN')")
    @Operation(summary = "4.3 Xác nhận khách đặt bàn đã đến nhận bàn (Check-in)")
    public ResponseEntity<?> checkInBooking(
            @PathVariable Integer bookingId,
            @RequestParam(required = false) Long staffId,
            Principal principal) {
        try {
            return ResponseEntity.ok(
                    staffBookingService.checkInBooking(bookingId, principal, staffId)
            );
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/{bookingId}/approve-cancel")
    @PreAuthorize(REVIEW_BOOKING_ACCESS)
    @Operation(summary = "4.4 Duyệt yêu cầu hủy đặt bàn từ khách hàng")
    public ResponseEntity<?> approveCancelBooking(
            @PathVariable Integer bookingId,
            @RequestParam(required = false) Long staffId,
            Principal principal) {
        try {
            return ResponseEntity.ok(
                    staffBookingService.approveCancelBooking(bookingId, principal, staffId)
            );
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/{bookingId}/approve-item-update")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('BOOKING_APPROVE')")
    @Operation(summary = "4.5 Duyệt yêu cầu thay đổi món đặt trước của khách hàng")
    public ResponseEntity<?> approvePendingItemUpdate(
            @PathVariable Integer bookingId,
            @RequestParam(required = false) Long staffId,
            Principal principal) {
        try {
            return ResponseEntity.ok(
                    staffBookingService.approvePendingItemUpdate(bookingId, principal, staffId)
            );
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/{bookingId}/reject-item-update")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('BOOKING_APPROVE')")
    @Operation(summary = "4.6 Từ chối yêu cầu thay đổi món đặt trước của khách hàng")
    public ResponseEntity<?> rejectPendingItemUpdate(
            @PathVariable Integer bookingId,
            @RequestParam(required = false) Long staffId,
            Principal principal) {
        try {
            return ResponseEntity.ok(
                    staffBookingService.rejectPendingItemUpdate(bookingId, principal, staffId)
            );
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
