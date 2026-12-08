package danang_coffee_api.service.staff;

import danang_coffee_api.dto.request.staff.SwapShiftDTO;
import danang_coffee_api.dto.response.staff.PersonalScheduleWeekResponse;
import danang_coffee_api.dto.response.staff.PersonalScheduleWeekResponse.TeamShift;
import danang_coffee_api.dto.response.staff.ScheduleAttendanceResponseDTO;
import danang_coffee_api.dto.response.staff.ScheduleAttendanceResponseDTO.SchedulePhase;
import danang_coffee_api.dto.response.staff.SwappableScheduleResponse;
import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.StaffSchedule;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.ShiftRepository;
import danang_coffee_api.repository.StaffScheduleRepository;
import danang_coffee_api.repository.UserRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.temporal.TemporalAdjusters;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class StaffScheduleHistoryTest {
    private final StaffScheduleRepository schedules = mock(StaffScheduleRepository.class);
    private final AttendanceRepository attendances = mock(AttendanceRepository.class);
    private final ShiftRepository shifts = mock(ShiftRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final StaffAttendanceService service = spy(new StaffAttendanceService(users,
            schedules, attendances, shifts, mock(EntityManager.class), null, null));
    private final User me = staff(5L);

    @BeforeEach
    void signIn() {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(me, null, me.getAuthorities()));
        doNothing().when(service).cleanupStaleAttendancesAndSchedules(false);
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void showsWorkedHoursAndSeparatesCompletedMissedInProgressAndUpcomingShifts() {
        LocalDate today = LocalDate.now();
        LocalDate start = today.minusDays(2);
        var completed = schedule(10, me, today, "APPROVED", "Ca sáng");
        var missed = schedule(11, me, start, "APPROVED", "Ca sáng");
        var missingCheckout = schedule(12, me, start, "MISSING_CHECKOUT", "Ca chiều");
        var working = schedule(13, me, today, "APPROVED", "Ca chiều");
        var upcoming = schedule(14, me, today.plusDays(1), "APPROVED", "Ca sáng");
        when(schedules.findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(5L, start, start.plusDays(6)))
                .thenReturn(List.of(completed, missed, missingCheckout, working, upcoming));
        when(attendances.findByStaffScheduleId(10)).thenReturn(Optional.of(attendance(today, "08:10", "10:00")));
        when(attendances.findByStaffScheduleId(12)).thenReturn(Optional.of(attendance(start, "08:00", "23:59")));
        var openAttendance = new Attendance();
        openAttendance.setShiftDate(today);
        openAttendance.setStaffSchedule(working);
        openAttendance.setCheckIn(LocalDateTime.now().minusMinutes(1));
        when(attendances.findByStaffScheduleId(13)).thenReturn(Optional.of(openAttendance));

        var result = service.getMyScheduleWeek(start).schedules();

        assertThat(result).extracting(ScheduleAttendanceResponseDTO::getSchedulePhase)
                .containsExactly(SchedulePhase.PAST, SchedulePhase.PAST, SchedulePhase.PAST, SchedulePhase.IN_PROGRESS, SchedulePhase.UPCOMING);
        assertThat(result.getFirst().getAttendanceStatusLabel()).isEqualTo("Đi trễ - Về sớm");
        assertThat(result.getFirst().getTotalHours()).isEqualByComparingTo("1.83");
        assertThat(result.get(1).getAttendanceStatus()).isEqualTo("NO_SHOW");
        assertThat(result.get(2).getActualCheckOut()).isNull();
        assertThat(result.get(2).getTotalHours()).isZero();
        assertThat(result).extracting(ScheduleAttendanceResponseDTO::getUserId).containsOnly(5L);
    }

    @Test
    void registrationStillKnowsWhenASlotIsLockedByACoworker() {
        LocalDate start = LocalDate.now().with(TemporalAdjusters.next(DayOfWeek.MONDAY));
        var colleague = staff(8L);
        var approved = schedule(23, colleague, start, "APPROVED", "Ca Chiều");
        var pending = schedule(24, colleague, start.plusDays(1), "PENDING", "Ca Tối");
        when(schedules.findByWorkDateBetweenOrderByWorkDateAsc(start, start.plusDays(6))).thenReturn(List.of(approved, pending));

        var result = service.getMyScheduleWeek(start);

        assertThat(result.schedules()).isEmpty();
        assertThat(result.lockedSlots()).containsExactly(new PersonalScheduleWeekResponse.Slot(start, "ca chiều"));
        verifyNoInteractions(attendances);
    }

    @Test
    void anotherEmployeesAttendanceIsDeniedBeforeReadingTheSchedule() {
        assertThatThrownBy(() -> service.getMySchedule(8L)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.getAttendanceSummary(8L, LocalDate.now(), LocalDate.now()))
                .isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(schedules, attendances);
    }

    @Test
    void rosterShowsConfirmedShiftsAcrossRolesWithoutReadingCoworkerAttendance() {
        LocalDate start = LocalDate.now().plusDays(1);
        var colleague = staff(8L);
        colleague.setFullName("Đồng nghiệp phục vụ");
        var barista = User.builder().id(9L).fullName("Đồng nghiệp pha chế").role(new Role(5, "BARISTA")).build();
        var ownShift = schedule(21, me, start, "APPROVED", "Ca sáng");
        var sameRoleShift = schedule(22, colleague, start.plusDays(1), "APPROVED", "Ca sáng");
        var otherRoleShift = schedule(23, barista, start, "APPROVED", "Ca sáng");
        var pendingShift = schedule(24, colleague, start, "PENDING", "Ca chiều");
        var checkedInShift = schedule(25, colleague, start, "APPROVED", "Ca tối");
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(me, null,
                List.of(new SimpleGrantedAuthority("STAFF_SCHEDULE_SWAP"))));
        when(schedules.findByWorkDateBetweenOrderByWorkDateAsc(start, start.plusDays(6)))
                .thenReturn(List.of(ownShift, sameRoleShift, otherRoleShift, pendingShift, checkedInShift));
        when(attendances.findCheckedInScheduleIds(List.of(22, 25))).thenReturn(List.of(25));

        var result = service.getMyScheduleWeek(start);

        assertThat(result.teamShifts()).extracting(TeamShift::scheduleId).containsExactly(22, 23, 25);
        assertThat(result.teamShifts()).extracting(TeamShift::canRequestSwap).containsExactly(true, false, false);
        assertThat(result.teamShifts()).extracting(TeamShift::roleLabel).containsExactly("Phục vụ", "Pha chế", "Phục vụ");
        verify(attendances).findCheckedInScheduleIds(List.of(22, 25));
    }

    @Test
    void personalSwapOptionsExcludeCheckedInAndPastShifts() {
        LocalDate today = LocalDate.now();
        var finished = schedule(20, me, today.minusDays(1), "APPROVED", "Ca sáng");
        var earlyCheckIn = schedule(21, me, today.plusDays(1), "APPROVED", "Ca sáng");
        var upcoming = schedule(22, me, today.plusDays(10), "APPROVED", "Ca sáng");
        when(schedules.findByUserIdAndStatusAndWorkDateGreaterThanEqualOrderByWorkDateAsc(5L, "APPROVED", today))
                .thenReturn(List.of(finished, earlyCheckIn, upcoming));
        when(attendances.findCheckedInScheduleIds(List.of(21, 22))).thenReturn(List.of(21));

        assertThat(service.getMySwappableSchedules()).extracting(SwappableScheduleResponse::scheduleId).containsExactly(22);
    }

    @Test
    void swapRejectsTargetThatCheckedInEvenBeforeScheduledStart() {
        doNothing().when(service).autoExpirePendingSwapRequests();
        LocalDate tomorrow = LocalDate.now().plusDays(1);
        var colleague = staff(8L);
        var own = schedule(20, me, tomorrow, "APPROVED", "Ca sáng");
        var other = schedule(21, colleague, tomorrow, "APPROVED", "Ca chiều");
        when(users.findById(8L)).thenReturn(Optional.of(colleague));
        when(schedules.findByIdAndUserId(20, 5L)).thenReturn(Optional.of(own));
        when(schedules.findByIdAndUserId(21, 8L)).thenReturn(Optional.of(other));
        when(attendances.findFirstByStaffScheduleIdAndCheckInIsNotNull(21)).thenReturn(Optional.of(new Attendance()));
        var request = new SwapShiftDTO();
        request.setMyId(5L);
        request.setMyRegistrationId(20);
        request.setTargetUserId(8L);
        request.setTargetRegistrationId(21);

        assertThatThrownBy(() -> service.requestSwap(request)).hasMessageContaining("Ca làm của đồng nghiệp đã bắt đầu");
    }

    @Test
    void swapActionsAndIncomingInvitationsBelongToTheAuthenticatedEmployee() {
        var request = new SwapShiftDTO();
        request.setMyId(8L);
        request.setMyRegistrationId(20);
        request.setTargetUserId(9L);
        request.setTargetRegistrationId(21);

        assertThatThrownBy(() -> service.requestSwap(request)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.getIncomingSwapRequests(8L)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.respondToSwap(8L, 20, true, "")).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.cancelSwapRequest(8L, 20)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(schedules, attendances);
    }

    private static User staff(long id) {
        return User.builder().id(id).role(new Role(3, "WAITER")).build();
    }

    private static StaffSchedule schedule(int id, User user, LocalDate date, String status, String shiftName) {
        var schedule = new StaffSchedule();
        schedule.setId(id);
        schedule.setUser(user);
        schedule.setWorkDate(date);
        schedule.setShiftName(shiftName);
        schedule.setStartTime(LocalTime.of(8, 0));
        schedule.setEndTime(LocalTime.of(12, 0));
        schedule.setStatus(status);
        return schedule;
    }

    private static Attendance attendance(LocalDate date, String checkIn, String checkOut) {
        var attendance = new Attendance();
        attendance.setCheckIn(date.atTime(LocalTime.parse(checkIn)));
        if (checkOut != null) attendance.setCheckOut(date.atTime(LocalTime.parse(checkOut)));
        return attendance;
    }
}
