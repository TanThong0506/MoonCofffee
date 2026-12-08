package danang_coffee_api.dto.request.staff;

import lombok.Data;

@Data
public class SwapShiftDTO {
    private Long myId;
    private Integer myRegistrationId;
    private Long targetUserId;
    private Integer targetRegistrationId; // Bắt buộc: ID ca làm đã duyệt của đồng nghiệp cùng vị trí muốn đổi
    private String reason;
}