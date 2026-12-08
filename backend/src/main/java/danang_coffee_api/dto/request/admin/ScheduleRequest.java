package danang_coffee_api.dto.request.admin;

import lombok.Data;
import java.time.LocalDate;
import java.time.LocalTime;

@Data
public class ScheduleRequest {
    private Long userId;
    private String shiftName;
    private LocalDate workDate;
    private LocalTime startTime;
    private LocalTime endTime;
    private Long adminId;
    private String status;
    private String reason;
}