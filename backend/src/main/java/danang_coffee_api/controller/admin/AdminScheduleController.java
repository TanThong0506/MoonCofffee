package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.ScheduleRequest;
import danang_coffee_api.entity.StaffSchedule;
import danang_coffee_api.service.admin.AdminScheduleService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/schedules")
@RequiredArgsConstructor
public class AdminScheduleController {

    private final AdminScheduleService adminScheduleService;

    @GetMapping("/staff-list")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_VIEW')")
    public ResponseEntity< List< Map< String, Object > > > getStaffList() {
        return ResponseEntity.ok(adminScheduleService.getAvailableStaff());
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_VIEW')")
    public ResponseEntity< List< Map< String, Object > > > getWeeklySchedules(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) Long userId
    ) {
        return ResponseEntity.ok(adminScheduleService.getWeeklySchedules(startDate, endDate, userId));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_CREATE')")
    public ResponseEntity< StaffSchedule > assignSchedule(@RequestBody ScheduleRequest request) {
        return ResponseEntity.ok(adminScheduleService.assignShift(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_UPDATE')")
    public ResponseEntity< StaffSchedule > updateSchedule(
            @PathVariable Integer id,
            @RequestBody ScheduleRequest request
    ) {
        return ResponseEntity.ok(adminScheduleService.updateSchedule(id, request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_DELETE')")
    public ResponseEntity< String > deleteSchedule(@PathVariable Integer id) {
        adminScheduleService.deleteSchedule(id);
        return ResponseEntity.ok("Đã xóa ca làm thành công");
    }

    @GetMapping("/active")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_VIEW')")
    public ResponseEntity< List< Map< String, Object > > > getActiveStaff() {
        return ResponseEntity.ok(adminScheduleService.getCurrentlyActiveStaff());
    }

    @GetMapping("/salary/{userId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SALARY_VIEW')")
    public ResponseEntity< Map< String, Object > > getSalary(
            @PathVariable Long userId,
            @RequestParam(required = false) Integer month,
            @RequestParam(required = false) Integer year
    ) {
        return ResponseEntity.ok(adminScheduleService.calculateCurrentSalary(userId, month, year));
    }

    @GetMapping("/requests")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_REQUEST_VIEW')")
    public ResponseEntity< List< Map< String, Object > > > getPendingRequests() {
        return ResponseEntity.ok(adminScheduleService.getPendingShiftRequests());
    }

    @PutMapping("/requests/{id}/approve")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_REQUEST_APPROVE')")
    public ResponseEntity< String > approveRequest(
            @PathVariable Integer id,
            @RequestParam(required = false) String requestType,
            @RequestParam(required = false) Long adminId
    ) {
        adminScheduleService.approveShiftRequest(id, requestType, adminId);
        return ResponseEntity.ok("Đã duyệt yêu cầu thành công");
    }

    @PutMapping("/requests/{id}/reject")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('SCHEDULE_REQUEST_APPROVE')")
    public ResponseEntity< String > rejectRequest(
            @PathVariable Integer id,
            @RequestParam(required = false) Long adminId,
            @RequestParam(required = false) String reason
    ) {
        adminScheduleService.rejectShiftRequest(id, adminId, reason);
        return ResponseEntity.ok("Đã từ chối yêu cầu");
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('SCHEDULE_UPDATE', 'SCHEDULE_REQUEST_APPROVE')")
    public ResponseEntity< String > updateScheduleStatus(
            @PathVariable Integer id,
            @RequestParam String status,
            @RequestParam(required = false) Long adminId
    ) {
        adminScheduleService.updateStatus(id, status, adminId);
        return ResponseEntity.ok("Đã cập nhật trạng thái lịch làm");
    }

    @PutMapping("/attendance/{scheduleId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('ATTENDANCE_UPDATE')")
    public ResponseEntity< String > updateAttendance(
            @PathVariable Integer scheduleId,
            @RequestBody Map< String, String > payload
    ) {
        adminScheduleService.updateManualAttendance(
                scheduleId,
                payload.get("checkInStr"),
                payload.get("checkOutStr"),
                payload.get("note")
        );
        return ResponseEntity.ok("Đã cập nhật giờ chấm công");
    }

    @DeleteMapping("/attendance/{scheduleId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('ATTENDANCE_UPDATE')")
    public ResponseEntity< String > deleteAttendance(@PathVariable Integer scheduleId) {
        adminScheduleService.deleteManualAttendance(scheduleId);
        return ResponseEntity.ok("Đã xóa dữ liệu chấm công");
    }
}