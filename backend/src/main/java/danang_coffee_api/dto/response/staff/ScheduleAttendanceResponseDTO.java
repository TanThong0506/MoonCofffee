package danang_coffee_api.dto.response.staff;

import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

@Data
public class ScheduleAttendanceResponseDTO {
    // --- 1. THÔNG TIN LỊCH LÀM (Từ bảng staff_schedules) ---
    private Integer scheduleId;
    private Long userId;
    private String fullName;
    private String roleName;
    private LocalDate workDate;
    private String shiftName;
    private LocalTime scheduledStartTime;
    private LocalTime scheduledEndTime;
    private String status;
    private String reason;
    private Long targetUserId;
    private String targetUserName;

    // --- 2. THÔNG TIN CHẤM CÔNG THỰC TẾ (Từ bảng attendances) ---
    private LocalDateTime actualCheckIn;
    private LocalDateTime actualCheckOut;
    private BigDecimal totalHours;

    // --- 3. TRẠNG THÁI CHI TIẾT ĐI SỚM / VỀ TRỄ / QUÊN CHECK-OUT / BỎ CA ---
    private String attendanceStatus;
    private String attendanceStatusLabel;
    private SchedulePhase schedulePhase;

    public enum SchedulePhase { UPCOMING, IN_PROGRESS, PAST }

    // --- 4. CỜ PHÂN QUYỀN THAO TÁC TRÊN GIAO DIỆN ---
    private Boolean canEditOrDelete;        // Chỉ true khi PENDING và thuộc tuần tới trở đi
    private Boolean canRequestLeaveOrSwap;  // Chỉ true khi APPROVED và ca chưa diễn ra
    private Boolean canCheckIn;             // True khi đến giờ check-in trong ngày hôm nay
    private Boolean canCheckOut;            // True khi đã check-in trong ngày hôm nay và chưa check-out
}
