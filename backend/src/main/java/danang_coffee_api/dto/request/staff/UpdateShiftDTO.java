package danang_coffee_api.dto.request.staff;

import lombok.Data;

@Data
public class UpdateShiftDTO {
    private Long staffId;
    private Integer registrationId; // ID của đơn đăng ký cũ
    private Integer newShiftId;     // ID ca mới muốn đổi sang
}