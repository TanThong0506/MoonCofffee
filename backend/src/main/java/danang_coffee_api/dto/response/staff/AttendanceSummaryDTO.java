package danang_coffee_api.dto.response.staff;

import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;

@Data
public class AttendanceSummaryDTO {
    private Long staffId;
    private String fullName;
    private Integer year;
    private Integer month;
    private LocalDate startDate;
    private LocalDate endDate;

    private BigDecimal hourlyWage;
    private BigDecimal totalWorkedHours;
    private BigDecimal currentSalary;

    private int totalShifts;          // Tổng số ca được duyệt trong tháng
    private int completedShifts;      // Số ca hoàn thành hợp lệ (có đủ check-in & check-out)
    private int onTimeCount;          // Số lần vào đúng giờ / đi sớm
    private int lateCount;            // Số lần đi trễ
    private int earlyLeaveCount;      // Số lần về sớm
    private int missingCheckoutCount; // Số ca quên check-out (không tính lương)
    private int noShowCount;          // Số ca bỏ ca (không check-in)
}