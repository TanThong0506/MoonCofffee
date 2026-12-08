package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.ScheduleRequest;
import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.Shift;
import danang_coffee_api.entity.StaffSchedule;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.ShiftRepository;
import danang_coffee_api.repository.StaffScheduleRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.staff.StaffShiftTime;
import danang_coffee_api.service.AuditLogService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.DateTimeException;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.YearMonth;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminScheduleService {
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");
    private static final DateTimeFormatter ATTENDANCE_LIMIT_FMT = DateTimeFormatter.ofPattern("HH:mm:ss dd/MM/yyyy");
    private static final int MANUAL_ATTENDANCE_TOLERANCE_MINUTES = 15;

    // Chỉ các trạng thái duyệt lịch hợp lệ được phép lưu trong bảng staff_schedules
    private static final Set<String> VALID_SCHEDULE_STATUSES = Collections.unmodifiableSet(
            new HashSet<>(Arrays.asList(
                    "PENDING", "APPROVED", "REJECTED", "CANCELLED", "REQUEST_OFF", "REQUEST_SWAP"
            ))
    );

    private final StaffScheduleRepository scheduleRepository;
    private final AttendanceRepository attendanceRepository;
    private final UserRepository userRepository;
    private final ShiftRepository shiftRepository;
    private final EntityManager entityManager;
    private final AuditLogService auditLogService;

    private User resolveActor(Long explicitAdminId) {
        if (explicitAdminId != null) {
            Optional<User> byId = userRepository.findById(explicitAdminId);
            if (byId.isPresent()) {
                return byId.get();
            }
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }

    private String getUserDisplayName(User user) {
        if (user == null) return "Quản trị viên";
        if (user.getFullName() != null && !user.getFullName().trim().isEmpty()) {
            return user.getFullName().trim();
        }
        if (user.getUsername() != null && !user.getUsername().trim().isEmpty()) {
            return user.getUsername().trim();
        }
        return user.getEmail() != null ? user.getEmail() : "Quản trị viên";
    }

    private String getRoleDisplayLabel(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) {
            return "Quản trị viên";
        }
        return switch (user.getRole().getRoleName().trim().toUpperCase()) {
            case "ADMIN" -> "Admin";
            case "OWNER" -> "Chủ quán";
            case "MANAGER" -> "Quản lý";
            case "CASHIER" -> "Thu ngân";
            case "BARISTA" -> "Pha chế";
            case "WAITER" -> "Phục vụ";
            default -> "Nhân viên";
        };
    }

    private String formatDate(LocalDate date) {
        return date != null ? date.format(DATE_FMT) : "";
    }

    // =========================================================================
    // 1. LẤY DANH SÁCH CA CHUẨN & NHÂN VIÊN ĐỂ XẾP CA (KHÔNG GHI LOG)
    // =========================================================================
    @Transactional(readOnly = true)
    public List<Shift> getAvailableShifts() {
        return shiftRepository.findAll();
    }

    @Transactional(readOnly = true)
    public List<Map<String, Object>> getAvailableStaff() {
        return userRepository.findAll().stream()
                .filter(u -> u.getRole() != null && (u.getIsActive() == null || Boolean.TRUE.equals(u.getIsActive())))
                .filter(u -> {
                    String role = u.getRole().getRoleName().trim().toUpperCase();
                    return role.contains("WAITER")
                            || role.contains("BARISTA")
                            || role.contains("CASHIER")
                            || role.contains("STAFF");
                })
                .collect(Collectors.toMap(User::getId, u -> u, (existing, replacement) -> existing))
                .values().stream()
                .sorted(Comparator.comparing(User::getFullName, Comparator.nullsLast(String::compareToIgnoreCase)))
                .map(u -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("userId", u.getId());
                    map.put("fullName", u.getFullName());
                    map.put("roleId", u.getRole().getId());
                    map.put("roleName", u.getRole().getRoleName());
                    map.put("hourlyWage", u.getHourlyWage() != null ? u.getHourlyWage() : new BigDecimal("25000"));
                    map.put("avatar", u.getAvatar());
                    return map;
                })
                .collect(Collectors.toList());
    }

    // =========================================================================
    // 2. XEM TOÀN BỘ LỊCH LÀM VIỆC & CHẤM CÔNG THEO TUẦN / KHOẢNG NGÀY (KHÔNG GHI LOG)
    // =========================================================================
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getWeeklySchedules(LocalDate startDate, LocalDate endDate, Long userId) {
        List<StaffSchedule> schedules;
        List<Attendance> attendances;

        if (userId != null) {
            schedules = scheduleRepository.findByUserIdAndWorkDateBetween(userId, startDate, endDate);
            attendances = attendanceRepository.findByUserIdAndShiftDateBetween(userId, startDate, endDate);
        } else {
            schedules = scheduleRepository.findByWorkDateBetweenOrderByWorkDateAsc(startDate, endDate);
            attendances = attendanceRepository.findByShiftDateBetween(startDate, endDate);
        }

        List<StaffSchedule> distinctSchedules = schedules.stream()
                .collect(Collectors.toMap(StaffSchedule::getId, s -> s, (existing, replacement) -> existing, LinkedHashMap::new))
                .values().stream()
                .sorted(Comparator.comparing(StaffSchedule::getWorkDate)
                        .thenComparing(StaffSchedule::getStartTime, Comparator.nullsLast(Comparator.naturalOrder())))
                .collect(Collectors.toList());

        LocalDateTime now = LocalDateTime.now();

        return distinctSchedules.stream().map(s -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", s.getId());
            map.put("scheduleId", s.getId());
            map.put("shiftName", s.getShiftName());
            map.put("workDate", s.getWorkDate());
            map.put("startTime", s.getStartTime());
            map.put("endTime", s.getEndTime());
            map.put("status", normalizeScheduleStatus(s.getStatus()));
            map.put("reason", s.getReason());
            map.put("targetUserId", s.getTargetUserId());

            if (s.getTargetUserId() != null) {
                userRepository.findById(s.getTargetUserId())
                        .ifPresent(target -> map.put("targetUserName", target.getFullName()));
            }

            if (s.getApprovedBy() != null) {
                map.put("approvedById", s.getApprovedBy().getId());
                map.put("approvedByName", s.getApprovedBy().getFullName());
            }

            if (s.getUser() != null) {
                map.put("userId", s.getUser().getId());
                map.put("staffName", s.getUser().getFullName());
                map.put("fullName", s.getUser().getFullName());
                map.put("avatar", s.getUser().getAvatar());
                map.put("roleName", s.getUser().getRole() != null ? s.getUser().getRole().getRoleName() : "STAFF");

                Attendance att = findAttendanceForSchedule(s, attendances);
                String[] derived = deriveAttendanceStatus(s, att, now);
                map.put("attendanceStatus", derived[0]);
                map.put("attendanceStatusLabel", derived[1]);
                map.put("checkInStatus", derived[1]);

                if (att != null && att.getCheckIn() != null) {
                    map.put("attendanceId", att.getId());
                    map.put("checkInTime", att.getCheckIn());
                    boolean missing = "MISSING_CHECKOUT".equals(derived[0]);
                    map.put("checkOutTime", missing ? null : att.getCheckOut());
                    map.put("note", att.getNote());

                    double validHours = missing ? 0 : calculateValidShiftHours(s, att);
                    map.put("totalHours", BigDecimal.valueOf(validHours).setScale(2, RoundingMode.HALF_UP));
                } else {
                    map.put("attendanceId", null);
                    map.put("checkInTime", null);
                    map.put("checkOutTime", null);
                    map.put("note", null);
                    map.put("totalHours", BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
                }
            }
            return map;
        }).collect(Collectors.toList());
    }

    // =========================================================================
    // 3. ADMIN XẾP CA / ĐĂNG KÝ CA CHO NHÂN VIÊN
    // =========================================================================
    @Transactional
    public StaffSchedule assignShift(ScheduleRequest request) {
        if (request.getUserId() == null || request.getWorkDate() == null || request.getShiftName() == null) {
            throw new RuntimeException("Vui lòng chọn đầy đủ nhân viên, ngày làm và khung ca!");
        }

        Shift shiftTemplate = shiftRepository.findByName(request.getShiftName())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm '" + request.getShiftName() + "'!"));

        User staff = userRepository.findById(request.getUserId())
                .orElseThrow(() -> new RuntimeException("Không tìm thấy nhân viên!"));

        long activeStaffCount = countActiveSchedulesOnSlot(request.getWorkDate(), shiftTemplate.getName(), null);
        if (shiftTemplate.getMaxCapacity() != null && shiftTemplate.getMaxCapacity() > 0 && activeStaffCount >= shiftTemplate.getMaxCapacity()) {
            throw new RuntimeException("Ca " + shiftTemplate.getName() + " ngày " + request.getWorkDate() + " đã đủ số người!");
        }

        LocalTime newStart = request.getStartTime() != null ? request.getStartTime() : shiftTemplate.getStartTime();
        LocalTime newEnd = request.getEndTime() != null ? request.getEndTime() : shiftTemplate.getEndTime();
        requireFreeSchedule(staff.getId(), request.getWorkDate(), shiftTemplate.getName(), newStart, newEnd, null, false);

        String requestedStatus = (request.getStatus() != null && !request.getStatus().isBlank())
                ? request.getStatus().trim().toUpperCase()
                : "APPROVED";
        if (!VALID_SCHEDULE_STATUSES.contains(requestedStatus)) {
            throw new IllegalArgumentException("Trạng thái lịch làm không hợp lệ: " + requestedStatus);
        }

        User actor = resolveActor(request.getAdminId());

        StaffSchedule schedule = new StaffSchedule();
        schedule.setUser(staff);
        schedule.setShiftName(shiftTemplate.getName());
        schedule.setWorkDate(request.getWorkDate());
        schedule.setStartTime(newStart);
        schedule.setEndTime(newEnd);
        schedule.setStatus(requestedStatus);

        if (request.getReason() != null && !request.getReason().isBlank()) {
            schedule.setReason(truncateText(request.getReason().trim(), 255));
        }

        if (actor != null) {
            schedule.setApprovedBy(actor);
        }

        StaffSchedule saved = scheduleRepository.save(schedule);

        boolean isSelf = (actor != null && actor.getId().equals(staff.getId()));
        Long recipientId = isSelf ? null : staff.getId();

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String staffName = getUserDisplayName(staff);
        String dateStr = formatDate(saved.getWorkDate());
        String shiftLabel = saved.getShiftName();

        String actorMessage = isSelf
                ? "Bạn đã đăng ký lịch làm ngày " + dateStr + " (" + shiftLabel + ")"
                : "Bạn đã xếp lịch làm ngày " + dateStr + " (" + shiftLabel + ") cho " + staffName;

        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + actorName + ") đã xếp lịch làm ngày " + dateStr + " (" + shiftLabel + ") cho bạn";

        String systemDescription = isSelf
                ? roleLabel + " (" + actorName + ") đã đăng ký lịch làm ngày " + dateStr + " (" + shiftLabel + ")"
                : roleLabel + " (" + actorName + ") đã xếp lịch làm ngày " + dateStr + " (" + shiftLabel + ") cho " + staffName;

        auditLogService.logTwoWay(
                "ASSIGN_SCHEDULE",
                "staff_schedules",
                saved.getId(),
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );

        return saved;
    }

    // =========================================================================
    // 4. DUYỆT / TỪ CHỐI LỊCH ĐĂNG KÝ (CHỈ DÙNG CHO TRẠNG THÁI DUYỆT LỊCH)
    // =========================================================================
    @Transactional
    public void updateStatus(Integer scheduleId, String status, Long adminId) {
        StaffSchedule schedule = scheduleRepository.findById(scheduleId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm"));

        String upperStatus = status.trim().toUpperCase();
        if (!VALID_SCHEDULE_STATUSES.contains(upperStatus)) {
            throw new IllegalArgumentException("Không thể gán thủ công trạng thái '" + upperStatus + "'. Trạng thái chấm công được suy ra tự động từ giờ vào/ra!");
        }

        String currentStatus = normalizeScheduleStatus(schedule.getStatus());

        if ("REQUEST_OFF".equals(currentStatus)) {
            if ("APPROVED".equals(upperStatus)) {
                approveShiftRequest(scheduleId, "LEAVE", adminId);
            } else {
                rejectShiftRequest(scheduleId, adminId, null);
            }
            return;
        }
        if ("REQUEST_SWAP".equals(currentStatus)) {
            throw new RuntimeException("Yêu cầu đổi ca này đang chờ đồng nghiệp được mời tự xác nhận, quản trị viên không cần duyệt!");
        }

        if ("APPROVED".equals(upperStatus)) {
            requireFreeSchedule(schedule.getUser().getId(), schedule.getWorkDate(), schedule.getShiftName(),
                    schedule.getStartTime(), schedule.getEndTime(), scheduleId, true);
            Shift shiftTemplate = shiftRepository.findByName(schedule.getShiftName()).orElse(null);
            if (shiftTemplate != null && shiftTemplate.getMaxCapacity() != null && shiftTemplate.getMaxCapacity() > 0) {
                long approvedCount = countApprovedSchedulesOnSlot(schedule.getWorkDate(), schedule.getShiftName(), schedule.getId());
                if (approvedCount >= shiftTemplate.getMaxCapacity()) {
                    throw new RuntimeException("Ca " + schedule.getShiftName() + " ngày " + schedule.getWorkDate()
                            + " đã đủ nhân sự được duyệt (" + shiftTemplate.getMaxCapacity() + " người)!");
                }
            }
        }

        User actor = resolveActor(adminId);
        if (actor != null) {
            schedule.setApprovedBy(actor);
        }

        schedule.setStatus(upperStatus);
        scheduleRepository.save(schedule);

        User staff = schedule.getUser();
        boolean isSelf = (staff == null || (actor != null && actor.getId().equals(staff.getId())));
        Long recipientId = isSelf ? null : staff.getId();

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String staffName = staff != null ? getUserDisplayName(staff) : "nhân viên";
        String dateStr = formatDate(schedule.getWorkDate());
        String shiftLabel = schedule.getShiftName();

        String actionCode;
        String actionVerb;
        if ("APPROVED".equals(upperStatus)) {
            actionCode = "APPROVE_SCHEDULE";
            actionVerb = "duyệt";
        } else if ("REJECTED".equals(upperStatus)) {
            actionCode = "REJECT_SCHEDULE";
            actionVerb = "từ chối";
        } else if ("CANCELLED".equals(upperStatus)) {
            actionCode = "CANCEL_SCHEDULE";
            actionVerb = "hủy";
        } else {
            actionCode = "UPDATE_SCHEDULE";
            actionVerb = "cập nhật trạng thái (" + upperStatus + ")";
        }

        String actorMessage = isSelf
                ? "Bạn đã " + actionVerb + " lịch làm ngày " + dateStr + " (" + shiftLabel + ")"
                : "Bạn đã " + actionVerb + " lịch làm ngày " + dateStr + " (" + shiftLabel + ") của " + staffName;

        String recipientMessage = isSelf
                ? null
                : "Lịch làm ngày " + dateStr + " (" + shiftLabel + ") của bạn đã được " + roleLabel + " (" + actorName + ") " + actionVerb;

        String systemDescription = isSelf
                ? roleLabel + " (" + actorName + ") đã " + actionVerb + " lịch làm ngày " + dateStr + " (" + shiftLabel + ")"
                : roleLabel + " (" + actorName + ") đã " + actionVerb + " lịch làm ngày " + dateStr + " (" + shiftLabel + ") của " + staffName;

        auditLogService.logTwoWay(
                actionCode,
                "staff_schedules",
                schedule.getId(),
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );
    }

    // =========================================================================
    // 5. SỬA / XÓA THÔNG TIN XẾP CA (KHÔNG ĐỔI TAY TRẠNG THÁI CHẤM CÔNG)
    // =========================================================================
    @Transactional
    public StaffSchedule updateSchedule(Integer id, ScheduleRequest request) {
        StaffSchedule schedule = scheduleRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm"));

        Long targetUserId = request.getUserId() != null ? request.getUserId() : schedule.getUser().getId();
        LocalDate previousDate = schedule.getWorkDate();
        LocalDate targetDate = request.getWorkDate() != null ? request.getWorkDate() : previousDate;
        String targetShiftName = (request.getShiftName() != null && !request.getShiftName().isBlank())
                ? request.getShiftName()
                : schedule.getShiftName();

        Shift shiftTemplate = shiftRepository.findByName(targetShiftName)
                .orElseThrow(() -> new RuntimeException("Ca làm '" + targetShiftName + "' không tồn tại!"));

        boolean slotChanged = !targetShiftName.equalsIgnoreCase(schedule.getShiftName())
                || !targetDate.equals(schedule.getWorkDate());

        if (slotChanged) {
            long currentStaffCount = countActiveSchedulesOnSlot(targetDate, shiftTemplate.getName(), schedule.getId());
            if (shiftTemplate.getMaxCapacity() != null && shiftTemplate.getMaxCapacity() > 0 && currentStaffCount >= shiftTemplate.getMaxCapacity()) {
                throw new RuntimeException("Ca " + shiftTemplate.getName() + " ngày " + targetDate + " đã đủ số người.");
            }
        }

        if (!targetUserId.equals(schedule.getUser().getId())) {
            User newUser = userRepository.findById(targetUserId)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy nhân viên được chọn!"));
            schedule.setUser(newUser);
        }

        LocalTime newStart = request.getStartTime() != null ? request.getStartTime() : shiftTemplate.getStartTime();
        LocalTime newEnd = request.getEndTime() != null ? request.getEndTime() : shiftTemplate.getEndTime();
        requireFreeSchedule(targetUserId, targetDate, shiftTemplate.getName(), newStart, newEnd, schedule.getId(), false);

        User actor = resolveActor(request.getAdminId());

        schedule.setShiftName(shiftTemplate.getName());
        schedule.setWorkDate(targetDate);
        schedule.setStartTime(newStart);
        schedule.setEndTime(newEnd);
        schedule.setStatus(normalizeScheduleStatus(schedule.getStatus()));

        if (request.getReason() != null) {
            schedule.setReason(truncateText(request.getReason().trim(), 255));
        }
        if (actor != null) {
            schedule.setApprovedBy(actor);
        }

        StaffSchedule saved = scheduleRepository.save(schedule);

        // Đồng bộ lại thông tin Attendance nếu ca này đã có dữ liệu chấm công
        findAttendanceByScheduleId(saved.getId()).ifPresent(att -> {
            long daysMoved = ChronoUnit.DAYS.between(previousDate, saved.getWorkDate());
            att.setUser(saved.getUser());
            att.setShiftDate(saved.getWorkDate());
            if (att.getCheckIn() != null) {
                att.setCheckIn(att.getCheckIn().plusDays(daysMoved));
            }
            if (att.getCheckOut() != null) {
                att.setCheckOut(att.getCheckOut().plusDays(daysMoved));
            }
            att.setTotalHours(BigDecimal.valueOf(calculateValidShiftHours(saved, att)).setScale(2, RoundingMode.HALF_UP));
            attendanceRepository.save(att);
        });

        User staff = saved.getUser();
        boolean isSelf = (staff == null || (actor != null && actor.getId().equals(staff.getId())));
        Long recipientId = isSelf ? null : staff.getId();

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String staffName = staff != null ? getUserDisplayName(staff) : "nhân viên";
        String dateStr = formatDate(saved.getWorkDate());
        String shiftLabel = saved.getShiftName();

        String actorMessage = isSelf
                ? "Bạn đã cập nhật lịch làm ngày " + dateStr + " (" + shiftLabel + ")"
                : "Bạn đã cập nhật lịch làm ngày " + dateStr + " (" + shiftLabel + ") của " + staffName;

        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + actorName + ") đã cập nhật lịch làm ngày " + dateStr + " (" + shiftLabel + ") của bạn";

        String systemDescription = isSelf
                ? roleLabel + " (" + actorName + ") đã cập nhật lịch làm ngày " + dateStr + " (" + shiftLabel + ")"
                : roleLabel + " (" + actorName + ") đã cập nhật lịch làm ngày " + dateStr + " (" + shiftLabel + ") của " + staffName;

        auditLogService.logTwoWay(
                "UPDATE_SCHEDULE",
                "staff_schedules",
                saved.getId(),
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );

        return saved;
    }

    @Transactional
    public void deleteSchedule(Integer id) {
        User actor = resolveActor(null);
        StaffSchedule schedule = scheduleRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm cần xóa!"));

        User staff = schedule.getUser();
        LocalDate workDate = schedule.getWorkDate();
        String shiftLabel = schedule.getShiftName();

        findAttendanceByScheduleId(id).ifPresent(attendanceRepository::delete);
        scheduleRepository.delete(schedule);

        boolean isSelf = (staff == null || (actor != null && actor.getId().equals(staff.getId())));
        Long recipientId = isSelf ? null : staff.getId();

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String staffName = staff != null ? getUserDisplayName(staff) : "nhân viên";
        String dateStr = formatDate(workDate);

        String actorMessage = isSelf
                ? "Bạn đã xóa lịch làm ngày " + dateStr + " (" + shiftLabel + ")"
                : "Bạn đã xóa lịch làm ngày " + dateStr + " (" + shiftLabel + ") của " + staffName;

        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + actorName + ") đã xóa lịch làm ngày " + dateStr + " (" + shiftLabel + ") của bạn";

        String systemDescription = isSelf
                ? roleLabel + " (" + actorName + ") đã xóa lịch làm ngày " + dateStr + " (" + shiftLabel + ")"
                : roleLabel + " (" + actorName + ") đã xóa lịch làm ngày " + dateStr + " (" + shiftLabel + ") của " + staffName;

        auditLogService.logTwoWay(
                "DELETE_SCHEDULE",
                "staff_schedules",
                id,
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );
    }

    // =========================================================================
    // 6. DANH SÁCH NHÂN VIÊN ĐANG TRONG CA HÔM NAY (KHÔNG GHI LOG)
    // =========================================================================
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getCurrentlyActiveStaff() {
        LocalDateTime now = LocalDateTime.now();
        List<Attendance> activeAttendances = attendanceRepository.findByCheckOutIsNullAndCheckInIsNotNull();

        return activeAttendances.stream()
                .filter(a -> a.getUser() != null && StaffShiftTime.isOpen(a, now))
                .filter(a -> {
                    StaffSchedule sc = a.getStaffSchedule();
                    if (sc == null) return true;
                    String st = normalizeScheduleStatus(sc.getStatus());
                    return !"CANCELLED".equals(st) && !"REJECTED".equals(st);
                })
                .collect(Collectors.toMap(a -> a.getUser().getId(), a -> a, (existing, replacement) -> existing))
                .values().stream()
                .map(a -> {
                    Map<String, Object> map = new HashMap<>();
                    map.put("attendanceId", a.getId());
                    map.put("scheduleId", a.getStaffSchedule() != null ? a.getStaffSchedule().getId() : null);
                    map.put("shiftName", a.getStaffSchedule() != null ? a.getStaffSchedule().getShiftName() : null);
                    map.put("checkInTime", a.getCheckIn());
                    map.put("userId", a.getUser().getId());
                    map.put("staffName", a.getUser().getFullName());
                    map.put("role", a.getUser().getRole() != null ? a.getUser().getRole().getRoleName() : "NHÂN VIÊN");
                    return map;
                }).collect(Collectors.toList());
    }

    // =========================================================================
    // 7. TÍNH LƯƠNG & THỐNG KÊ CHẤM CÔNG (KHÔNG GHI LOG)
    // =========================================================================
    @Transactional(readOnly = true)
    public Map<String, Object> calculateCurrentSalary(Long userId, Integer month, Integer year) {
        int resolvedMonth = month != null ? month : LocalDate.now().getMonthValue();
        int resolvedYear = year != null ? year : LocalDate.now().getYear();

        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy nhân viên!"));

        YearMonth ym = YearMonth.of(resolvedYear, resolvedMonth);
        LocalDate startDate = ym.atDay(1);
        LocalDate endDate = ym.atEndOfMonth();

        BigDecimal hourlyWage = (user.getHourlyWage() != null && user.getHourlyWage().compareTo(BigDecimal.ZERO) > 0)
                ? user.getHourlyWage()
                : new BigDecimal("25000");

        List<StaffSchedule> monthSchedules = scheduleRepository.findByUserIdAndWorkDateBetween(userId, startDate, endDate);
        List<Attendance> monthAttendances = attendanceRepository.findByUserIdAndShiftDateBetween(userId, startDate, endDate);

        double totalHours = 0.0;
        int onTime = 0;
        int late = 0;
        int earlyLeave = 0;
        int unrecorded = 0;
        int abandoned = 0;
        int totalShiftsCount = 0;
        int completedShiftsCount = 0;

        LocalDateTime now = LocalDateTime.now();

        for (StaffSchedule schedule : monthSchedules) {
            String status = normalizeScheduleStatus(schedule.getStatus());

            if ("PENDING".equals(status) || "CANCELLED".equals(status) || "REJECTED".equals(status) || "REQUEST_OFF".equals(status)) {
                continue;
            }

            totalShiftsCount++;

            Attendance att = findAttendanceForSchedule(schedule, monthAttendances);
            String[] derived = deriveAttendanceStatus(schedule, att, now);
            String code = derived[0];

            if ("NO_SHOW".equals(code)) {
                abandoned++;
            } else if ("UNRECORDED".equals(code) || "MISSING_CHECKOUT".equals(code)) {
                unrecorded++;
            } else if ("ON_TIME".equals(code)) {
                completedShiftsCount++;
                onTime++;
                totalHours += calculateValidShiftHours(schedule, att);
            } else if ("LATE_IN".equals(code)) {
                completedShiftsCount++;
                late++;
                totalHours += calculateValidShiftHours(schedule, att);
            } else if ("EARLY_OUT".equals(code)) {
                completedShiftsCount++;
                onTime++;
                earlyLeave++;
                totalHours += calculateValidShiftHours(schedule, att);
            } else if ("LATE_IN_EARLY_OUT".equals(code)) {
                completedShiftsCount++;
                late++;
                earlyLeave++;
                totalHours += calculateValidShiftHours(schedule, att);
            }
        }

        BigDecimal totalWorkedHoursBD = BigDecimal.valueOf(totalHours).setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalSalary = hourlyWage.multiply(BigDecimal.valueOf(totalHours)).setScale(0, RoundingMode.HALF_UP);

        Map<String, Object> result = new HashMap<>();
        result.put("userId", user.getId());
        result.put("staffId", user.getId());
        result.put("fullName", user.getFullName());
        result.put("roleName", user.getRole() != null ? user.getRole().getRoleName() : "STAFF");
        result.put("month", resolvedMonth);
        result.put("year", resolvedYear);
        result.put("period", "Tháng " + resolvedMonth + "/" + resolvedYear);
        result.put("hourlyWage", hourlyWage);
        result.put("totalHours", totalWorkedHoursBD);
        result.put("totalWorkedHours", totalWorkedHoursBD);
        result.put("currentSalary", totalSalary);

        result.put("totalShifts", totalShiftsCount);
        result.put("completedShifts", completedShiftsCount);
        result.put("onTimeCount", onTime);
        result.put("lateCount", late);
        result.put("earlyLeaveCount", earlyLeave);
        result.put("unrecordedCount", unrecorded);
        result.put("missingCheckoutCount", unrecorded);
        result.put("noShowCount", abandoned);

        Map<String, Object> stats = new HashMap<>();
        stats.put("totalShifts", totalShiftsCount);
        stats.put("completedShifts", completedShiftsCount);
        stats.put("onTime", onTime);
        stats.put("late", late);
        stats.put("earlyLeave", earlyLeave);
        stats.put("unrecorded", unrecorded);
        stats.put("missingCheckout", unrecorded);
        stats.put("abandoned", abandoned);
        result.put("stats", stats);

        return result;
    }

    // =========================================================================
    // 8. ADMIN THÊM / SỬA / XÓA GIỜ CHẤM CÔNG (BẮT BUỘC CHECK-IN TRƯỚC CHECK-OUT)
    // =========================================================================
    @Transactional
    public void updateManualAttendance(Integer scheduleId, String checkInStr, String checkOutStr, String note) {
        User actor = resolveActor(null);
        StaffSchedule schedule = scheduleRepository.findById(scheduleId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm"));

        User staff = schedule.getUser();
        String dateStr = formatDate(schedule.getWorkDate());
        String shiftLabel = schedule.getShiftName();

        Attendance att = findAttendanceByScheduleId(scheduleId)
                .orElseGet(() -> attendanceRepository.findFirstByUserIdAndShiftDateAndStaffScheduleIsNullOrderByIdDesc(
                                schedule.getUser().getId(), schedule.getWorkDate())
                        .orElse(null));

        boolean isCheckInEmpty = (checkInStr == null || checkInStr.trim().isEmpty() || "null".equalsIgnoreCase(checkInStr.trim()));
        boolean isCheckOutEmpty = (checkOutStr == null || checkOutStr.trim().isEmpty() || "null".equalsIgnoreCase(checkOutStr.trim()));

        boolean isSelf = (staff == null || (actor != null && actor.getId().equals(staff.getId())));
        Long recipientId = isSelf ? null : staff.getId();
        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String staffName = staff != null ? getUserDisplayName(staff) : "nhân viên";

        // Xóa trống cả 2 -> Xóa bản ghi chấm công
        if (isCheckInEmpty && isCheckOutEmpty) {
            Integer deletedAttId = (att != null && att.getId() != null) ? att.getId() : scheduleId;
            if (att != null && att.getId() != null) {
                attendanceRepository.delete(att);
            }
            schedule.setStatus(normalizeScheduleStatus(schedule.getStatus()));
            scheduleRepository.save(schedule);

            String actorMessage = isSelf
                    ? "Bạn đã xóa dữ liệu chấm công ngày " + dateStr + " (" + shiftLabel + ")"
                    : "Bạn đã xóa dữ liệu chấm công ngày " + dateStr + " (" + shiftLabel + ") của " + staffName;

            String recipientMessage = isSelf
                    ? null
                    : roleLabel + " (" + actorName + ") đã xóa dữ liệu chấm công ngày " + dateStr + " (" + shiftLabel + ") của bạn";

            String systemDescription = isSelf
                    ? roleLabel + " (" + actorName + ") đã xóa dữ liệu chấm công ngày " + dateStr + " (" + shiftLabel + ")"
                    : roleLabel + " (" + actorName + ") đã xóa dữ liệu chấm công ngày " + dateStr + " (" + shiftLabel + ") của " + staffName;

            auditLogService.logTwoWay(
                    "DELETE_ATTENDANCE",
                    "attendances",
                    deletedAttId,
                    recipientId,
                    systemDescription,
                    actorMessage,
                    recipientMessage
            );
            return;
        }

        // Bắt buộc phải có Check-in trước khi có Check-out
        if (isCheckInEmpty) {
            throw new IllegalArgumentException("Bắt buộc phải nhập Giờ Vào (Check-in) trước khi nhập Giờ Ra (Check-out)!");
        }

        if (schedule.getWorkDate() == null || schedule.getStartTime() == null || schedule.getEndTime() == null) {
            throw new IllegalArgumentException("Ca làm chưa có đầy đủ ngày và khung giờ.");
        }
        LocalDateTime scheduledStart = LocalDateTime.of(schedule.getWorkDate(), schedule.getStartTime());
        LocalDateTime checkInDateTime = parseManualAttendanceTime(checkInStr, scheduledStart, "Giờ vào", "bắt đầu");
        LocalDateTime checkOutDateTime = isCheckOutEmpty ? null
                : parseManualAttendanceTime(checkOutStr, StaffShiftTime.end(schedule), "Giờ ra", "kết thúc");
        if (checkOutDateTime != null && !checkOutDateTime.isAfter(checkInDateTime)) {
            throw new IllegalArgumentException("Giờ ra phải sau giờ vào.");
        }

        if (att == null) {
            att = new Attendance();
        }
        att.setUser(schedule.getUser());
        att.setStaffSchedule(schedule);
        att.setShiftDate(schedule.getWorkDate());

        att.setCheckIn(checkInDateTime);
        att.setCheckOut(checkOutDateTime);

        String timeRangeText;
        if (checkOutDateTime != null) {
            double validHours = calculateValidShiftHours(schedule, att);
            att.setTotalHours(BigDecimal.valueOf(validHours).setScale(2, RoundingMode.HALF_UP));
            timeRangeText = checkInDateTime.format(TIME_FMT) + " - " + checkOutDateTime.format(TIME_FMT);
        } else {
            att.setTotalHours(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP));
            timeRangeText = "Vào: " + checkInDateTime.format(TIME_FMT);
        }

        if (note != null && !note.trim().isEmpty()) {
            att.setNote(truncateText(note.trim(), 255));
        } else if (att.getNote() == null || att.getNote().isBlank()) {
            att.setNote("Admin cập nhật chấm công");
        }

        Attendance savedAtt = attendanceRepository.save(att);

        schedule.setStatus(normalizeScheduleStatus(schedule.getStatus()));
        scheduleRepository.save(schedule);

        String actorMessage = isSelf
                ? "Bạn đã cập nhật chấm công ngày " + dateStr + " (" + shiftLabel + ": " + timeRangeText + ")"
                : "Bạn đã cập nhật chấm công ngày " + dateStr + " (" + shiftLabel + ": " + timeRangeText + ") của " + staffName;

        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + actorName + ") đã cập nhật chấm công ngày " + dateStr + " (" + shiftLabel + ": " + timeRangeText + ") của bạn";

        String systemDescription = isSelf
                ? roleLabel + " (" + actorName + ") đã cập nhật chấm công ngày " + dateStr + " (" + shiftLabel + ": " + timeRangeText + ")"
                : roleLabel + " (" + actorName + ") đã cập nhật chấm công ngày " + dateStr + " (" + shiftLabel + ": " + timeRangeText + ") của " + staffName;

        auditLogService.logTwoWay(
                "UPDATE_ATTENDANCE",
                "attendances",
                savedAtt.getId() != null ? savedAtt.getId() : scheduleId,
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );
    }

    @Transactional
    public void updateManualAttendance(Integer scheduleId, String checkInStr, String checkOutStr) {
        updateManualAttendance(scheduleId, checkInStr, checkOutStr, null);
    }

    @Transactional
    public void deleteManualAttendance(Integer scheduleId) {
        updateManualAttendance(scheduleId, null, null, null);
    }

    // =========================================================================
    // 9. XEM & DUYỆT / TỪ CHỐI ĐƠN XIN NGHỈ (REQUEST_OFF)
    // (Yêu cầu đổi ca 1-1 do nhân viên được mời tự xác nhận, Chủ quán theo dõi qua chuông)
    // =========================================================================
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getPendingShiftRequests() {
        List<StaffSchedule> requests = entityManager.createQuery(
                "SELECT s FROM StaffSchedule s WHERE s.status IN ('REQUEST_OFF', 'LEAVE_REQUESTED') ORDER BY s.workDate ASC",
                StaffSchedule.class
        ).getResultList();

        List<StaffSchedule> distinctRequests = requests.stream()
                .collect(Collectors.toMap(StaffSchedule::getId, s -> s, (existing, replacement) -> existing, LinkedHashMap::new))
                .values().stream().collect(Collectors.toList());

        return distinctRequests.stream().map(s -> {
            Map<String, Object> map = new HashMap<>();
            map.put("id", s.getId());
            map.put("scheduleId", s.getId());
            map.put("shiftName", s.getShiftName());
            map.put("workDate", s.getWorkDate());
            map.put("startTime", s.getStartTime());
            map.put("endTime", s.getEndTime());
            map.put("status", s.getStatus());
            map.put("reason", s.getReason());
            map.put("requestType", "LEAVE");

            if (s.getUser() != null) {
                map.put("userId", s.getUser().getId());
                map.put("staffName", s.getUser().getFullName());
                map.put("roleName", s.getUser().getRole() != null ? s.getUser().getRole().getRoleName() : "STAFF");
            }

            return map;
        }).collect(Collectors.toList());
    }

    @Transactional
    public void approveShiftRequest(Integer scheduleId, String requestType, Long adminId) {
        StaffSchedule schedule = scheduleRepository.findById(scheduleId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm"));

        String resolvedType = requestType;
        if (resolvedType == null || resolvedType.isBlank()) {
            resolvedType = (schedule.getStatus() != null && schedule.getStatus().contains("SWAP")) ? "SWAP" : "LEAVE";
        }

        if ("SWAP".equalsIgnoreCase(resolvedType)
                || (schedule.getStatus() != null && schedule.getStatus().toUpperCase().contains("SWAP"))) {
            throw new RuntimeException("Yêu cầu đổi ca do đồng nghiệp được mời tự xác nhận trực tiếp, quản trị viên không cần duyệt!");
        }

        User admin = resolveActor(adminId);
        User requester = schedule.getUser();
        String dateStr = formatDate(schedule.getWorkDate());
        String shiftLabel = schedule.getShiftName();

        if ("LEAVE".equalsIgnoreCase(resolvedType)) {
            schedule.setStatus("CANCELLED");
            schedule.setTargetUserId(null);
            if (admin != null) {
                schedule.setApprovedBy(admin);
            }
            scheduleRepository.save(schedule);

            boolean isSelf = (requester == null || (admin != null && admin.getId().equals(requester.getId())));
            Long recipientId = isSelf ? null : requester.getId();
            String actorName = getUserDisplayName(admin);
            String roleLabel = getRoleDisplayLabel(admin);
            String requesterName = requester != null ? getUserDisplayName(requester) : "nhân viên";

            String actorMessage = isSelf
                    ? "Bạn đã duyệt đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ")"
                    : "Bạn đã duyệt đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ") của " + requesterName;

            String recipientMessage = isSelf
                    ? null
                    : "Đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ") của bạn đã được " + roleLabel + " (" + actorName + ") duyệt";

            String systemDescription = isSelf
                    ? roleLabel + " (" + actorName + ") đã duyệt đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ")"
                    : roleLabel + " (" + actorName + ") đã duyệt đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ") của " + requesterName;

            auditLogService.logTwoWay(
                    "APPROVE_LEAVE_REQUEST",
                    "staff_schedules",
                    schedule.getId(),
                    recipientId,
                    systemDescription,
                    actorMessage,
                    recipientMessage
            );
            return;
        }

        throw new RuntimeException("Loại yêu cầu không hợp lệ!");
    }

    @Transactional
    public void approveShiftRequest(Integer scheduleId, String requestType) {
        approveShiftRequest(scheduleId, requestType, null);
    }

    @Transactional
    public void rejectShiftRequest(Integer scheduleId, Long adminId, String rejectNote) {
        StaffSchedule schedule = scheduleRepository.findById(scheduleId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm"));

        String st = schedule.getStatus() != null ? schedule.getStatus().toUpperCase() : "";
        if (st.contains("SWAP")) {
            throw new RuntimeException("Yêu cầu đổi ca do đồng nghiệp được mời tự xác nhận trực tiếp, quản trị viên không cần duyệt!");
        }
        if (!st.contains("REQUEST") && !st.contains("LEAVE")) {
            throw new RuntimeException("Ca này không nằm trong trạng thái chờ duyệt xin nghỉ!");
        }

        User actor = resolveActor(adminId);
        User requester = schedule.getUser();
        String dateStr = formatDate(schedule.getWorkDate());
        String shiftLabel = schedule.getShiftName();

        schedule.setStatus("APPROVED");
        schedule.setTargetUserId(null);
        String msg = (rejectNote != null && !rejectNote.isBlank())
                ? "Quản lý từ chối đơn xin nghỉ: " + rejectNote.trim()
                : "Quản lý từ chối đơn xin nghỉ";
        schedule.setReason(truncateText(msg, 255));

        if (actor != null) {
            schedule.setApprovedBy(actor);
        }

        scheduleRepository.save(schedule);

        boolean isSelf = (requester == null || (actor != null && actor.getId().equals(requester.getId())));
        Long recipientId = isSelf ? null : requester.getId();
        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String requesterName = requester != null ? getUserDisplayName(requester) : "nhân viên";
        String reasonSuffix = (rejectNote != null && !rejectNote.isBlank()) ? " (Lý do: " + rejectNote.trim() + ")" : "";

        String actorMessage = isSelf
                ? "Bạn đã từ chối đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ")" + reasonSuffix
                : "Bạn đã từ chối đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ") của " + requesterName + reasonSuffix;

        String recipientMessage = isSelf
                ? null
                : "Đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ") của bạn đã bị " + roleLabel + " (" + actorName + ") từ chối" + reasonSuffix;

        String systemDescription = isSelf
                ? roleLabel + " (" + actorName + ") đã từ chối đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ")" + reasonSuffix
                : roleLabel + " (" + actorName + ") đã từ chối đơn xin nghỉ ngày " + dateStr + " (" + shiftLabel + ") của " + requesterName + reasonSuffix;

        auditLogService.logTwoWay(
                "REJECT_SHIFT_REQUEST",
                "staff_schedules",
                schedule.getId(),
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );
    }

    // =========================================================================
    // HELPER METHODS — SUY DIỄN TRẠNG THÁI CHẤM CÔNG TỰ ĐỘNG
    // =========================================================================

    private String normalizeScheduleStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) return "APPROVED";
        String upper = rawStatus.trim().toUpperCase();
        if ("NO_SHOW".equals(upper) || "MISSING_CHECKOUT".equals(upper)) {
            return "APPROVED";
        }
        return upper;
    }

    private String[] deriveAttendanceStatus(StaffSchedule schedule, Attendance attendance, LocalDateTime now) {
        String st = normalizeScheduleStatus(schedule.getStatus());

        if ("PENDING".equals(st)) return new String[]{"PENDING_APPROVAL", "Chờ duyệt"};
        if ("REJECTED".equals(st)) return new String[]{"REJECTED", "Từ chối"};
        if ("CANCELLED".equals(st)) return new String[]{"CANCELLED", "Đã hủy"};
        if ("REQUEST_OFF".equals(st)) return new String[]{"REQUEST_OFF", "Xin nghỉ (Chờ duyệt)"};
        if ("REQUEST_SWAP".equals(st)) return new String[]{"REQUEST_SWAP", "Đổi ca (Chờ đồng nghiệp)"};

        if ("MISSING_CHECKOUT".equalsIgnoreCase(schedule.getStatus())) {
            return new String[]{"MISSING_CHECKOUT", "Quên check-out"};
        }
        if ("NO_SHOW".equalsIgnoreCase(schedule.getStatus())) {
            return new String[]{"NO_SHOW", "Bỏ ca"};
        }
        if (attendance == null || attendance.getCheckIn() == null) {
            return schedule.getWorkDate() != null && StaffShiftTime.hasEnded(schedule, now)
                    ? new String[]{"NO_SHOW", "Bỏ ca"} : new String[]{"UPCOMING", "Chưa chấm công"};
        }
        if (attendance.getCheckOut() == null) {
            return StaffShiftTime.isOpen(attendance, now) ? new String[]{"WORKING", "Đang trong ca"}
                    : new String[]{"MISSING_CHECKOUT", "Quên check-out"};
        }

        if (schedule.getWorkDate() != null && schedule.getStartTime() != null && schedule.getEndTime() != null) {
            LocalDateTime schedStart = LocalDateTime.of(schedule.getWorkDate(), schedule.getStartTime());
            LocalDateTime schedEnd = StaffShiftTime.end(schedule);
            LocalDateTime actualIn = attendance.getCheckIn();
            LocalDateTime actualOut = attendance.getCheckOut();

            boolean isLateIn = actualIn.isAfter(schedStart.plusMinutes(5));
            boolean isEarlyOut = actualOut.isBefore(schedEnd);

            if (isLateIn && isEarlyOut) return new String[]{"LATE_IN_EARLY_OUT", "Đi trễ - Về sớm"};
            if (isLateIn) return new String[]{"LATE_IN", "Đi trễ"};
            if (isEarlyOut) return new String[]{"EARLY_OUT", "Về sớm"};
        }

        return new String[]{"ON_TIME", "Đúng giờ"};
    }

    private double calculateValidShiftHours(StaffSchedule schedule, Attendance attendance) {
        if (attendance == null || attendance.getCheckIn() == null || attendance.getCheckOut() == null) {
            return 0.0;
        }
        String status = normalizeScheduleStatus(schedule.getStatus());
        if ("PENDING".equals(status)
                || "CANCELLED".equals(status)
                || "REJECTED".equals(status)
                || "REQUEST_OFF".equals(status)) {
            return 0.0;
        }
        if (schedule.getWorkDate() == null || schedule.getStartTime() == null || schedule.getEndTime() == null) {
            return 0.0;
        }

        LocalDateTime scheduledStart = LocalDateTime.of(schedule.getWorkDate(), schedule.getStartTime());
        LocalDateTime scheduledEnd = StaffShiftTime.end(schedule);

        LocalDateTime actualIn = attendance.getCheckIn();
        LocalDateTime actualOut = attendance.getCheckOut();

        LocalDateTime effectiveStart = actualIn.isBefore(scheduledStart) ? scheduledStart : actualIn;
        LocalDateTime effectiveEnd = actualOut.isAfter(scheduledEnd) ? scheduledEnd : actualOut;

        if (effectiveEnd.isAfter(effectiveStart)) {
            long minutes = Duration.between(effectiveStart, effectiveEnd).toMinutes();
            return minutes / 60.0;
        }

        return 0.0;
    }

    private Optional<Attendance> findAttendanceByScheduleId(Integer scheduleId) {
        List<Attendance> list = entityManager.createQuery(
                "SELECT a FROM Attendance a WHERE a.staffSchedule.id = :sid",
                Attendance.class
        ).setParameter("sid", scheduleId).setMaxResults(1).getResultList();
        return list.stream().findFirst();
    }

    private Attendance findAttendanceForSchedule(StaffSchedule schedule, List<Attendance> preloadedAttendances) {
        if (preloadedAttendances != null) {
            Optional<Attendance> bySchedule = preloadedAttendances.stream()
                    .filter(a -> a.getStaffSchedule() != null && a.getStaffSchedule().getId().equals(schedule.getId()))
                    .findFirst();
            if (bySchedule.isPresent()) {
                return bySchedule.get();
            }
            return preloadedAttendances.stream()
                    .filter(a -> a.getStaffSchedule() == null
                            && a.getUser() != null
                            && a.getUser().getId().equals(schedule.getUser().getId())
                            && a.getShiftDate().equals(schedule.getWorkDate()))
                    .findFirst()
                    .orElse(null);
        }
        return findAttendanceByScheduleId(schedule.getId()).orElse(null);
    }

    private long countActiveSchedulesOnSlot(LocalDate workDate, String shiftName, Integer excludeId) {
        String jpql = "SELECT COUNT(s) FROM StaffSchedule s " +
                "WHERE s.workDate = :workDate " +
                "AND UPPER(s.shiftName) = UPPER(:shiftName) " +
                "AND s.status NOT IN ('CANCELLED', 'REJECTED')" +
                (excludeId != null ? " AND s.id <> :excludeId" : "");
        TypedQuery<Long> query = entityManager.createQuery(jpql, Long.class)
                .setParameter("workDate", workDate)
                .setParameter("shiftName", shiftName);
        if (excludeId != null) {
            query.setParameter("excludeId", excludeId);
        }
        Long count = query.getSingleResult();
        return count != null ? count : 0L;
    }

    private long countApprovedSchedulesOnSlot(LocalDate workDate, String shiftName, Integer excludeId) {
        String jpql = "SELECT COUNT(s) FROM StaffSchedule s " +
                "WHERE s.workDate = :workDate " +
                "AND UPPER(s.shiftName) = UPPER(:shiftName) " +
                "AND s.status IN ('APPROVED', 'REQUEST_OFF', 'REQUEST_SWAP', 'NO_SHOW', 'MISSING_CHECKOUT')" +
                (excludeId != null ? " AND s.id <> :excludeId" : "");
        TypedQuery<Long> query = entityManager.createQuery(jpql, Long.class)
                .setParameter("workDate", workDate)
                .setParameter("shiftName", shiftName);
        if (excludeId != null) {
            query.setParameter("excludeId", excludeId);
        }
        Long count = query.getSingleResult();
        return count != null ? count : 0L;
    }

    private void requireFreeSchedule(Long userId, LocalDate date, String shiftName,
            LocalTime start, LocalTime end, Integer excludeId, boolean ignorePending) {
        if (start != null && start.equals(end)) {
            throw new IllegalArgumentException("Giờ bắt đầu và giờ kết thúc không được trùng nhau.");
        }
        for (StaffSchedule other : scheduleRepository.findByUserIdAndWorkDateBetween(
                userId, date.minusDays(1), date.plusDays(1))) {
            if (excludeId != null && excludeId.equals(other.getId())) continue;
            String status = normalizeScheduleStatus(other.getStatus());
            if ("CANCELLED".equals(status) || "REJECTED".equals(status) || (ignorePending && "PENDING".equals(status))) continue;

            boolean sameSlot = date.equals(other.getWorkDate()) && shiftName.equalsIgnoreCase(other.getShiftName());
            boolean overlaps = start != null && end != null && other.getStartTime() != null && other.getEndTime() != null
                    && date.atTime(start).isBefore(StaffShiftTime.end(other))
                    && StaffShiftTime.end(date, start, end).isAfter(other.getWorkDate().atTime(other.getStartTime()));
            if (sameSlot || overlaps) {
                throw new IllegalArgumentException("Khung giờ bị trùng với " + other.getShiftName()
                        + " ngày " + other.getWorkDate().format(DATE_FMT) + " của nhân viên này.");
            }
        }
    }

    private LocalDateTime parseManualAttendanceTime(String rawValue, LocalDateTime expected, String field, String shiftBoundary) {
        String clean = rawValue.trim().replace(" ", "T");
        LocalDateTime actual;
        try {
            if (clean.contains("T")) {
                actual = LocalDateTime.parse(clean);
            } else {
                actual = LocalDateTime.of(expected.toLocalDate(), LocalTime.parse(clean));
                // Giờ nhập không có ngày thuộc ngày gần mốc của ca nhất.
                if (actual.isBefore(expected.minusHours(12))) actual = actual.plusDays(1);
                else if (actual.isAfter(expected.plusHours(12))) actual = actual.minusDays(1);
            }
        } catch (DateTimeException e) {
            throw new IllegalArgumentException(field + " không hợp lệ. Vui lòng nhập theo định dạng HH:mm.", e);
        }
        LocalDateTime earliest = expected.minusMinutes(MANUAL_ATTENDANCE_TOLERANCE_MINUTES);
        LocalDateTime latest = expected.plusMinutes(MANUAL_ATTENDANCE_TOLERANCE_MINUTES);
        if (actual.isBefore(earliest) || actual.isAfter(latest)) {
            throw new IllegalArgumentException(field + " chỉ được lệch tối đa " + MANUAL_ATTENDANCE_TOLERANCE_MINUTES
                    + " phút so với giờ " + shiftBoundary + " ca. Nhập từ " + earliest.format(ATTENDANCE_LIMIT_FMT)
                    + " đến " + latest.format(ATTENDANCE_LIMIT_FMT) + ".");
        }
        return actual;
    }

    private String truncateText(String value, int maxLength) {
        if (value == null) return null;
        return value.length() <= maxLength ? value : value.substring(0, maxLength);
    }
}
