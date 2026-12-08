package danang_coffee_api.dto.request.admin;

import lombok.Data;
import java.util.List;

@Data
public class PermissionAssignRequest {
    private List<Long> permissionIds; // Danh sách ID quyền được chọn tích
}