package danang_coffee_api.service.staff;

import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.StaffSchedule;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.StaffScheduleRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_SELF;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class OvernightAttendanceTest {
    private static final LocalDate DATE = LocalDate.of(2026, 12, 2);

    @Test
    void midnightIsTheNextDayAndAValidCheckout() {
        StaffSchedule shift = shift(1, "00:00");
        Attendance attendance = checkedIn(shift);

        assertThat(StaffShiftTime.end(shift)).isEqualTo(DATE.plusDays(1).atStartOfDay());
        assertThat(StaffShiftTime.hasEnded(shift, DATE.atTime(23, 59))).isFalse();
        assertThat(StaffShiftTime.isOpen(attendance, DATE.plusDays(1).atStartOfDay())).isTrue();
    }

    @Test
    void checkoutAndLateCheckinUseTheOvernightWindow() {
        StaffSchedule shift = shift(1, "02:00");
        var nextDay = DATE.plusDays(1);
        assertThat(StaffShiftTime.canCheckIn(shift, nextDay.atTime(0, 30))).isTrue();
        assertThat(StaffShiftTime.canCheckIn(shift, nextDay.atTime(2, 0))).isFalse();
        assertThat(StaffShiftTime.isOpen(checkedIn(shift), nextDay.atTime(2, 15))).isTrue();
        assertThat(StaffShiftTime.isOpen(checkedIn(shift), nextDay.atTime(2, 16))).isFalse();

        var midnightStart = shift(2, "06:00");
        midnightStart.setStartTime(LocalTime.MIDNIGHT);
        assertThat(StaffShiftTime.canCheckIn(midnightStart, DATE.minusDays(1).atTime(23, 45))).isTrue();
    }

    @Test
    @SuppressWarnings("unchecked")
    void cleanupLeavesBothOvernightShiftsAloneUntilTheirActualDeadlines() {
        StaffSchedule open = shift(1, "02:00");
        StaffSchedule unattended = shift(2, "02:00");
        Attendance attendance = checkedIn(open);
        var em = mock(EntityManager.class);
        TypedQuery<Attendance> attendanceQuery = mock(TypedQuery.class, RETURNS_SELF);
        TypedQuery<StaffSchedule> scheduleQuery = mock(TypedQuery.class, RETURNS_SELF);
        when(em.createQuery(anyString(), eq(Attendance.class))).thenReturn(attendanceQuery);
        when(em.createQuery(anyString(), eq(StaffSchedule.class))).thenReturn(scheduleQuery);
        when(attendanceQuery.getResultList()).thenReturn(List.of(attendance));
        when(scheduleQuery.getResultList()).thenReturn(List.of(unattended));
        var service = new StaffAttendanceService(null, mock(StaffScheduleRepository.class),
                mock(AttendanceRepository.class), null, em, null, null);
        var nextDay = DATE.plusDays(1);

        service.closeExpiredShifts(DATE.atTime(23, 59), true);
        service.closeExpiredShifts(nextDay.atTime(0, 30), true);
        assertThat(attendance.getCheckOut()).isNull();
        assertThat(open.getStatus()).isEqualTo("APPROVED");
        assertThat(unattended.getStatus()).isEqualTo("APPROVED");

        service.closeExpiredShifts(nextDay.atTime(2, 0), true);
        assertThat(attendance.getCheckOut()).isNull();
        assertThat(unattended.getStatus()).isEqualTo("NO_SHOW");

        service.closeExpiredShifts(nextDay.atTime(2, 16), true);
        assertThat(attendance.getCheckOut()).isEqualTo(nextDay.atTime(2, 15));
        assertThat(attendance.getTotalHours()).isZero();
        assertThat(open.getStatus()).isEqualTo("MISSING_CHECKOUT");
    }

    private static StaffSchedule shift(int id, String end) {
        StaffSchedule shift = new StaffSchedule();
        shift.setId(id);
        shift.setWorkDate(DATE);
        shift.setStartTime(LocalTime.of(22, 0));
        shift.setEndTime(LocalTime.parse(end));
        shift.setStatus("APPROVED");
        return shift;
    }

    private static Attendance checkedIn(StaffSchedule shift) {
        Attendance attendance = new Attendance();
        attendance.setStaffSchedule(shift);
        attendance.setShiftDate(DATE);
        attendance.setCheckIn(DATE.atTime(22, 0));
        return attendance;
    }
}
