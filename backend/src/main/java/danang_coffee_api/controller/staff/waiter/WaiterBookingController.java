package danang_coffee_api.controller.staff.waiter;

import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.staff.StaffAttendance.WaiterService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.security.Principal;
import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
@RequestMapping("/api/v1/staff/waiter")
public class WaiterBookingController {
    private final WaiterService waiterService;
    private final UserRepository userRepository;

    @GetMapping("/bookings/upcoming")
    public List<TableMapResponse.BookingSummaryResponse> getUpcomingBookings(Principal principal) {
        return waiterService.getTodayAndUpcomingBookings(waiterId(principal));
    }

    @PostMapping("/bookings/{bookingId}/check-in")
    public Map<String, String> checkInBooking(@PathVariable Integer bookingId,
            @RequestParam(required = false) Integer overrideTableId, Principal principal) {
        return Map.of("message", waiterService.confirmBookingArrival(bookingId, overrideTableId, waiterId(principal)));
    }

    @PostMapping("/tables/{tableId}/check-in-booking")
    public Map<String, String> checkInAtTable(@PathVariable Integer tableId, Principal principal) {
        return Map.of("message", waiterService.checkInBookingByTable(tableId, waiterId(principal)));
    }

    @PostMapping("/bookings/{bookingId}/check-in-group")
    @PreAuthorize("hasAnyRole('WAITER', 'MANAGER', 'OWNER', 'ADMIN') or (hasRole('CASHIER') and hasAuthority('BOOKING_CHECKIN'))")
    public Map<String, String> checkInGroup(@PathVariable Integer bookingId, Principal principal) {
        return Map.of("message", waiterService.confirmGroupArrival(bookingId, waiterId(principal)));
    }

    private Long waiterId(Principal principal) {
        if (principal == null) throw new AccessDeniedException("Vui lòng đăng nhập để xem lịch đặt bàn.");
        return userRepository.findByEmail(principal.getName()).orElseThrow(
                () -> new AccessDeniedException("Không xác định được tài khoản nhân viên.")).getId();
    }
}
