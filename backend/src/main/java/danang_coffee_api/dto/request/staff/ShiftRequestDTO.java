package danang_coffee_api.dto.request.staff;

import lombok.Data;
import java.time.LocalDate;

@Data
public class ShiftRequestDTO {
    private LocalDate workDate;
    private String shiftName;
}