package danang_coffee_api.service.staff;

import danang_coffee_api.config.StoreBrand;

import danang_coffee_api.dto.request.staff.LeaveRequestDTO;
import danang_coffee_api.dto.request.staff.ShiftRequestDTO;
import danang_coffee_api.dto.request.staff.SwapShiftDTO;
import danang_coffee_api.dto.response.staff.AttendanceSummaryDTO;
import danang_coffee_api.dto.response.staff.PersonalScheduleWeekResponse;
import danang_coffee_api.dto.response.staff.ScheduleAttendanceResponseDTO;
import danang_coffee_api.dto.response.staff.ScheduleAttendanceResponseDTO.SchedulePhase;
import danang_coffee_api.dto.response.staff.SwappableScheduleResponse;
import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.Shift;
import danang_coffee_api.entity.StaffSchedule;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.ShiftRepository;
import danang_coffee_api.repository.StaffScheduleRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import danang_coffee_api.service.StoreNetworkService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class StaffAttendanceService {

    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final Pattern SWAP_TARGET_SCHEDULE_PATTERN = Pattern.compile("\\[Đổi với ca #(\\d+)");

    // 3: WAITER | 4: CASHIER | 5: BARISTA (Loại trừ 1: ADMIN, 2: MANAGER, 6: CUSTOMER, 7: OWNER)
    private static final Set<Integer> STAFF_ROLE_IDS = Set.of(3, 4, 5);

    private static final List<String> LOCKED_SHIFT_STATUSES = List.of(
            "APPROVED", "REQUEST_OFF", "REQUEST_SWAP", "NO_SHOW", "MISSING_CHECKOUT"
    );

    private final UserRepository userRepository;
    private final StaffScheduleRepository staffScheduleRepository;
    private final AttendanceRepository attendanceRepository;
    private final ShiftRepository shiftRepository;
    private final EntityManager entityManager;
    private final AuditLogService auditLogService;

    private final StoreNetworkService storeNetworkService;

    private String getUserDisplayName(User user) {
        if (user == null) return "Nhân viên";
        if (user.getFullName() != null && !user.getFullName().trim().isEmpty()) {
            return user.getFullName().trim();
        }
        if (user.getUsername() != null && !user.getUsername().trim().isEmpty()) {
            return user.getUsername().trim();
        }
        return user.getEmail() != null ? user.getEmail() : "Nhân viên";
    }

    private String getRoleDisplayLabel(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) {
            return "Nhân viên";
        }
        return switch (user.getRole().getRoleName().trim().toUpperCase()) {
            case "ADMIN", "ROLE_ADMIN" -> "Admin";
            case "OWNER", "ROLE_OWNER" -> "Chủ quán";
            case "MANAGER", "ROLE_MANAGER" -> "Quản lý";
            case "CASHIER", "ROLE_CASHIER" -> "Thu ngân";
            case "BARISTA", "ROLE_BARISTA" -> "Pha chế";
            case "WAITER", "ROLE_WAITER" -> "Phục vụ";
            default -> "Nhân viên";
        };
    }

    private String formatDate(LocalDate date) {
        return date != null ? date.format(DATE_FMT) : "";
    }

    // =========================================================================
    // 1. DANH SÁCH CA LÀM CHUẨN (KHÔNG GHI LOG)
    // =========================================================================
    @Transactional(readOnly = true)
    public List<Shift> getAvailableShifts() {
        return shiftRepository.findAll();
    }

    // =========================================================================
    // 2. TỰ ĐỘNG HỦY ĐỔI CA QUÁ HẠN, ĐÁNH DẤU BỎ CA (NO_SHOW) & QUÊN CHECK-OUT
    // =========================================================================

    /**
     * Quét mỗi phút: Nếu đã tới giờ bắt đầu của 1 trong 2 ca mà đồng nghiệp chưa đồng ý đổi ca
     * -> Tự động coi như từ chối, hoàn ca về APPROVED để người gửi bắt buộc giữ nguyên ca cũ.
     */
    @Scheduled(fixedRate = 60000)
    @Transactional
    public void scheduledAttendanceMaintenance() {
        cleanupStaleAttendancesAndSchedules(true);
    }

    @Transactional
    public void autoExpirePendingSwapRequests() {
        List<StaffSchedule> pendingSwaps = entityManager.createQuery(
                "SELECT s FROM StaffSchedule s WHERE s.status = 'REQUEST_SWAP'",
                StaffSchedule.class
        ).getResultList();

        if (pendingSwaps.isEmpty()) {
            return;
        }

        LocalDateTime now = LocalDateTime.now();
        String currentPrincipal = null;
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal())) {
            currentPrincipal = auth.getName();
        }

        for (StaffSchedule reqSchedule : pendingSwaps) {
            Integer targetScheduleId = extractTargetScheduleId(reqSchedule.getReason());
            StaffSchedule targetSchedule = targetScheduleId != null
                    ? staffScheduleRepository.findById(targetScheduleId).orElse(null)
                    : null;

            boolean reqShiftStarted = !isShiftInFuture(reqSchedule, now);
            boolean targetShiftStarted = (targetSchedule != null && !isShiftInFuture(targetSchedule, now));
            boolean targetInvalid = (targetSchedule == null || !"APPROVED".equalsIgnoreCase(targetSchedule.getStatus()));

            if (reqShiftStarted || targetShiftStarted || targetInvalid) {
                User requester = reqSchedule.getUser();
                Long targetUserId = reqSchedule.getTargetUserId();
                User targetUser = targetUserId != null ? userRepository.findById(targetUserId).orElse(null) : null;

                // Hoàn ca về APPROVED để người gửi bắt buộc làm ca cũ (và tính NO_SHOW nếu trốn ca)
                reqSchedule.setStatus("APPROVED");
                reqSchedule.setTargetUserId(null);
                reqSchedule.setReason(null);
                staffScheduleRepository.save(reqSchedule);

                String requesterName = getUserDisplayName(requester);
                String requesterRole = getRoleDisplayLabel(requester);
                String targetName = getUserDisplayName(targetUser);
                String dateStr = formatDate(reqSchedule.getWorkDate());
                String shiftName = reqSchedule.getShiftName();

                String msgForRequester = "Yêu cầu đổi ca ngày " + dateStr + " (" + shiftName + ") với " + targetName
                        + " đã quá thời gian xác nhận nên tự động hủy. Bạn vui lòng giữ nguyên và đi làm ca này!";

                String systemDescription = "Yêu cầu đổi ca ngày " + dateStr + " (" + shiftName + ") của "
                        + requesterRole + " (" + requesterName + ") gửi cho " + targetName
                        + " đã quá hạn xác nhận -> Hệ thống tự động hoàn về ca gốc (APPROVED)";

                boolean isRequesterCurrentActor = (requester != null && currentPrincipal != null
                        && currentPrincipal.equalsIgnoreCase(requester.getEmail()));

                if (isRequesterCurrentActor) {
                    auditLogService.logTwoWay(
                            "EXPIRE_SWAP",
                            "staff_schedules",
                            reqSchedule.getId(),
                            null,
                            systemDescription,
                            msgForRequester,
                            null
                    );
                } else {
                    auditLogService.logTwoWay(
                            "EXPIRE_SWAP",
                            "staff_schedules",
                            reqSchedule.getId(),
                            requester != null ? requester.getId() : null,
                            systemDescription,
                            null,
                            msgForRequester
                    );
                }
            }
        }
    }

    @Transactional
    public void cleanupStaleAttendancesAndSchedules(boolean includeToday) {
        autoExpirePendingSwapRequests();
        closeExpiredShifts(LocalDateTime.now(), includeToday);
    }

    void closeExpiredShifts(LocalDateTime now, boolean includeToday) {
        LocalDate today = now.toLocalDate();
        LocalDate cutoffDate = includeToday ? today.plusDays(1) : today;
        List<Attendance> openAttendance = entityManager.createQuery(
                "SELECT a FROM Attendance a LEFT JOIN FETCH a.staffSchedule WHERE a.checkOut IS NULL "
                        + "AND a.checkIn IS NOT NULL AND a.shiftDate < :cutoffDate ORDER BY a.id",
                Attendance.class
        ).setParameter("cutoffDate", cutoffDate).getResultList();

        for (Attendance attendance : openAttendance) {
            if (!now.isAfter(StaffShiftTime.checkoutDeadline(attendance))) continue;
            entityManager.refresh(attendance, LockModeType.PESSIMISTIC_WRITE);
            if (attendance.getCheckOut() != null || !now.isAfter(StaffShiftTime.checkoutDeadline(attendance))) continue;

            attendance.setCheckOut(StaffShiftTime.checkoutDeadline(attendance));
            attendance.setTotalHours(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            String missingNote = "Quên check-out (Không tính công)";
            String note = attendance.getNote();
            attendance.setNote(truncateText(note == null || note.isEmpty() ? missingNote : note + " | " + missingNote, 255));

            StaffSchedule schedule = attendance.getStaffSchedule();
            if (schedule != null && "APPROVED".equalsIgnoreCase(schedule.getStatus())) {
                schedule.setStatus("MISSING_CHECKOUT");
            }
        }

        List<StaffSchedule> unattendedSchedules = entityManager.createQuery(
                "SELECT s FROM StaffSchedule s WHERE s.status = 'APPROVED' AND s.workDate < :cutoffDate "
                        + "AND NOT EXISTS (SELECT a.id FROM Attendance a WHERE a.staffSchedule = s AND a.checkIn IS NOT NULL)",
                StaffSchedule.class
        ).setParameter("cutoffDate", cutoffDate).getResultList();

        for (StaffSchedule schedule : unattendedSchedules) {
            if (!StaffShiftTime.hasEnded(schedule, now)) continue;
            entityManager.refresh(schedule, LockModeType.PESSIMISTIC_WRITE);
            if ("APPROVED".equalsIgnoreCase(schedule.getStatus()) && StaffShiftTime.hasEnded(schedule, now)
                    && !attendanceRepository.existsByStaffScheduleId(schedule.getId())) {
                schedule.setStatus("NO_SHOW");
            }
        }
    }

    @Transactional
    public List<ScheduleAttendanceResponseDTO> getMySchedule(Long staffId) {
        User staff = requireScheduleUser(staffId);
        cleanupStaleAttendancesAndSchedules(false);
        List<StaffSchedule> schedules = staffScheduleRepository.findByUserIdOrderByWorkDateAsc(staff.getId());
        return mapToResponseDTO(schedules);
    }

    @Transactional
    public PersonalScheduleWeekResponse getMyScheduleWeek(LocalDate startDate) {
        User staff = requireScheduleUser(null);
        cleanupStaleAttendancesAndSchedules(false);
        LocalDate endDate = startDate.plusDays(6);
        List<StaffSchedule> schedules = staffScheduleRepository
                .findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(staff.getId(), startDate, endDate);
        List<StaffSchedule> weekSchedules = staffScheduleRepository
                .findByWorkDateBetweenOrderByWorkDateAsc(startDate, endDate);
        return new PersonalScheduleWeekResponse(mapToResponseDTO(schedules),
                findLockedSlots(weekSchedules, endDate, staff), findTeamShifts(weekSchedules, staff));
    }

    private List<PersonalScheduleWeekResponse.TeamShift> findTeamShifts(List<StaffSchedule> weekSchedules, User staff) {
        Integer roleId = staff.getRole() == null ? null : staff.getRole().getId();
        var authorities = SecurityContextHolder.getContext().getAuthentication().getAuthorities();
        boolean admin = authorities.stream().anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()));
        if (!admin && (roleId == null || !STAFF_ROLE_IDS.contains(roleId))) return List.of();

        boolean canSwap = admin || authorities.stream()
                .anyMatch(authority -> "STAFF_SCHEDULE_SWAP".equals(authority.getAuthority()));
        LocalDateTime now = LocalDateTime.now();
        List<Integer> candidateIds = weekSchedules.stream()
                .filter(schedule -> canSwap && !Objects.equals(schedule.getUser().getId(), staff.getId())
                        && roleId != null && schedule.getUser().getRole() != null
                        && roleId.equals(schedule.getUser().getRole().getId())
                        && !Boolean.FALSE.equals(schedule.getUser().getIsActive())
                        && isApprovedFutureShift(schedule, now))
                .map(StaffSchedule::getId)
                .toList();
        Set<Integer> swappableIds = withoutCheckIn(candidateIds);
        return weekSchedules.stream()
                .filter(schedule -> LOCKED_SHIFT_STATUSES.contains(normalizeScheduleStatus(schedule)))
                .filter(schedule -> !Objects.equals(schedule.getUser().getId(), staff.getId())
                        && schedule.getUser().getRole() != null
                        && STAFF_ROLE_IDS.contains(schedule.getUser().getRole().getId()))
                .map(schedule -> {
                    User colleague = schedule.getUser();
                    String name = colleague.getFullName();
                    return new PersonalScheduleWeekResponse.TeamShift(schedule.getId(), colleague.getId(),
                            name == null || name.isBlank() ? "Nhân viên" : name.trim(), getRoleDisplayLabel(colleague),
                            schedule.getWorkDate(), schedule.getShiftName(), schedule.getStartTime(), schedule.getEndTime(),
                            swappableIds.contains(schedule.getId()));
                })
                .toList();
    }

    private boolean isApprovedFutureShift(StaffSchedule schedule, LocalDateTime now) {
        return "APPROVED".equals(normalizeScheduleStatus(schedule)) && isShiftInFuture(schedule, now);
    }

    private Set<Integer> withoutCheckIn(List<Integer> scheduleIds) {
        if (scheduleIds.isEmpty()) return Set.of();
        Set<Integer> available = new HashSet<>(scheduleIds);
        available.removeAll(attendanceRepository.findCheckedInScheduleIds(scheduleIds));
        return available;
    }

    @Transactional(readOnly = true)
    public List<SwappableScheduleResponse> getMySwappableSchedules() {
        User staff = requireScheduleUser(null);
        return upcomingApprovedShifts(staff.getId()).stream().map(this::toSwappableSchedule).toList();
    }

    private List<StaffSchedule> upcomingApprovedShifts(Long staffId) {
        var now = LocalDateTime.now();
        var shifts = staffScheduleRepository.findByUserIdAndStatusAndWorkDateGreaterThanEqualOrderByWorkDateAsc(
                staffId, "APPROVED", now.toLocalDate()).stream()
                .filter(shift -> isShiftInFuture(shift, now))
                .toList();
        var available = withoutCheckIn(shifts.stream().map(StaffSchedule::getId).toList());
        return shifts.stream().filter(shift -> available.contains(shift.getId())).toList();
    }

    private SwappableScheduleResponse toSwappableSchedule(StaffSchedule shift) {
        return new SwappableScheduleResponse(shift.getId(), shift.getWorkDate(), shift.getShiftName(),
                shift.getStartTime(), shift.getEndTime());
    }

    private List<PersonalScheduleWeekResponse.Slot> findLockedSlots(List<StaffSchedule> weekSchedules, LocalDate end, User staff) {
        LocalDate firstRegistrationDay = getNextMonday(LocalDate.now());
        if (end.isBefore(firstRegistrationDay)) return List.of();
        var slots = weekSchedules.stream()
                .filter(schedule -> !schedule.getWorkDate().isBefore(firstRegistrationDay))
                .filter(schedule -> LOCKED_SHIFT_STATUSES.contains(normalizeScheduleStatus(schedule)))
                .collect(Collectors.groupingBy(schedule -> new PersonalScheduleWeekResponse.Slot(
                        schedule.getWorkDate(), normalizeShiftName(schedule.getShiftName())), LinkedHashMap::new, Collectors.toList()));
        if (slots.isEmpty()) return List.of();
        Map<String, Integer> capacities = shiftRepository.findAll().stream()
                .filter(shift -> shift.getMaxCapacity() != null && shift.getMaxCapacity() > 0)
                .collect(Collectors.toMap(shift -> normalizeShiftName(shift.getName()), Shift::getMaxCapacity, Integer::max));
        Integer roleId = staff.getRole() == null ? null : staff.getRole().getId();
        return slots.entrySet().stream()
                .filter(slot -> slot.getValue().size() >= capacities.getOrDefault(slot.getKey().shiftName(), Integer.MAX_VALUE)
                        || (roleId != null && slot.getValue().stream().anyMatch(schedule -> schedule.getUser().getRole() != null
                                && Objects.equals(roleId, schedule.getUser().getRole().getId()))))
                .map(Map.Entry::getKey)
                .toList();
    }

    private static String normalizeShiftName(String name) {
        return name == null ? "" : name.trim().toLowerCase(Locale.ROOT);
    }

    private static String normalizeScheduleStatus(StaffSchedule schedule) {
        return schedule.getStatus() == null ? "" : schedule.getStatus().trim().toUpperCase(Locale.ROOT);
    }

    private User requireScheduleUser(Long requestedUserId) {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            throw new AccessDeniedException("Vui lòng đăng nhập để xem lịch làm.");
        }
        User user = auth.getPrincipal() instanceof User current ? current
                : userRepository.findByEmail(auth.getName())
                        .orElseThrow(() -> new AccessDeniedException("Không tìm thấy tài khoản nhân viên."));
        if (requestedUserId != null && !requestedUserId.equals(user.getId())) {
            throw new AccessDeniedException("Bạn chỉ có thể truy cập dữ liệu ca làm của mình.");
        }
        return user;
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getColleagues(Long currentUserId) {
        Integer myRoleId = null;
        if (currentUserId != null) {
            User currentUser = userRepository.findById(currentUserId)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy thông tin nhân viên hiện tại!"));
            myRoleId = currentUser.getRole() != null ? currentUser.getRole().getId() : null;
            if (myRoleId == null || !STAFF_ROLE_IDS.contains(myRoleId)) {
                throw new RuntimeException("Tài khoản của bạn không thuộc nhóm nhân viên ca làm!");
            }
        }

        final Integer targetRoleId = myRoleId;
        return userRepository.findAll().stream()
                .filter(u -> u.getIsActive() == null || u.getIsActive())
                .filter(u -> currentUserId == null || !u.getId().equals(currentUserId))
                .filter(u -> u.getRole() != null && STAFF_ROLE_IDS.contains(u.getRole().getId()))
                .filter(u -> targetRoleId == null || targetRoleId.equals(u.getRole().getId()))
                .sorted(Comparator.comparing(u -> u.getFullName() != null ? u.getFullName() : ""))
                .map(u -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("id", u.getId());
                    item.put("userId", u.getId());
                    item.put("fullName", u.getFullName());
                    item.put("roleId", u.getRole().getId());
                    item.put("roleName", u.getRole().getRoleName().trim().toUpperCase());
                    return item;
                })
                .toList();
    }

    @Transactional
    public List<SwappableScheduleResponse> getSwappableSchedulesOfColleague(Long requesterId, Long targetUserId) {
        User requester = requireScheduleUser(requesterId);
        autoExpirePendingSwapRequests();

        if (requester.getId().equals(targetUserId)) {
            throw new RuntimeException("Không thể chọn ca của chính mình để đổi!");
        }

        User targetUser = userRepository.findById(targetUserId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy nhân viên được chọn!"));

        if (targetUser.getIsActive() != null && !targetUser.getIsActive()) {
            throw new RuntimeException("Tài khoản đồng nghiệp này đang ngừng hoạt động!");
        }

        Integer targetRoleId = targetUser.getRole() != null ? targetUser.getRole().getId() : null;
        if (targetRoleId == null || !STAFF_ROLE_IDS.contains(targetRoleId)) {
            throw new RuntimeException("Chỉ có thể đổi ca với nhân viên (WAITER, CASHIER, BARISTA)!");
        }

        Integer myRoleId = requester.getRole() != null ? requester.getRole().getId() : null;
        if (myRoleId == null || !myRoleId.equals(targetRoleId)) {
            throw new RuntimeException("Chỉ có thể đổi ca với đồng nghiệp cùng vị trí công việc!");
        }

        return upcomingApprovedShifts(targetUserId).stream()
                .filter(s -> !isTargetedByPendingSwap(s.getId(), -1))
                .filter(s -> !hasActiveScheduleOnSlot(requester.getId(), s.getWorkDate(), s.getShiftName(), -1))
                .map(this::toSwappableSchedule)
                .toList();
    }

    private List<ScheduleAttendanceResponseDTO> mapToResponseDTO(List<StaffSchedule> schedules) {
        List<ScheduleAttendanceResponseDTO> responseList = new ArrayList<>();
        LocalDateTime now = LocalDateTime.now();
        LocalDate today = now.toLocalDate();
        LocalDate nextMonday = getNextMonday(today);

        for (StaffSchedule schedule : schedules) {
            ScheduleAttendanceResponseDTO dto = new ScheduleAttendanceResponseDTO();
            dto.setScheduleId(schedule.getId());
            dto.setUserId(schedule.getUser().getId());
            dto.setFullName(schedule.getUser().getFullName());
            dto.setRoleName(schedule.getUser().getRole() != null
                    ? schedule.getUser().getRole().getRoleName().trim().toUpperCase()
                    : "STAFF");
            dto.setWorkDate(schedule.getWorkDate());
            dto.setShiftName(schedule.getShiftName());
            dto.setScheduledStartTime(schedule.getStartTime());
            dto.setScheduledEndTime(schedule.getEndTime());
            dto.setStatus(schedule.getStatus());
            dto.setReason(schedule.getReason());
            dto.setTargetUserId(schedule.getTargetUserId());

            if (schedule.getTargetUserId() != null) {
                userRepository.findById(schedule.getTargetUserId())
                        .ifPresent(target -> dto.setTargetUserName(target.getFullName()));
            }

            Attendance attendance = attendanceRepository.findByStaffScheduleId(schedule.getId()).orElse(null);
            if (attendance != null) {
                dto.setActualCheckIn(attendance.getCheckIn());
                dto.setActualCheckOut(attendance.getCheckOut());
                double validHours = calculateValidShiftHours(schedule, attendance);
                dto.setTotalHours(BigDecimal.valueOf(validHours).setScale(2, RoundingMode.HALF_UP));
            } else {
                dto.setTotalHours(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            }

            String[] statusInfo = evaluateAttendanceDetail(schedule, attendance, now);
            dto.setAttendanceStatus(statusInfo[0]);
            dto.setAttendanceStatusLabel(statusInfo[1]);
            dto.setSchedulePhase(resolveSchedulePhase(schedule, attendance, statusInfo[0], now));
            if ("MISSING_CHECKOUT".equals(statusInfo[0])) {
                dto.setActualCheckOut(null);
            }

            String st = schedule.getStatus() != null ? schedule.getStatus().toUpperCase() : "";
            boolean isFromNextWeek = schedule.getWorkDate() != null && !schedule.getWorkDate().isBefore(nextMonday);
            boolean isFutureShift = isShiftInFuture(schedule, now);

            dto.setCanEditOrDelete("PENDING".equals(st) && isFromNextWeek);
            dto.setCanRequestLeaveOrSwap("APPROVED".equals(st) && isFutureShift && (attendance == null || attendance.getCheckIn() == null));

            boolean approved = "APPROVED".equals(st);
            dto.setCanCheckIn(approved && attendance == null && StaffShiftTime.canCheckIn(schedule, now));
            dto.setCanCheckOut(approved && attendance != null && StaffShiftTime.isOpen(attendance, now));

            responseList.add(dto);
        }
        return responseList;
    }

    private SchedulePhase resolveSchedulePhase(StaffSchedule schedule, Attendance attendance,
            String attendanceStatus, LocalDateTime now) {
        return switch (attendanceStatus) {
            case "WORKING" -> SchedulePhase.IN_PROGRESS;
            case "NO_SHOW", "MISSING_CHECKOUT", "REJECTED", "CANCELLED" -> SchedulePhase.PAST;
            default -> {
                if (attendance != null && attendance.getCheckIn() != null && attendance.getCheckOut() != null) {
                    yield SchedulePhase.PAST;
                }
                boolean hasEnded = StaffShiftTime.hasEnded(schedule, now);
                yield hasEnded ? SchedulePhase.PAST : SchedulePhase.UPCOMING;
            }
        };
    }

    private String[] evaluateAttendanceDetail(StaffSchedule schedule, Attendance attendance, LocalDateTime now) {
        String st = schedule.getStatus() != null ? schedule.getStatus().toUpperCase() : "";

        if ("PENDING".equals(st)) {
            return new String[]{"PENDING_APPROVAL", "Chờ quản lý duyệt"};
        }
        if ("REJECTED".equals(st)) {
            return new String[]{"REJECTED", "Bị từ chối"};
        }
        if ("CANCELLED".equals(st)) {
            return new String[]{"CANCELLED", "Đã hủy ca"};
        }
        if ("REQUEST_OFF".equals(st)) {
            return new String[]{"REQUEST_OFF", "Đang xin nghỉ (Chờ duyệt)"};
        }
        if ("REQUEST_SWAP".equals(st)) {
            return new String[]{"REQUEST_SWAP", "Chờ đồng nghiệp xác nhận đổi ca"};
        }
        if ("NO_SHOW".equals(st)) {
            return new String[]{"NO_SHOW", "Bỏ ca (Không check-in)"};
        }
        if ("MISSING_CHECKOUT".equals(st)) {
            return new String[]{"MISSING_CHECKOUT", "Quên check-out (Không tính lương)"};
        }

        if (attendance == null || attendance.getCheckIn() == null) {
            return StaffShiftTime.hasEnded(schedule, now) ? new String[]{"NO_SHOW", "Bỏ ca (Không check-in)"}
                    : new String[]{"UPCOMING", "Chưa chấm công"};
        }

        if (attendance.getCheckOut() == null) {
            return StaffShiftTime.isOpen(attendance, now) ? new String[]{"WORKING", "Đang trong ca làm việc"}
                    : new String[]{"MISSING_CHECKOUT", "Quên check-out (Không tính lương)"};
        }

        if (schedule.getStartTime() == null || schedule.getEndTime() == null) {
            return new String[]{"ON_TIME", "Hoàn thành ca"};
        }

        // Đã check-in và check-out -> Phân tích Đi sớm / Đi trễ / Về sớm / Về trễ
        LocalDateTime schedStart = LocalDateTime.of(schedule.getWorkDate(), schedule.getStartTime());
        LocalDateTime schedEnd = StaffShiftTime.end(schedule);
        LocalDateTime actualIn = attendance.getCheckIn();
        LocalDateTime actualOut = attendance.getCheckOut();

        boolean isEarlyIn = actualIn.isBefore(schedStart);
        boolean isLateIn = actualIn.isAfter(schedStart.plusMinutes(5));
        boolean isEarlyOut = actualOut.isBefore(schedEnd);
        boolean isLateOut = actualOut.isAfter(schedEnd.plusMinutes(5));

        if (isEarlyIn && isLateOut) {
            return new String[]{"EARLY_IN_LATE_OUT", "Đi sớm - Về trễ"};
        }
        if (isEarlyIn && isEarlyOut) {
            return new String[]{"EARLY_IN_EARLY_OUT", "Đi sớm - Về sớm"};
        }
        if (isEarlyIn) {
            return new String[]{"EARLY_IN_ON_TIME_OUT", "Đi sớm - Về đúng giờ"};
        }
        if (isLateIn && isEarlyOut) {
            return new String[]{"LATE_IN_EARLY_OUT", "Đi trễ - Về sớm"};
        }
        if (isLateIn && isLateOut) {
            return new String[]{"LATE_IN_LATE_OUT", "Đi trễ - Về trễ"};
        }
        if (isLateIn) {
            return new String[]{"LATE_IN_ON_TIME_OUT", "Đi trễ - Về đúng giờ"};
        }
        if (isEarlyOut) {
            return new String[]{"ON_TIME_IN_EARLY_OUT", "Vào đúng giờ - Về sớm"};
        }
        if (isLateOut) {
            return new String[]{"ON_TIME_IN_LATE_OUT", "Vào đúng giờ - Về trễ"};
        }

        return new String[]{"ON_TIME", "Đúng giờ"};
    }

    // =========================================================================
    // 4. ĐĂNG KÝ, SỬA, XÓA LỊCH LÀM (CHỈ TỪ TUẦN TỚI TRỞ ĐI & CHẶN CA ĐÃ DUYỆT)
    // =========================================================================
    @Transactional
    public String registerWeeklySchedule(Long staffId, List<ShiftRequestDTO> shiftRequests) {
        if (shiftRequests == null || shiftRequests.isEmpty()) {
            throw new RuntimeException("Vui lòng chọn ít nhất 1 ca làm việc để đăng ký!");
        }

        User user = userRepository.findById(staffId)
                .orElseThrow(() -> new RuntimeException("Lỗi: Không tìm thấy nhân viên!"));

        if (user.getIsActive() != null && !user.getIsActive()) {
            throw new RuntimeException("Lỗi: Tài khoản của bạn đang ngừng hoạt động!");
        }

        Integer roleId = user.getRole() != null ? user.getRole().getId() : null;
        if (roleId == null || !STAFF_ROLE_IDS.contains(roleId)) {
            throw new RuntimeException("Lỗi: Chỉ nhân viên (WAITER, CASHIER, BARISTA) mới được phép đăng ký ca làm!");
        }

        LocalDate nextMonday = getNextMonday(LocalDate.now());
        List<StaffSchedule> schedules = new ArrayList<>();
        int successCount = 0;

        for (ShiftRequestDTO request : shiftRequests) {
            if (request.getWorkDate() == null) {
                throw new RuntimeException("Ngày làm việc không được để trống!");
            }
            if (request.getWorkDate().isBefore(nextMonday)) {
                throw new RuntimeException(
                        "Chỉ được phép đăng ký ca làm từ tuần tới trở đi (từ Thứ 2 ngày " + nextMonday + ")!"
                );
            }

            Shift shiftTemplate = shiftRepository.findByName(request.getShiftName())
                    .orElseThrow(() -> new RuntimeException("Lỗi: Không tồn tại ca làm chuẩn mang tên '" + request.getShiftName() + "'"));

            // Chặn nếu ca này đã được Admin duyệt chốt nhân sự
            validateShiftNotYetApproved(request.getWorkDate(), shiftTemplate, user);

            if (staffScheduleRepository.existsByUserIdAndWorkDateAndShiftName(staffId, request.getWorkDate(), shiftTemplate.getName())) {
                continue;
            }

            StaffSchedule schedule = new StaffSchedule();
            schedule.setUser(user);
            schedule.setWorkDate(request.getWorkDate());
            schedule.setShiftName(shiftTemplate.getName());
            schedule.setStartTime(shiftTemplate.getStartTime());
            schedule.setEndTime(shiftTemplate.getEndTime());
            schedule.setStatus("PENDING");
            schedules.add(schedule);
            successCount++;
        }

        if (successCount == 0) {
            throw new RuntimeException("Các ca bạn chọn đã được đăng ký trước đó rồi!");
        }

        List<StaffSchedule> savedSchedules = staffScheduleRepository.saveAll(schedules);

        String actorName = getUserDisplayName(user);
        String roleLabel = getRoleDisplayLabel(user);
        String shiftSummary = savedSchedules.stream()
                .map(s -> formatDate(s.getWorkDate()) + " (" + s.getShiftName() + ")")
                .collect(Collectors.joining(", "));
        Integer refId = !savedSchedules.isEmpty() ? savedSchedules.get(0).getId() : null;

        auditLogService.logTwoWay(
                "REGISTER_SCHEDULE",
                "staff_schedules",
                refId,
                null,
                roleLabel + " (" + actorName + ") đã đăng ký " + successCount + " ca làm việc tuần tới: " + shiftSummary,
                "Bạn đã đăng ký " + successCount + " ca làm việc tuần tới: " + shiftSummary,
                null
        );

        return "Đã đăng ký thành công " + successCount + " ca làm việc cho tuần tới. Vui lòng chờ Quản lý duyệt!";
    }

    @Transactional
    public String updateRegisteredShift(Long staffId, Integer scheduleId, ShiftRequestDTO request) {
        StaffSchedule schedule = staffScheduleRepository.findByIdAndUserId(scheduleId, staffId)
                .orElseThrow(() -> new RuntimeException("Lỗi: Không tìm thấy ca đăng ký này của bạn!"));

        if (!"PENDING".equalsIgnoreCase(schedule.getStatus())) {
            throw new RuntimeException("Chỉ có thể sửa ca đang ở trạng thái CHỜ DUYỆT (PENDING)!");
        }

        LocalDate nextMonday = getNextMonday(LocalDate.now());
        if (schedule.getWorkDate().isBefore(nextMonday)) {
            throw new RuntimeException("Không thể sửa ca của tuần hiện tại hoặc quá khứ!");
        }

        LocalDate newDate = request.getWorkDate() != null ? request.getWorkDate() : schedule.getWorkDate();
        String newShiftName = (request.getShiftName() != null && !request.getShiftName().isBlank())
                ? request.getShiftName()
                : schedule.getShiftName();

        if (newDate.isBefore(nextMonday)) {
            throw new RuntimeException("Ngày làm việc mới phải nằm trong tuần tới trở đi (từ " + nextMonday + ")!");
        }

        Shift shiftTemplate = shiftRepository.findByName(newShiftName)
                .orElseThrow(() -> new RuntimeException("Lỗi: Không tồn tại ca làm chuẩn mang tên '" + newShiftName + "'"));

        String oldDateStr = formatDate(schedule.getWorkDate());
        String oldShiftName = schedule.getShiftName();

        boolean isChanged = !newDate.equals(schedule.getWorkDate()) || !shiftTemplate.getName().equalsIgnoreCase(schedule.getShiftName());
        if (isChanged) {
            validateShiftNotYetApproved(newDate, shiftTemplate, schedule.getUser());
            if (staffScheduleRepository.existsByUserIdAndWorkDateAndShiftName(staffId, newDate, shiftTemplate.getName())) {
                throw new RuntimeException("Bạn đã đăng ký ca " + shiftTemplate.getName() + " vào ngày " + newDate + " rồi!");
            }
        }

        schedule.setWorkDate(newDate);
        schedule.setShiftName(shiftTemplate.getName());
        schedule.setStartTime(shiftTemplate.getStartTime());
        schedule.setEndTime(shiftTemplate.getEndTime());
        StaffSchedule saved = staffScheduleRepository.save(schedule);

        User staff = saved.getUser();
        String actorName = getUserDisplayName(staff);
        String roleLabel = getRoleDisplayLabel(staff);
        String newDateStr = formatDate(saved.getWorkDate());

        String detailText = isChanged
                ? "từ ngày " + oldDateStr + " (" + oldShiftName + ") sang ngày " + newDateStr + " (" + saved.getShiftName() + ")"
                : "ngày " + newDateStr + " (" + saved.getShiftName() + ")";

        auditLogService.logTwoWay(
                "UPDATE_REGISTERED_SCHEDULE",
                "staff_schedules",
                saved.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật lịch đăng ký " + detailText,
                "Bạn đã cập nhật lịch đăng ký " + detailText,
                null
        );

        return "Đã cập nhật ca đăng ký thành công!";
    }

    @Transactional
    public String deleteRegisteredShift(Long staffId, Integer scheduleId) {
        StaffSchedule schedule = staffScheduleRepository.findByIdAndUserId(scheduleId, staffId)
                .orElseThrow(() -> new RuntimeException("Lỗi: Không tìm thấy ca đăng ký này của bạn!"));

        if (!"PENDING".equalsIgnoreCase(schedule.getStatus())) {
            throw new RuntimeException("Chỉ có thể xóa ca đang ở trạng thái CHỜ DUYỆT (PENDING)!");
        }

        LocalDate nextMonday = getNextMonday(LocalDate.now());
        if (schedule.getWorkDate().isBefore(nextMonday)) {
            throw new RuntimeException("Không thể xóa ca của tuần hiện tại hoặc quá khứ!");
        }

        User staff = schedule.getUser();
        String dateStr = formatDate(schedule.getWorkDate());
        String shiftName = schedule.getShiftName();

        staffScheduleRepository.delete(schedule);

        String actorName = getUserDisplayName(staff);
        String roleLabel = getRoleDisplayLabel(staff);

        auditLogService.logTwoWay(
                "CANCEL_REGISTERED_SCHEDULE",
                "staff_schedules",
                scheduleId,
                null,
                roleLabel + " (" + actorName + ") đã hủy đăng ký lịch làm ngày " + dateStr + " (" + shiftName + ")",
                "Bạn đã hủy đăng ký lịch làm ngày " + dateStr + " (" + shiftName + ")",
                null
        );

        return "Đã hủy đăng ký ca làm thành công!";
    }

    private void validateShiftNotYetApproved(LocalDate workDate, Shift shiftTemplate, User user) {
        Integer roleId = user.getRole() != null ? user.getRole().getId() : null;
        if (roleId != null) {
            Long approvedSameRole = entityManager.createQuery(
                            "SELECT COUNT(s) FROM StaffSchedule s " +
                            "WHERE s.workDate = :workDate " +
                            "AND UPPER(s.shiftName) = UPPER(:shiftName) " +
                            "AND s.status IN :lockedStatuses " +
                            "AND s.user.role.id = :roleId",
                            Long.class
                    )
                    .setParameter("workDate", workDate)
                    .setParameter("shiftName", shiftTemplate.getName())
                    .setParameter("lockedStatuses", LOCKED_SHIFT_STATUSES)
                    .setParameter("roleId", roleId)
                    .getSingleResult();

            if (approvedSameRole != null && approvedSameRole > 0) {
                throw new RuntimeException("Ca " + shiftTemplate.getName() + " ngày " + workDate
                        + " đã được Admin duyệt chốt nhân sự cho vị trí của bạn, không thể đăng ký thêm!");
            }
        }

        if (shiftTemplate.getMaxCapacity() != null && shiftTemplate.getMaxCapacity() > 0) {
            Long totalApproved = entityManager.createQuery(
                            "SELECT COUNT(s) FROM StaffSchedule s " +
                            "WHERE s.workDate = :workDate " +
                            "AND UPPER(s.shiftName) = UPPER(:shiftName) " +
                            "AND s.status IN :lockedStatuses",
                            Long.class
                    )
                    .setParameter("workDate", workDate)
                    .setParameter("shiftName", shiftTemplate.getName())
                    .setParameter("lockedStatuses", LOCKED_SHIFT_STATUSES)
                    .getSingleResult();

            if (totalApproved != null && totalApproved >= shiftTemplate.getMaxCapacity()) {
                throw new RuntimeException("Ca " + shiftTemplate.getName() + " ngày " + workDate
                        + " đã đủ nhân sự được duyệt (" + shiftTemplate.getMaxCapacity() + " người)!");
            }
        }
    }

    // =========================================================================
    // 5. XIN NGHỈ & ĐỔI CA 1-1 TRỰC TIẾP GIỮA NHÂN VIÊN (CHỦ QUÁN NHẬN THÔNG BÁO)
    // =========================================================================
    @Transactional
    public String requestLeave(LeaveRequestDTO request) {
        StaffSchedule schedule = staffScheduleRepository.findByIdAndUserId(request.getRegistrationId(), request.getStaffId())
                .orElseThrow(() -> new RuntimeException("Lỗi: Không tìm thấy ca làm việc này của bạn!"));

        if (!"APPROVED".equalsIgnoreCase(schedule.getStatus())) {
            throw new RuntimeException("Lỗi: Chỉ có thể xin nghỉ ca ĐÃ ĐƯỢC DUYỆT!");
        }

        if (!isShiftInFuture(schedule, LocalDateTime.now())) {
            throw new RuntimeException("Lỗi: Không thể xin nghỉ đối với ca làm đã qua hoặc đã bắt đầu!");
        }

        if (request.getReason() == null || request.getReason().trim().isEmpty()) {
            throw new RuntimeException("Lỗi: Vui lòng nhập rõ lý do xin nghỉ!");
        }

        String cleanReason = request.getReason().trim();
        schedule.setStatus("REQUEST_OFF");
        schedule.setReason(truncateText(cleanReason, 255));
        StaffSchedule saved = staffScheduleRepository.save(schedule);

        User staff = saved.getUser();
        String actorName = getUserDisplayName(staff);
        String roleLabel = getRoleDisplayLabel(staff);
        String dateStr = formatDate(saved.getWorkDate());
        String shiftName = saved.getShiftName();

        auditLogService.logTwoWay(
                "REQUEST_LEAVE",
                "staff_schedules",
                saved.getId(),
                null,
                roleLabel + " (" + actorName + ") đã gửi đơn xin nghỉ ca làm ngày " + dateStr + " (" + shiftName + ") - Lý do: " + cleanReason,
                "Bạn đã gửi đơn xin nghỉ ca làm ngày " + dateStr + " (" + shiftName + ") - Lý do: " + cleanReason,
                null
        );

        return "Đã gửi đơn xin nghỉ thành công! Vui lòng chờ Quản lý duyệt.";
    }

    /**
     * 5.1 Nhân viên gửi yêu cầu đổi ca trực tiếp cho đồng nghiệp cùng vị trí
     */
    @Transactional
    public String requestSwap(SwapShiftDTO request) {
        if (request.getMyId() == null || request.getMyRegistrationId() == null
                || request.getTargetUserId() == null || request.getTargetRegistrationId() == null) {
            throw new RuntimeException("Vui lòng chọn đầy đủ ca làm của bạn, đồng nghiệp và ca làm muốn đổi!");
        }
        User myAccount = requireScheduleUser(request.getMyId());
        autoExpirePendingSwapRequests();

        if (request.getMyId().equals(request.getTargetUserId())) {
            throw new RuntimeException("Lỗi: Không thể tự đổi ca cho chính mình!");
        }

        StaffSchedule mySchedule = staffScheduleRepository.findByIdAndUserId(request.getMyRegistrationId(), request.getMyId())
                .orElseThrow(() -> new RuntimeException("Lỗi: Không tìm thấy ca làm việc này của bạn!"));

        User targetAccount = userRepository.findById(request.getTargetUserId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy tài khoản đồng nghiệp muốn đổi ca!"));

        if (targetAccount.getIsActive() != null && !targetAccount.getIsActive()) {
            throw new RuntimeException("Lỗi: Tài khoản đồng nghiệp này đang ngừng hoạt động!");
        }

        Integer myRoleId = myAccount.getRole() != null ? myAccount.getRole().getId() : null;
        Integer targetRoleId = targetAccount.getRole() != null ? targetAccount.getRole().getId() : null;

        if (myRoleId == null || !STAFF_ROLE_IDS.contains(myRoleId)) {
            throw new RuntimeException("Lỗi: Tài khoản của bạn không thuộc nhóm nhân viên ca làm!");
        }
        if (targetRoleId == null || !STAFF_ROLE_IDS.contains(targetRoleId)) {
            throw new RuntimeException("Lỗi: Chỉ được phép đổi ca giữa các nhân viên (WAITER, CASHIER, BARISTA)!");
        }
        if (!myRoleId.equals(targetRoleId)) {
            throw new RuntimeException("Lỗi: Chỉ được phép đổi ca với đồng nghiệp CÙNG VỊ TRÍ CÔNG VIỆC!");
        }

        StaffSchedule targetSchedule = staffScheduleRepository.findByIdAndUserId(
                request.getTargetRegistrationId(),
                request.getTargetUserId()
        ).orElseThrow(() -> new RuntimeException("Lỗi: Không tìm thấy ca làm việc của đồng nghiệp!"));

        lockSwapSchedules(mySchedule, targetSchedule);
        if (!Objects.equals(mySchedule.getUser().getId(), myAccount.getId())
                || !Objects.equals(targetSchedule.getUser().getId(), targetAccount.getId())) {
            throw new RuntimeException("Lịch làm đã thay đổi. Vui lòng mở lại lịch để chọn ca.");
        }
        if (!"APPROVED".equalsIgnoreCase(mySchedule.getStatus())) {
            throw new RuntimeException("Chỉ có thể đổi ca đã được duyệt.");
        }
        if (!"APPROVED".equalsIgnoreCase(targetSchedule.getStatus())) {
            throw new RuntimeException("Lỗi: Ca làm của đồng nghiệp không ở trạng thái sẵn sàng đổi!");
        }
        var now = LocalDateTime.now();
        requireUnstartedSwapShift(mySchedule, now, "Ca làm của bạn");
        requireUnstartedSwapShift(targetSchedule, now, "Ca làm của đồng nghiệp");

        if (isTargetedByPendingSwap(targetSchedule.getId(), mySchedule.getId())) {
            throw new RuntimeException("Lỗi: Ca làm này của đồng nghiệp đang có yêu cầu đổi ca khác chờ xác nhận!");
        }

        if (mySchedule.getWorkDate().equals(targetSchedule.getWorkDate())
                && mySchedule.getShiftName().equalsIgnoreCase(targetSchedule.getShiftName())) {
            throw new RuntimeException("Lỗi: Hai ca làm việc cùng ngày và cùng khung ca, không cần đổi!");
        }

        // Kiểm tra trùng ca làm nếu hoán đổi
        if (hasActiveScheduleOnSlot(myAccount.getId(), targetSchedule.getWorkDate(), targetSchedule.getShiftName(), mySchedule.getId())) {
            throw new RuntimeException("Lỗi: Bạn đã có lịch đăng ký/làm việc ở ca " + targetSchedule.getShiftName() + " ngày " + targetSchedule.getWorkDate() + " rồi!");
        }
        if (hasActiveScheduleOnSlot(targetAccount.getId(), mySchedule.getWorkDate(), mySchedule.getShiftName(), targetSchedule.getId())) {
            throw new RuntimeException("Lỗi: Đồng nghiệp " + targetAccount.getFullName() + " đã có lịch ở ca " + mySchedule.getShiftName() + " ngày " + mySchedule.getWorkDate() + " rồi!");
        }

        String noteReason = (request.getReason() != null && !request.getReason().trim().isEmpty())
                ? request.getReason().trim()
                : "";

        mySchedule.setStatus("REQUEST_SWAP");
        mySchedule.setTargetUserId(targetAccount.getId());
        String swapInfo = "[Đổi với ca #" + targetSchedule.getId() + " (" + targetSchedule.getWorkDate() + " - " + targetSchedule.getShiftName() + ")]";
        String fullReason = noteReason.isEmpty() ? swapInfo : swapInfo + " " + noteReason;
        mySchedule.setReason(truncateText(fullReason, 255));
        StaffSchedule saved = staffScheduleRepository.save(mySchedule);

        String actorName = getUserDisplayName(myAccount);
        String roleLabel = getRoleDisplayLabel(myAccount);
        String targetName = getUserDisplayName(targetAccount);
        String myDateStr = formatDate(mySchedule.getWorkDate());
        String targetDateStr = formatDate(targetSchedule.getWorkDate());
        String reasonSuffix = !noteReason.isEmpty() ? " (Lý do: " + noteReason + ")" : "";

        String actorMessage = "Bạn đã gửi yêu cầu đổi ca ngày " + myDateStr + " (" + mySchedule.getShiftName()
                + ") lấy ca ngày " + targetDateStr + " (" + targetSchedule.getShiftName() + ") cho " + targetName + reasonSuffix;

        String recipientMessage = roleLabel + " (" + actorName + ") muốn đổi ca ngày " + targetDateStr
                + " (" + targetSchedule.getShiftName() + ") của bạn lấy ca ngày " + myDateStr + " (" + mySchedule.getShiftName() + ")" + reasonSuffix;

        String systemDescription = roleLabel + " (" + actorName + ") đã gửi yêu cầu đổi ca ngày " + myDateStr
                + " (" + mySchedule.getShiftName() + ") lấy ca ngày " + targetDateStr + " (" + targetSchedule.getShiftName() + ") của " + targetName + reasonSuffix;

        auditLogService.logTwoWay(
                "REQUEST_SWAP",
                "staff_schedules",
                saved.getId(),
                targetAccount.getId(),
                systemDescription,
                actorMessage,
                recipientMessage
        );

        return "Đã gửi yêu cầu đổi ca tới " + targetAccount.getFullName() + ". Vui lòng chờ đồng nghiệp xác nhận trước giờ vào ca!";
    }

    /**
     * 5.2 Lấy danh sách yêu cầu đổi ca mà đồng nghiệp gửi cho mình (tự dọn các yêu cầu quá hạn trước)
     */
    @Transactional
    public List<Map<String, Object>> getIncomingSwapRequests(Long staffId) {
        if (staffId == null) {
            throw new RuntimeException("Thiếu mã nhân viên!");
        }
        requireScheduleUser(staffId);

        // Tự động hủy và hoàn ca gốc đối với các lời mời đã qua giờ bắt đầu ca
        autoExpirePendingSwapRequests();

        List<StaffSchedule> pendingSwaps = entityManager.createQuery(
                "SELECT s FROM StaffSchedule s WHERE s.status = 'REQUEST_SWAP' AND s.targetUserId = :targetUserId ORDER BY s.workDate ASC",
                StaffSchedule.class
        ).setParameter("targetUserId", staffId).getResultList();

        List<Map<String, Object>> results = new ArrayList<>();

        for (StaffSchedule reqSchedule : pendingSwaps) {
            Integer targetScheduleId = extractTargetScheduleId(reqSchedule.getReason());
            StaffSchedule targetSchedule = targetScheduleId != null
                    ? staffScheduleRepository.findById(targetScheduleId).orElse(null)
                    : null;

            User requester = reqSchedule.getUser();
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("requesterScheduleId", reqSchedule.getId());
            item.put("requesterId", requester != null ? requester.getId() : null);
            item.put("requesterName", getUserDisplayName(requester));
            item.put("requesterRole", getRoleDisplayLabel(requester));
            item.put("requesterWorkDate", reqSchedule.getWorkDate());
            item.put("requesterShiftName", reqSchedule.getShiftName());
            item.put("requesterStartTime", reqSchedule.getStartTime());
            item.put("requesterEndTime", reqSchedule.getEndTime());

            item.put("targetScheduleId", targetSchedule != null ? targetSchedule.getId() : targetScheduleId);
            item.put("targetWorkDate", targetSchedule != null ? targetSchedule.getWorkDate() : null);
            item.put("targetShiftName", targetSchedule != null ? targetSchedule.getShiftName() : null);
            item.put("targetStartTime", targetSchedule != null ? targetSchedule.getStartTime() : null);
            item.put("targetEndTime", targetSchedule != null ? targetSchedule.getEndTime() : null);

            item.put("reason", extractCleanSwapReason(reqSchedule.getReason()));
            item.put("expired", false);

            results.add(item);
        }

        return results;
    }

    /**
     * 5.3 Đồng nghiệp ĐỒNG Ý hoặc TỪ CHỐI yêu cầu đổi ca (Tự động cập nhật lịch & báo Chủ quán)
     */
    @Transactional
    public String respondToSwap(Long targetUserId, Integer requesterScheduleId, boolean accept, String replyNote) {
        if (targetUserId == null || requesterScheduleId == null) {
            throw new RuntimeException("Thiếu thông tin xác nhận đổi ca!");
        }
        User targetUser = requireScheduleUser(targetUserId);

        // Kiểm tra & tự động hoàn nguyên nếu đã quá thời gian bắt đầu ca
        autoExpirePendingSwapRequests();

        StaffSchedule requesterSchedule = staffScheduleRepository.findById(requesterScheduleId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy yêu cầu đổi ca này!"));

        if (!"REQUEST_SWAP".equalsIgnoreCase(requesterSchedule.getStatus())) {
            throw new RuntimeException("Yêu cầu đổi ca này đã quá hạn xác nhận (ca đã bắt đầu) hoặc đã được xử lý trước đó. Ca làm gốc vẫn giữ nguyên!");
        }

        if (requesterSchedule.getTargetUserId() == null || !requesterSchedule.getTargetUserId().equals(targetUserId)) {
            throw new RuntimeException("Bạn không có quyền phản hồi yêu cầu đổi ca này!");
        }

        User requesterUser = requesterSchedule.getUser();

        Integer targetScheduleId = extractTargetScheduleId(requesterSchedule.getReason());
        if (targetScheduleId == null) {
            throw new RuntimeException("Dữ liệu ca đổi không hợp lệ (không tìm thấy mã ca đối ứng)!");
        }

        StaffSchedule targetSchedule = staffScheduleRepository.findByIdAndUserId(targetScheduleId, targetUserId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm đối ứng của bạn!"));
        lockSwapSchedules(requesterSchedule, targetSchedule);
        if (!"REQUEST_SWAP".equalsIgnoreCase(requesterSchedule.getStatus())
                || !Objects.equals(requesterSchedule.getTargetUserId(), targetUserId)
                || !Objects.equals(extractTargetScheduleId(requesterSchedule.getReason()), targetScheduleId)
                || !Objects.equals(targetSchedule.getUser().getId(), targetUserId)) {
            throw new RuntimeException("Yêu cầu đổi ca đã thay đổi. Vui lòng mở lại lịch làm.");
        }

        String requesterName = getUserDisplayName(requesterUser);
        String requesterRole = getRoleDisplayLabel(requesterUser);
        String targetName = getUserDisplayName(targetUser);
        String targetRole = getRoleDisplayLabel(targetUser);

        String reqDateStr = formatDate(requesterSchedule.getWorkDate());
        String reqShiftName = requesterSchedule.getShiftName();
        String targetDateStr = formatDate(targetSchedule.getWorkDate());
        String targetShiftName = targetSchedule.getShiftName();

        String cleanReply = (replyNote != null && !replyNote.trim().isEmpty()) ? replyNote.trim() : "";
        String replySuffix = !cleanReply.isEmpty() ? " (Ghi chú: " + cleanReply + ")" : "";

        // TRƯỜNG HỢP 1: TỪ CHỐI ĐỔI CA
        if (!accept) {
            requesterSchedule.setStatus("APPROVED");
            requesterSchedule.setTargetUserId(null);
            requesterSchedule.setReason(null);
            staffScheduleRepository.save(requesterSchedule);

            String actorMessage = "Bạn đã từ chối yêu cầu đổi ca ngày " + targetDateStr + " (" + targetShiftName
                    + ") lấy ca ngày " + reqDateStr + " (" + reqShiftName + ") của " + requesterName + replySuffix;

            String recipientMessage = targetRole + " (" + targetName + ") đã TỪ CHỐI yêu cầu đổi ca ngày " + reqDateStr
                    + " (" + reqShiftName + ") lấy ca ngày " + targetDateStr + " (" + targetShiftName + "). Ca làm của bạn vẫn giữ nguyên" + replySuffix;

            String systemDescription = targetRole + " (" + targetName + ") đã TỪ CHỐI yêu cầu đổi ca của "
                    + requesterRole + " (" + requesterName + ") [Ca " + reqDateStr + " (" + reqShiftName + ") <-> Ca " + targetDateStr + " (" + targetShiftName + ")]" + replySuffix;

            auditLogService.logTwoWay(
                    "REJECT_SWAP",
                    "staff_schedules",
                    requesterSchedule.getId(),
                    requesterUser.getId(),
                    systemDescription,
                    actorMessage,
                    recipientMessage
            );

            return "Đã từ chối yêu cầu đổi ca của " + requesterName + ".";
        }

        // TRƯỜNG HỢP 2: ĐỒNG Ý ĐỔI CA -> KIỂM TRA ĐIỀU KIỆN & HOÁN ĐỔI TRỰC TIẾP
        LocalDateTime now = LocalDateTime.now();
        requireUnstartedSwapShift(requesterSchedule, now, "Ca làm của đồng nghiệp");
        requireUnstartedSwapShift(targetSchedule, now, "Ca làm của bạn");

        if (!"APPROVED".equalsIgnoreCase(targetSchedule.getStatus())) {
            throw new RuntimeException("Ca làm của bạn hiện không ở trạng thái APPROVED để hoán đổi!");
        }

        if (hasActiveScheduleOnSlot(requesterUser.getId(), targetSchedule.getWorkDate(), targetSchedule.getShiftName(), requesterSchedule.getId())) {
            throw new RuntimeException("Không thể đổi vì " + requesterName + " đã có lịch khác trùng vào ca " + targetShiftName + " ngày " + targetDateStr + "!");
        }
        if (hasActiveScheduleOnSlot(targetUser.getId(), requesterSchedule.getWorkDate(), requesterSchedule.getShiftName(), targetSchedule.getId())) {
            throw new RuntimeException("Không thể đổi vì bạn đã có lịch khác trùng vào ca " + reqShiftName + " ngày " + reqDateStr + "!");
        }

        // Hoán đổi người làm trực tiếp trên 2 bản ghi ca làm
        requesterSchedule.setUser(targetUser);
        requesterSchedule.setStatus("APPROVED");
        requesterSchedule.setTargetUserId(null);
        requesterSchedule.setReason(null);

        targetSchedule.setUser(requesterUser);
        targetSchedule.setStatus("APPROVED");
        targetSchedule.setTargetUserId(null);
        targetSchedule.setReason(null);

        staffScheduleRepository.save(requesterSchedule);
        staffScheduleRepository.save(targetSchedule);

        String actorMessage = "Bạn đã ĐỒNG Ý đổi ca! Bạn nhận ca ngày " + reqDateStr + " (" + reqShiftName
                + "), còn " + requesterName + " nhận ca ngày " + targetDateStr + " (" + targetShiftName + ")" + replySuffix;

        String recipientMessage = targetRole + " (" + targetName + ") đã ĐỒNG Ý đổi ca! Lịch của bạn đã chuyển sang ca ngày "
                + targetDateStr + " (" + targetShiftName + ")" + replySuffix;

        String systemDescription = targetRole + " (" + targetName + ") đã ĐỒNG Ý đổi ca với " + requesterRole + " (" + requesterName
                + "): " + requesterName + " nhận ca ngày " + targetDateStr + " (" + targetShiftName
                + "), " + targetName + " nhận ca ngày " + reqDateStr + " (" + reqShiftName + ")" + replySuffix;

        auditLogService.logTwoWay(
                "ACCEPT_SWAP",
                "staff_schedules",
                requesterSchedule.getId(),
                requesterUser.getId(),
                systemDescription,
                actorMessage,
                recipientMessage
        );

        return "Đổi ca thành công với " + requesterName + "! Lịch làm việc của hai bạn đã được cập nhật.";
    }

    /**
     * 5.4 Người gửi tự hủy yêu cầu đổi ca khi đồng nghiệp chưa phản hồi
     */
    @Transactional
    public String cancelSwapRequest(Long staffId, Integer requesterScheduleId) {
        requireScheduleUser(staffId);
        autoExpirePendingSwapRequests();

        StaffSchedule schedule = staffScheduleRepository.findByIdAndUserId(requesterScheduleId, staffId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy yêu cầu đổi ca này của bạn!"));

        if (!"REQUEST_SWAP".equalsIgnoreCase(schedule.getStatus())) {
            throw new RuntimeException("Yêu cầu đổi ca này đã quá hạn hoặc không còn ở trạng thái chờ xác nhận!");
        }

        Long targetUserId = schedule.getTargetUserId();
        User targetUser = targetUserId != null ? userRepository.findById(targetUserId).orElse(null) : null;
        User requester = schedule.getUser();

        schedule.setStatus("APPROVED");
        schedule.setTargetUserId(null);
        schedule.setReason(null);
        staffScheduleRepository.save(schedule);

        String actorName = getUserDisplayName(requester);
        String roleLabel = getRoleDisplayLabel(requester);
        String targetName = getUserDisplayName(targetUser);
        String dateStr = formatDate(schedule.getWorkDate());

        auditLogService.logTwoWay(
                "CANCEL_SWAP",
                "staff_schedules",
                schedule.getId(),
                targetUserId,
                roleLabel + " (" + actorName + ") đã hủy yêu cầu đổi ca ngày " + dateStr + " (" + schedule.getShiftName() + ") với " + targetName,
                "Bạn đã hủy yêu cầu đổi ca ngày " + dateStr + " (" + schedule.getShiftName() + ")",
                targetUser != null ? roleLabel + " (" + actorName + ") đã hủy yêu cầu đổi ca ngày " + dateStr + " (" + schedule.getShiftName() + ") với bạn" : null
        );

        return "Đã hủy yêu cầu đổi ca thành công!";
    }

    private Integer extractTargetScheduleId(String reason) {
        if (reason == null) return null;
        Matcher matcher = SWAP_TARGET_SCHEDULE_PATTERN.matcher(reason);
        if (matcher.find()) {
            try {
                return Integer.parseInt(matcher.group(1));
            } catch (NumberFormatException ignored) {
                return null;
            }
        }
        return null;
    }

    private String extractCleanSwapReason(String reason) {
        if (reason == null) return "";
        return reason.replaceFirst("^\\[Đổi với ca #\\d+[^\\]]*\\]\\s*", "").trim();
    }

    private boolean isTargetedByPendingSwap(Integer targetScheduleId, Integer excludeRequesterScheduleId) {
        if (targetScheduleId == null) return false;
        String prefix = "[Đổi với ca #" + targetScheduleId + " ";
        Long count = entityManager.createQuery(
                        "SELECT COUNT(s) FROM StaffSchedule s " +
                        "WHERE s.status = 'REQUEST_SWAP' " +
                        "AND s.id <> :excludeId " +
                        "AND s.reason LIKE :prefix",
                        Long.class
                )
                .setParameter("excludeId", excludeRequesterScheduleId)
                .setParameter("prefix", prefix + "%")
                .getSingleResult();
        return count != null && count > 0;
    }

    private void lockSwapSchedules(StaffSchedule first, StaffSchedule second) {
        boolean firstIdIsLower = first.getId() < second.getId();
        entityManager.refresh(firstIdIsLower ? first : second, LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(firstIdIsLower ? second : first, LockModeType.PESSIMISTIC_WRITE);
    }

    private void requireUnstartedSwapShift(StaffSchedule shift, LocalDateTime now, String label) {
        if (!isShiftInFuture(shift, now)
                || attendanceRepository.findFirstByStaffScheduleIdAndCheckInIsNotNull(shift.getId()).isPresent()) {
            throw new RuntimeException(label + " đã bắt đầu hoặc đã kết thúc, không thể đổi ca.");
        }
    }

    private boolean hasActiveScheduleOnSlot(Long userId, LocalDate workDate, String shiftName, Integer excludeScheduleId) {
        Long count = entityManager.createQuery(
                        "SELECT COUNT(s) FROM StaffSchedule s " +
                        "WHERE s.user.id = :userId " +
                        "AND s.workDate = :workDate " +
                        "AND UPPER(s.shiftName) = UPPER(:shiftName) " +
                        "AND s.id <> :excludeId " +
                        "AND s.status NOT IN ('REJECTED', 'CANCELLED')",
                        Long.class
                )
                .setParameter("userId", userId)
                .setParameter("workDate", workDate)
                .setParameter("shiftName", shiftName)
                .setParameter("excludeId", excludeScheduleId)
                .getSingleResult();
        return count != null && count > 0;
    }

    // =========================================================================
    // 6. TÍNH GIỜ LÀM VIỆC HỢP LỆ (CHỈ TÍNH TRONG KHUNG CA LÀM, QUÊN CHECKOUT = 0)
    // =========================================================================
    private double calculateValidShiftHours(StaffSchedule schedule, Attendance attendance) {
        if (attendance == null || attendance.getCheckIn() == null || attendance.getCheckOut() == null) {
            return 0.0;
        }
        String status = schedule.getStatus() != null ? schedule.getStatus().toUpperCase() : "";
        if ("NO_SHOW".equals(status)
                || "MISSING_CHECKOUT".equals(status)
                || "CANCELLED".equals(status)
                || "REJECTED".equals(status)
                || "REQUEST_OFF".equals(status)) {
            return 0.0;
        }
        if (schedule.getStartTime() == null || schedule.getEndTime() == null) {
            return 0.0;
        }

        LocalDateTime scheduledStart = LocalDateTime.of(schedule.getWorkDate(), schedule.getStartTime());
        LocalDateTime scheduledEnd = StaffShiftTime.end(schedule);

        LocalDateTime actualIn = attendance.getCheckIn();
        LocalDateTime actualOut = attendance.getCheckOut();

        // Đi sớm hoặc về trễ ngoài khung giờ ca đều KHÔNG được tính thêm lương
        LocalDateTime effectiveStart = actualIn.isBefore(scheduledStart) ? scheduledStart : actualIn;
        LocalDateTime effectiveEnd = actualOut.isAfter(scheduledEnd) ? scheduledEnd : actualOut;

        if (effectiveEnd.isAfter(effectiveStart)) {
            long minutes = Duration.between(effectiveStart, effectiveEnd).toMinutes();
            return minutes / 60.0;
        }

        return 0.0;
    }

    // =========================================================================
    // 7. CHECK-IN TRONG KHUNG GIỜ CA
    // =========================================================================
    @Transactional
    public String checkIn(Long staffId, Integer scheduleId, HttpServletRequest servletRequest) {
        if (servletRequest != null) {
            validateLocalWifiAccess(servletRequest);
        }

        // Tự động hoàn các yêu cầu đổi ca đã quá giờ bắt đầu ca về APPROVED trước khi Check-in
        cleanupStaleAttendancesAndSchedules(false);

        StaffSchedule mySchedule = staffScheduleRepository.findByIdAndUserId(scheduleId, staffId)
                .orElseThrow(() -> new RuntimeException("Lỗi: Không tìm thấy ca làm việc này của bạn!"));

        User staff = userRepository.findById(staffId).orElseThrow();
        entityManager.refresh(staff, LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(mySchedule, LockModeType.PESSIMISTIC_WRITE);
        if (!Objects.equals(mySchedule.getUser().getId(), staffId)) {
            throw new RuntimeException("Lịch làm đã thay đổi. Vui lòng chọn lại ca để chấm công.");
        }
        if (!"APPROVED".equalsIgnoreCase(mySchedule.getStatus())) {
            throw new RuntimeException("Ca làm chưa được duyệt hoặc đã hủy/bỏ ca.");
        }

        LocalDateTime nowDateTime = LocalDateTime.now();
        boolean alreadyWorking = attendanceRepository.findByUserIdAndCheckOutIsNullAndCheckInIsNotNullOrderByCheckInDesc(staffId)
                .stream().anyMatch(open -> StaffShiftTime.isOpen(open, nowDateTime));
        if (alreadyWorking) {
            throw new RuntimeException("Bạn đang trong ca. Vui lòng check-out trước khi mở ca mới.");
        }

        if (mySchedule.getStartTime() == null || mySchedule.getEndTime() == null) {
            throw new RuntimeException("Ca làm chưa có đầy đủ khung giờ để check-in.");
        }
        if (!StaffShiftTime.canCheckIn(mySchedule, nowDateTime)) {
            LocalDateTime scheduledStart = LocalDateTime.of(mySchedule.getWorkDate(), mySchedule.getStartTime());
            LocalDateTime allowedEarlyCheckIn = scheduledStart.minusMinutes(StaffShiftTime.EARLY_CHECKIN_MINUTES);

            if (nowDateTime.isBefore(allowedEarlyCheckIn)) {
                throw new RuntimeException("Chưa tới giờ! Hệ thống chỉ mở Check-in trước " + StaffShiftTime.EARLY_CHECKIN_MINUTES + " phút so với ca làm.");
            }
            throw new RuntimeException("Ca làm việc này đã kết thúc, không thể Check-in nữa!");
        }

        Optional<Attendance> existingAtt = attendanceRepository.findByStaffScheduleId(scheduleId);
        if (existingAtt.isPresent()) {
            throw new RuntimeException("Lỗi: Bạn đã Check-in cho ca làm này rồi!");
        }

        Attendance attendance = new Attendance();
        attendance.setUser(staff);
        attendance.setStaffSchedule(mySchedule);
        attendance.setShiftDate(mySchedule.getWorkDate());
        attendance.setCheckIn(nowDateTime);

        Attendance savedAtt = attendanceRepository.save(attendance);

        String actorName = getUserDisplayName(staff);
        String roleLabel = getRoleDisplayLabel(staff);
        String dateStr = formatDate(mySchedule.getWorkDate());
        String timeStr = savedAtt.getCheckIn().format(TIME_FMT);

        String punctualityNote = "";
        if (mySchedule.getStartTime() != null) {
            LocalDateTime schedStart = LocalDateTime.of(mySchedule.getWorkDate(), mySchedule.getStartTime());
            punctualityNote = savedAtt.getCheckIn().isAfter(schedStart.plusMinutes(5)) ? " - Đi trễ" : " - Đúng giờ";
        }

        auditLogService.logTwoWay(
                "STAFF_CHECK_IN",
                "attendances",
                savedAtt.getId() != null ? savedAtt.getId() : mySchedule.getId(),
                null,
                roleLabel + " (" + actorName + ") đã Check-in ca " + mySchedule.getShiftName() + " ngày " + dateStr + " lúc " + timeStr + punctualityNote,
                "Bạn đã Check-in ca " + mySchedule.getShiftName() + " ngày " + dateStr + " lúc " + timeStr + punctualityNote,
                null
        );

        return "Check-in thành công ca " + mySchedule.getShiftName() + " lúc: " + attendance.getCheckIn().toLocalTime().withNano(0);
    }

    @Transactional
    public String checkIn(Long staffId, Integer scheduleId) {
        return checkIn(staffId, scheduleId, null);
    }

    @Transactional
    public String checkIn(Long staffId, HttpServletRequest servletRequest) {
        LocalDateTime now = LocalDateTime.now();
        LocalDate today = now.toLocalDate();
        for (StaffSchedule schedule : staffScheduleRepository
                .findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(staffId, today.minusDays(1), today.plusDays(1))) {
            if ("APPROVED".equalsIgnoreCase(schedule.getStatus()) && StaffShiftTime.canCheckIn(schedule, now)
                    && !attendanceRepository.existsByStaffScheduleId(schedule.getId())) {
                return checkIn(staffId, schedule.getId(), servletRequest);
            }
        }

        throw new RuntimeException("Hiện không có ca nào trong khung giờ mở Check-in (trước "
                + StaffShiftTime.EARLY_CHECKIN_MINUTES + " phút đến trước khi hết ca) hoặc bạn đã Check-in rồi!");
    }

    @Transactional
    public String checkIn(Long staffId) {
        return checkIn(staffId, (HttpServletRequest) null);
    }

    // =========================================================================
    // 8. CHECK-OUT THEO CA ĐANG MỞ
    // =========================================================================
    @Transactional
    public String checkOut(Long staffId, Integer scheduleId, HttpServletRequest servletRequest) {
        if (servletRequest != null) {
            validateLocalWifiAccess(servletRequest);
        }

        cleanupStaleAttendancesAndSchedules(false);

        Attendance attendance = attendanceRepository.findByStaffScheduleId(scheduleId)
                .orElseThrow(() -> new RuntimeException("Lỗi: Bạn chưa Check-in cho ca làm việc này!"));

        if (staffId != null && (attendance.getUser() == null || !attendance.getUser().getId().equals(staffId))) {
            throw new RuntimeException("Lỗi: Ca làm việc này không thuộc về bạn!");
        }

        entityManager.refresh(attendance, LockModeType.PESSIMISTIC_WRITE);
        if (attendance.getCheckOut() != null) {
            StaffSchedule st = attendance.getStaffSchedule();
            if (st != null && "MISSING_CHECKOUT".equalsIgnoreCase(st.getStatus())) {
                throw new RuntimeException("Ca làm đã quá hạn check-out và bị đánh dấu quên check-out (không tính công).");
            }
            throw new RuntimeException("Lỗi: Bạn đã Check-out cho ca làm này trước đó rồi!");
        }

        LocalDateTime checkOutTime = LocalDateTime.now();
        if (!StaffShiftTime.isOpen(attendance, checkOutTime)) {
            throw new RuntimeException("Ca làm đã quá hạn check-out.");
        }
        attendance.setCheckOut(checkOutTime);

        StaffSchedule schedule = attendance.getStaffSchedule();
        double validHours = calculateValidShiftHours(schedule, attendance);

        attendance.setTotalHours(BigDecimal.valueOf(validHours).setScale(2, RoundingMode.HALF_UP));
        Attendance savedAtt = attendanceRepository.save(attendance);

        User staff = savedAtt.getUser();
        String actorName = getUserDisplayName(staff);
        String roleLabel = getRoleDisplayLabel(staff);
        String dateStr = formatDate(schedule != null ? schedule.getWorkDate() : savedAtt.getShiftDate());
        String shiftName = schedule != null ? schedule.getShiftName() : "";
        String timeStr = checkOutTime.format(TIME_FMT);
        String hoursText = String.format(Locale.US, "%.2f giờ", validHours);

        auditLogService.logTwoWay(
                "STAFF_CHECK_OUT",
                "attendances",
                savedAtt.getId() != null ? savedAtt.getId() : scheduleId,
                null,
                roleLabel + " (" + actorName + ") đã Check-out ca " + shiftName + " ngày " + dateStr + " lúc " + timeStr + " (Tính lương: " + hoursText + ")",
                "Bạn đã Check-out ca " + shiftName + " ngày " + dateStr + " lúc " + timeStr + " (Tính lương: " + hoursText + ")",
                null
        );

        return String.format("Check-out ca %s thành công. Tổng thời gian tính lương: %.2f giờ",
                shiftName, validHours);
    }

    @Transactional
    public String checkOut(Long staffId, Integer scheduleId) {
        return checkOut(staffId, scheduleId, null);
    }

    @Transactional
    public String checkOut(Long staffId, HttpServletRequest servletRequest) {
        LocalDateTime now = LocalDateTime.now();
        Attendance open = attendanceRepository.findByUserIdAndCheckOutIsNullAndCheckInIsNotNullOrderByCheckInDesc(staffId)
                .stream().filter(attendance -> attendance.getStaffSchedule() != null && StaffShiftTime.isOpen(attendance, now))
                .findFirst().orElseThrow(() -> new RuntimeException("Bạn không có ca làm việc đang mở."));
        return checkOut(staffId, open.getStaffSchedule().getId(), servletRequest);
    }

    @Transactional
    public String checkOut(Long staffId) {
        return checkOut(staffId, (HttpServletRequest) null);
    }

    // =========================================================================
    // 9. THỐNG KÊ LƯƠNG & CHẤM CÔNG THEO TỪNG THÁNG (KHÔNG GHI LOG)
    // =========================================================================
    @Transactional
    public AttendanceSummaryDTO getAttendanceSummaryByMonth(Long staffId, int year, int month) {
        YearMonth ym = YearMonth.of(year, month);
        return getAttendanceSummary(staffId, ym.atDay(1), ym.atEndOfMonth());
    }

    @Transactional
    public AttendanceSummaryDTO getAttendanceSummary(Long staffId, LocalDate startDate, LocalDate endDate) {
        User user = requireScheduleUser(staffId);
        cleanupStaleAttendancesAndSchedules(false);

        BigDecimal hourlyWage = (user.getHourlyWage() != null && user.getHourlyWage().compareTo(BigDecimal.ZERO) > 0)
                ? user.getHourlyWage()
                : new BigDecimal("25000");

        List<StaffSchedule> monthSchedules = staffScheduleRepository.findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(staffId, startDate, endDate);

        double totalHours = 0.0;
        int onTime = 0;
        int late = 0;
        int earlyLeave = 0;
        int missingCheckout = 0;
        int abandoned = 0;
        int totalShiftsCount = 0;
        int completedShiftsCount = 0;

        LocalDateTime now = LocalDateTime.now();

        for (StaffSchedule schedule : monthSchedules) {
            String status = schedule.getStatus() != null ? schedule.getStatus().toUpperCase() : "";

            if ("PENDING".equals(status) || "CANCELLED".equals(status) || "REJECTED".equals(status) || "REQUEST_OFF".equals(status)) {
                continue;
            }

            totalShiftsCount++;

            if ("NO_SHOW".equals(status)) {
                abandoned++;
                continue;
            }

            if ("MISSING_CHECKOUT".equals(status)) {
                missingCheckout++;
                continue;
            }

            Optional<Attendance> attOpt = attendanceRepository.findByStaffScheduleId(schedule.getId());

            if (attOpt.isPresent()) {
                Attendance att = attOpt.get();
                if (att.getCheckIn() != null && att.getCheckOut() != null) {
                    completedShiftsCount++;
                    double validHours = calculateValidShiftHours(schedule, att);
                    totalHours += validHours;

                    if (schedule.getStartTime() != null && schedule.getEndTime() != null) {
                        LocalDateTime scheduledStart = LocalDateTime.of(schedule.getWorkDate(), schedule.getStartTime());
                        LocalDateTime scheduledEnd = StaffShiftTime.end(schedule);

                        if (att.getCheckIn().isAfter(scheduledStart.plusMinutes(5))) {
                            late++;
                        } else {
                            onTime++;
                        }

                        if (att.getCheckOut().isBefore(scheduledEnd)) {
                            earlyLeave++;
                        }
                    } else {
                        onTime++;
                    }
                } else if (att.getCheckIn() != null && att.getCheckOut() == null) {
                    if (!StaffShiftTime.isOpen(att, now)) missingCheckout++;
                }
            } else if (StaffShiftTime.hasEnded(schedule, now)) {
                abandoned++;
            }
        }

        BigDecimal totalSalary = hourlyWage.multiply(BigDecimal.valueOf(totalHours)).setScale(0, RoundingMode.HALF_UP);

        AttendanceSummaryDTO summary = new AttendanceSummaryDTO();
        summary.setStaffId(staffId);
        summary.setFullName(user.getFullName());
        summary.setYear(startDate.getYear());
        summary.setMonth(startDate.getMonthValue());
        summary.setStartDate(startDate);
        summary.setEndDate(endDate);
        summary.setHourlyWage(hourlyWage);
        summary.setTotalWorkedHours(BigDecimal.valueOf(totalHours).setScale(2, RoundingMode.HALF_UP));
        summary.setCurrentSalary(totalSalary);
        summary.setTotalShifts(totalShiftsCount);
        summary.setCompletedShifts(completedShiftsCount);
        summary.setOnTimeCount(onTime);
        summary.setLateCount(late);
        summary.setEarlyLeaveCount(earlyLeave);
        summary.setMissingCheckoutCount(missingCheckout);
        summary.setNoShowCount(abandoned);

        return summary;
    }

    // =========================================================================
    // HELPER METHODS
    // =========================================================================
    private LocalDate getNextMonday(LocalDate baseDate) {
        return baseDate.with(TemporalAdjusters.next(DayOfWeek.MONDAY));
    }

    private boolean isShiftInFuture(StaffSchedule schedule, LocalDateTime now) {
        if (schedule == null || schedule.getWorkDate() == null) return false;
        if (schedule.getStartTime() == null) {
            return schedule.getWorkDate().isAfter(now.toLocalDate());
        }
        LocalDateTime shiftStart = LocalDateTime.of(schedule.getWorkDate(), schedule.getStartTime());
        return shiftStart.isAfter(now);
    }

    private String truncateText(String value, int maxLength) {
        if (value == null) return null;
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }

    // =========================================================================
    // 10. KIỂM TRA IP WI-FI CỦA QUÁN
    // =========================================================================
    private void validateLocalWifiAccess(HttpServletRequest request) {
        if (!storeNetworkService.allows(request)) {
            throw new IllegalStateException("Vui lòng kết nối Wi-Fi của " + StoreBrand.NAME + " tại quán để thực hiện chấm công!");
        }
    }
}
