package danang_coffee_api.service.admin;

import danang_coffee_api.entity.Shift;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.ShiftRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
@RequiredArgsConstructor
public class AdminShiftService {

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private final ShiftRepository shiftRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;

    private User getCurrentLoggedInUser() {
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

    private String formatShiftDetail(Shift shift) {
        String timeRange = "";
        if (shift.getStartTime() != null && shift.getEndTime() != null) {
            timeRange = shift.getStartTime().format(TIME_FMT) + " - " + shift.getEndTime().format(TIME_FMT);
        }
        String cap = shift.getMaxCapacity() != null ? ", tối đa " + shift.getMaxCapacity() + " người" : "";
        if (!timeRange.isEmpty()) {
            return " (" + timeRange + cap + ")";
        }
        return cap.isEmpty() ? "" : " (" + cap.substring(2) + ")";
    }

    // Xem danh sách khung ca (Không ghi log)
    public List<Shift> getAllShifts() {
        return shiftRepository.findAll();
    }

    @Transactional
    public Shift createShift(Shift shift) {
        if (shift.getName() == null || shift.getName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên ca làm không được để trống!");
        }
        String cleanName = shift.getName().trim();
        if (shiftRepository.existsByName(cleanName)) {
            throw new IllegalArgumentException("Tên ca làm '" + cleanName + "' đã tồn tại!");
        }

        shift.setName(cleanName);
        validateShiftTime(shift);

        User currentUser = getCurrentLoggedInUser();
        Shift savedShift = shiftRepository.save(shift);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String detail = formatShiftDetail(savedShift);

        auditLogService.logTwoWay(
                "CREATE_SHIFT",
                "shifts",
                savedShift.getId(),
                null,
                roleLabel + " (" + actorName + ") đã thêm mới khung ca \"" + savedShift.getName() + "\"" + detail,
                "Bạn đã thêm mới khung ca \"" + savedShift.getName() + "\"" + detail,
                null
        );

        return savedShift;
    }

    @Transactional
    public Shift updateShift(Integer id, Shift request) {
        Shift shift = shiftRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm với ID: " + id));

        if (request.getName() == null || request.getName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên ca làm không được để trống!");
        }

        String oldName = shift.getName();
        String newName = request.getName().trim();

        // Nếu đổi tên ca thì kiểm tra trùng tên với các ca khác
        if (!oldName.equalsIgnoreCase(newName) && shiftRepository.existsByName(newName)) {
            throw new IllegalArgumentException("Tên ca làm '" + newName + "' đã tồn tại!");
        }

        shift.setName(newName);
        shift.setStartTime(request.getStartTime());
        shift.setEndTime(request.getEndTime());
        shift.setMaxCapacity(request.getMaxCapacity());

        validateShiftTime(shift);

        User currentUser = getCurrentLoggedInUser();
        Shift updatedShift = shiftRepository.save(shift);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String renameNote = !oldName.equals(newName) ? " (đổi tên từ \"" + oldName + "\")" : "";
        String detail = formatShiftDetail(updatedShift);

        auditLogService.logTwoWay(
                "UPDATE_SHIFT",
                "shifts",
                updatedShift.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật khung ca \"" + newName + "\"" + renameNote + detail,
                "Bạn đã cập nhật khung ca \"" + newName + "\"" + renameNote + detail,
                null
        );

        return updatedShift;
    }

    @Transactional
    public void deleteShift(Integer id) {
        Shift shift = shiftRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy ca làm để xóa!"));

        String shiftName = shift.getName();
        String detail = formatShiftDetail(shift);
        User currentUser = getCurrentLoggedInUser();

        shiftRepository.delete(shift);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);

        auditLogService.logTwoWay(
                "DELETE_SHIFT",
                "shifts",
                id,
                null,
                roleLabel + " (" + actorName + ") đã xóa khung ca \"" + shiftName + "\"" + detail,
                "Bạn đã xóa khung ca \"" + shiftName + "\"" + detail,
                null
        );
    }

    private void validateShiftTime(Shift shift) {
        if (shift.getStartTime() != null && shift.getEndTime() != null) {
            if (shift.getStartTime().equals(shift.getEndTime())) {
                throw new IllegalArgumentException("Giờ bắt đầu và giờ kết thúc không được trùng nhau!");
            }
        }
    }
}