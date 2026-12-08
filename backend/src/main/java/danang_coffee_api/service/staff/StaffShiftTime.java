package danang_coffee_api.service.staff;

import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.StaffSchedule;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

public final class StaffShiftTime {
    public static final int EARLY_CHECKIN_MINUTES = 15;
    private static final int OVERNIGHT_CHECKOUT_MINUTES = 15;

    private StaffShiftTime() {}

    public static LocalDateTime end(LocalDate date, LocalTime start, LocalTime end) {
        return (end.isBefore(start) ? date.plusDays(1) : date).atTime(end);
    }

    public static LocalDateTime end(StaffSchedule schedule) {
        return end(schedule.getWorkDate(), schedule.getStartTime(), schedule.getEndTime());
    }

    public static boolean hasEnded(StaffSchedule schedule, LocalDateTime now) {
        if (schedule.getStartTime() == null || schedule.getEndTime() == null) {
            return schedule.getWorkDate().isBefore(now.toLocalDate());
        }
        return !now.isBefore(end(schedule));
    }

    public static boolean canCheckIn(StaffSchedule schedule, LocalDateTime now) {
        if (schedule.getStartTime() == null || schedule.getEndTime() == null) return false;
        var start = schedule.getWorkDate().atTime(schedule.getStartTime());
        return !now.isBefore(start.minusMinutes(EARLY_CHECKIN_MINUTES)) && now.isBefore(end(schedule));
    }

    public static LocalDateTime checkoutDeadline(Attendance attendance) {
        var schedule = attendance.getStaffSchedule();
        if (schedule != null && schedule.getWorkDate() != null
                && schedule.getStartTime() != null && schedule.getEndTime() != null) {
            if (schedule.getEndTime().isBefore(schedule.getStartTime())) {
                return end(schedule).plusMinutes(OVERNIGHT_CHECKOUT_MINUTES);
            }
            return schedule.getWorkDate().atTime(23, 59, 59);
        }
        var shiftDate = attendance.getShiftDate();
        return (shiftDate == null ? attendance.getCheckIn().toLocalDate() : shiftDate).atTime(23, 59, 59);
    }

    public static boolean isOpen(Attendance attendance, LocalDateTime now) {
        return attendance.getCheckIn() != null && !attendance.getCheckIn().isAfter(now)
                && attendance.getCheckOut() == null && !now.isAfter(checkoutDeadline(attendance));
    }
}
