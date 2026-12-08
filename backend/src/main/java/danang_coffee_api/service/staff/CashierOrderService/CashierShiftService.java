package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.service.staff.StaffShiftTime;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class CashierShiftService {
    private final AttendanceRepository attendanceRepository;

    public boolean isCashier(User user) {
        if (user == null || user.getRole() == null) return false;
        String roleName = user.getRole().getRoleName();
        if (roleName == null) return false;
        roleName = roleName.trim();
        return "CASHIER".equalsIgnoreCase(roleName) || "ROLE_CASHIER".equalsIgnoreCase(roleName);
    }

    public Attendance requireOpenShift(User cashier) {
        LocalDateTime now = LocalDateTime.now();
        return attendanceRepository.findByUserIdAndCheckOutIsNullAndCheckInIsNotNullOrderByCheckInDesc(cashier.getId())
                .stream().filter(shift -> StaffShiftTime.isOpen(shift, now)).findFirst()
                .orElseThrow(() -> new AccessDeniedException("Bạn chưa mở ca. Vui lòng chấm công vào ca trước."));
    }

    public void requireOpenShiftIfCashier(User user) {
        if (isCashier(user)) requireOpenShift(user);
    }
}
