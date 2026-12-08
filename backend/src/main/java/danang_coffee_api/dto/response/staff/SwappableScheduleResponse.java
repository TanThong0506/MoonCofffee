package danang_coffee_api.dto.response.staff;

import java.time.LocalDate;
import java.time.LocalTime;

public record SwappableScheduleResponse(Integer scheduleId, LocalDate workDate, String shiftName,
        LocalTime scheduledStartTime, LocalTime scheduledEndTime) {}
