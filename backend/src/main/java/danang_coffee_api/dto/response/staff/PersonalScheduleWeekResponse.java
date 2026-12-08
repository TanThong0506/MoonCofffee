package danang_coffee_api.dto.response.staff;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

public record PersonalScheduleWeekResponse(List<ScheduleAttendanceResponseDTO> schedules,
        List<Slot> lockedSlots, List<TeamShift> teamShifts) {
    public record Slot(LocalDate workDate, String shiftName) {}

    public record TeamShift(Integer scheduleId, Long userId, String fullName, String roleLabel,
            LocalDate workDate, String shiftName, LocalTime scheduledStartTime, LocalTime scheduledEndTime,
            boolean canRequestSwap) {}
}
