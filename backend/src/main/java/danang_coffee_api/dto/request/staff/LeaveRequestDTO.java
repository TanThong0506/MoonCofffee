package danang_coffee_api.dto.request.staff;

import lombok.Data;

@Data
public class LeaveRequestDTO {
    private Long staffId;
    private Integer registrationId; // ID của ca đã được duyệt muốn xin nghỉ
    private String reason;          // Lý do xin nghỉ (Ốm, bận việc gia đình...)
}