package danang_coffee_api.controller.staff;

import danang_coffee_api.dto.request.staff.LeaveRequestDTO;
import danang_coffee_api.dto.request.staff.ShiftRequestDTO;
import danang_coffee_api.dto.request.staff.SwapShiftDTO;
import danang_coffee_api.dto.response.staff.AttendanceSummaryDTO;
import danang_coffee_api.dto.response.staff.PersonalScheduleWeekResponse;
import danang_coffee_api.dto.response.staff.ScheduleAttendanceResponseDTO;
import danang_coffee_api.dto.response.staff.SwappableScheduleResponse;
import danang_coffee_api.entity.Shift;
import danang_coffee_api.service.staff.StaffAttendanceService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.Data;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/staff/attendance")
@RequiredArgsConstructor
@CrossOrigin("*")
public class StaffAttendanceController {

    private final StaffAttendanceService staffAttendanceService;

    // 1. DANH SÁCH CA LÀM CHUẨN
    @GetMapping("/shifts")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_VIEW')")
    public ResponseEntity<List<Shift>> getAvailableShifts() {
        return ResponseEntity.ok(staffAttendanceService.getAvailableShifts());
    }

    // 2. XEM LỊCH LÀM VIỆC & ĐỒNG NGHIỆP ĐỔI CA
    @GetMapping("/my-schedule/{staffId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_VIEW')")
    public ResponseEntity<List<ScheduleAttendanceResponseDTO>> getMySchedule(@PathVariable Long staffId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(staffAttendanceService.getMySchedule(staffId));
    }

    @GetMapping("/my-schedule")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_VIEW')")
    public ResponseEntity<PersonalScheduleWeekResponse> getMyScheduleWeek(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(staffAttendanceService.getMyScheduleWeek(startDate));
    }

    @GetMapping("/colleagues")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('STAFF_SCHEDULE_VIEW', 'STAFF_SCHEDULE_SWAP')")
    public ResponseEntity<?> getColleagues(@RequestParam(required = false) Long currentUserId) {
        try {
            return ResponseEntity.ok(staffAttendanceService.getColleagues(currentUserId));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/colleagues/{targetUserId}/swappable-schedules")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('STAFF_SCHEDULE_VIEW', 'STAFF_SCHEDULE_SWAP')")
    public ResponseEntity<?> getSwappableSchedules(
            @PathVariable Long targetUserId,
            @RequestParam(required = false) Long requesterId
    ) {
        try {
            return ResponseEntity.ok(staffAttendanceService.getSwappableSchedulesOfColleague(requesterId, targetUserId));
        } catch (AccessDeniedException e) {
            throw e;
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/my-swappable-schedules")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_SWAP')")
    public ResponseEntity<List<SwappableScheduleResponse>> getMySwappableSchedules() {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(staffAttendanceService.getMySwappableSchedules());
    }

    // 3. ĐĂNG KÝ, SỬA, XÓA CA LÀM (TỪ TUẦN TỚI TRỞ ĐI)
    @PostMapping("/register-week")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_REGISTER')")
    public ResponseEntity<?> registerWeeklySchedule(
            @RequestParam Long staffId,
            @RequestBody List<ShiftRequestDTO> shiftRequests
    ) {
        try {
            return ResponseEntity.ok(staffAttendanceService.registerWeeklySchedule(staffId, shiftRequests));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PutMapping("/register/{scheduleId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_REGISTER')")
    public ResponseEntity<?> updateRegisteredShift(
            @PathVariable Integer scheduleId,
            @RequestParam Long staffId,
            @RequestBody ShiftRequestDTO request
    ) {
        try {
            return ResponseEntity.ok(staffAttendanceService.updateRegisteredShift(staffId, scheduleId, request));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @DeleteMapping("/register/{scheduleId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_REGISTER')")
    public ResponseEntity<?> deleteRegisteredShift(
            @PathVariable Integer scheduleId,
            @RequestParam Long staffId
    ) {
        try {
            return ResponseEntity.ok(staffAttendanceService.deleteRegisteredShift(staffId, scheduleId));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // 4. XIN NGHỈ (OFF) & ĐỔI CA 1-1 TRỰC TIẾP GIỮA NHÂN VIÊN
    @PatchMapping("/leave")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_LEAVE')")
    public ResponseEntity<?> requestLeave(@RequestBody LeaveRequestDTO request) {
        try {
            return ResponseEntity.ok(staffAttendanceService.requestLeave(request));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PatchMapping("/swap")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_SWAP')")
    public ResponseEntity<?> requestSwap(@RequestBody SwapShiftDTO request) {
        try {
            return ResponseEntity.ok(staffAttendanceService.requestSwap(request));
        } catch (AccessDeniedException e) {
            throw e;
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // Danh sách yêu cầu đổi ca đồng nghiệp gửi cho mình
    @GetMapping("/swap-requests/incoming/{staffId}")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('STAFF_SCHEDULE_VIEW', 'STAFF_SCHEDULE_SWAP')")
    public ResponseEntity<?> getIncomingSwapRequests(@PathVariable Long staffId) {
        try {
            return ResponseEntity.ok(staffAttendanceService.getIncomingSwapRequests(staffId));
        } catch (AccessDeniedException e) {
            throw e;
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // Đồng nghiệp ĐỒNG Ý hoặc TỪ CHỐI yêu cầu đổi ca
    @PatchMapping("/swap/{requesterScheduleId}/respond")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_SWAP')")
    public ResponseEntity<?> respondToSwap(
            @PathVariable Integer requesterScheduleId,
            @RequestBody SwapRespondRequest body
    ) {
        try {
            if (body == null || body.getTargetUserId() == null || body.getAccept() == null) {
                return ResponseEntity.badRequest().body(Map.of("message", "Thiếu thông tin xác nhận (targetUserId, accept)!"));
            }
            return ResponseEntity.ok(
                    staffAttendanceService.respondToSwap(
                            body.getTargetUserId(),
                            requesterScheduleId,
                            body.getAccept(),
                            body.getReason()
                    )
            );
        } catch (AccessDeniedException e) {
            throw e;
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // Người gửi tự hủy yêu cầu đổi ca khi đồng nghiệp chưa phản hồi
    @DeleteMapping("/swap/{requesterScheduleId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SCHEDULE_SWAP')")
    public ResponseEntity<?> cancelSwapRequest(
            @PathVariable Integer requesterScheduleId,
            @RequestParam Long staffId
    ) {
        try {
            return ResponseEntity.ok(staffAttendanceService.cancelSwapRequest(staffId, requesterScheduleId));
        } catch (AccessDeniedException e) {
            throw e;
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // 5. CHẤM CÔNG CHECK-IN / CHECK-OUT
    @PostMapping("/check-in")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_ATTENDANCE_CHECK')")
    public ResponseEntity<?> checkIn(
            @RequestBody AttendanceCheckRequest body,
            HttpServletRequest servletRequest
    ) {
        try {
            if (body == null || body.getStaffId() == null) {
                return ResponseEntity.badRequest().body(Map.of("message", "Thiếu mã nhân viên (staffId)!"));
            }
            String message = (body.getScheduleId() != null)
                    ? staffAttendanceService.checkIn(body.getStaffId(), body.getScheduleId(), servletRequest)
                    : staffAttendanceService.checkIn(body.getStaffId(), servletRequest);
            return ResponseEntity.ok(message);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @PostMapping("/check-out")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_ATTENDANCE_CHECK')")
    public ResponseEntity<?> checkOut(
            @RequestBody AttendanceCheckRequest body,
            HttpServletRequest servletRequest
    ) {
        try {
            if (body == null || body.getStaffId() == null) {
                return ResponseEntity.badRequest().body(Map.of("message", "Thiếu mã nhân viên (staffId)!"));
            }
            String message = (body.getScheduleId() != null)
                    ? staffAttendanceService.checkOut(body.getStaffId(), body.getScheduleId(), servletRequest)
                    : staffAttendanceService.checkOut(body.getStaffId(), servletRequest);
            return ResponseEntity.ok(message);
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    // 6. THỐNG KÊ BẢNG LƯƠNG & CHẤM CÔNG
    @GetMapping("/summary/{staffId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('STAFF_SALARY_VIEW')")
    public ResponseEntity<?> getAttendanceSummary(
            @PathVariable Long staffId,
            @RequestParam(required = false) Integer year,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate
    ) {
        try {
            AttendanceSummaryDTO summary;
            if (startDate != null && endDate != null) {
                summary = staffAttendanceService.getAttendanceSummary(staffId, startDate, endDate);
            } else if (year != null && month != null) {
                summary = staffAttendanceService.getAttendanceSummaryByMonth(staffId, year, month);
            } else {
                LocalDate now = LocalDate.now();
                summary = staffAttendanceService.getAttendanceSummaryByMonth(staffId, now.getYear(), now.getMonthValue());
            }
            return ResponseEntity.ok(summary);
        } catch (AccessDeniedException e) {
            throw e;
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @Data
    public static class AttendanceCheckRequest {
        private Long staffId;
        private Integer scheduleId;
    }

    @Data
    public static class SwapRespondRequest {
        private Long targetUserId;
        private Boolean accept;
        private String reason;
    }
}
