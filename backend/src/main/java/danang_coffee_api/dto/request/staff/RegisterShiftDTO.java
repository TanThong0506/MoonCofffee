package danang_coffee_api.dto.request.staff;

import lombok.Data;
import java.time.LocalDate;

@Data
public class RegisterShiftDTO {
    private Long staffId;
    private String shiftName; // CA SÁNG, CA CHIỀU
    private LocalDate workDate; // Ngày làm việc (VD: 2026-10-26)
}