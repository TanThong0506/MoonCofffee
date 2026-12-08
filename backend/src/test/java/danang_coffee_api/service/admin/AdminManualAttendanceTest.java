package danang_coffee_api.service.admin;

import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.StaffSchedule;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.StaffScheduleRepository;
import danang_coffee_api.service.AuditLogService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AdminManualAttendanceTest {
    private static final LocalDate WORK_DATE = LocalDate.of(2026, 12, 1);

    @Mock private StaffScheduleRepository schedules;
    @Mock private AttendanceRepository attendances;
    @Mock private EntityManager entityManager;
    @Mock private TypedQuery<Attendance> attendanceQuery;
    @Mock private AuditLogService audit;
    @InjectMocks private AdminScheduleService service;

    private StaffSchedule schedule;

    @BeforeEach
    void loadShift() {
        schedule = new StaffSchedule();
        schedule.setId(1);
        schedule.setUser(User.builder().id(8L).fullName("Nhân viên").build());
        schedule.setShiftName("Ca khuya");
        schedule.setStatus("APPROVED");
        schedule.setWorkDate(WORK_DATE);
        schedule.setStartTime(LocalTime.MIDNIGHT);
        schedule.setEndTime(LocalTime.of(6, 0));
        when(schedules.findById(1)).thenReturn(Optional.of(schedule));
        when(entityManager.createQuery(anyString(), eq(Attendance.class))).thenReturn(attendanceQuery);
        when(attendanceQuery.setParameter("sid", 1)).thenReturn(attendanceQuery);
        when(attendanceQuery.setMaxResults(1)).thenReturn(attendanceQuery);
        when(attendanceQuery.getResultList()).thenReturn(List.of());
    }

    @ParameterizedTest
    @CsvSource({
            "23:44,06:00,Giờ vào chỉ được lệch tối đa 15 phút",
            "00:15:01,06:00,Giờ vào chỉ được lệch tối đa 15 phút",
            "00:00,06:16,Giờ ra chỉ được lệch tối đa 15 phút",
            "00:00,05:44,Giờ ra chỉ được lệch tối đa 15 phút",
            "2026-12-01T23:45,06:00,Giờ vào chỉ được lệch tối đa 15 phút",
            "00:00,2026-12-02T06:00,Giờ ra chỉ được lệch tối đa 15 phút",
            "24:00,06:00,Giờ vào không hợp lệ",
            ",06:00,Bắt buộc phải nhập Giờ Vào"
    })
    void rejectsInvalidTimeBeforeSaving(String checkIn, String checkOut, String message) {
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateManualAttendance(1, checkIn, checkOut))
                .withMessageContaining(message);
        verify(attendances, never()).save(any());
        verify(schedules, never()).save(any());
        verifyNoInteractions(audit);
    }

    @Test
    void allowsBoundaryAndRecordsPreviousDateAtMidnight() {
        Attendance saved = saveAttendance("23:45", "06:15");
        assertThat(saved.getCheckIn()).isEqualTo(WORK_DATE.minusDays(1).atTime(23, 45));
        assertThat(saved.getCheckOut()).isEqualTo(WORK_DATE.atTime(6, 15));
        assertThat(saved.getTotalHours()).isEqualByComparingTo("6.00");
    }

    @Test
    void recordsOvernightCheckoutOnFollowingDate() {
        schedule.setStartTime(LocalTime.of(22, 0));
        schedule.setEndTime(LocalTime.of(2, 0));
        Attendance saved = saveAttendance("22:15", "01:45");
        assertThat(saved.getCheckIn()).isEqualTo(WORK_DATE.atTime(22, 15));
        assertThat(saved.getCheckOut()).isEqualTo(WORK_DATE.plusDays(1).atTime(1, 45));
        assertThat(saved.getTotalHours()).isEqualByComparingTo("3.50");
    }

    @Test
    void keepsCheckInOnlySupported() {
        Attendance saved = saveAttendance("00:15", null);
        assertThat(saved.getCheckIn()).isEqualTo(LocalDateTime.of(WORK_DATE, LocalTime.of(0, 15)));
        assertThat(saved.getCheckOut()).isNull();
    }

    @Test
    void rejectsCheckoutBeforeCheckInEvenIfBothAreInsideTheirWindows() {
        schedule.setEndTime(LocalTime.of(0, 20));
        assertThatIllegalArgumentException().isThrownBy(() -> service.updateManualAttendance(1, "00:15", "00:05"))
                .withMessage("Giờ ra phải sau giờ vào.");
        verify(attendances, never()).save(any());
    }

    private Attendance saveAttendance(String checkIn, String checkOut) {
        when(attendances.save(any(Attendance.class))).thenAnswer(invocation -> invocation.getArgument(0));
        service.updateManualAttendance(1, checkIn, checkOut);
        var captured = ArgumentCaptor.forClass(Attendance.class);
        verify(attendances).save(captured.capture());
        return captured.getValue();
    }
}
