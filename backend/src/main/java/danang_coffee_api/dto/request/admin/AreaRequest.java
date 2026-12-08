package danang_coffee_api.dto.request.admin;

import lombok.Data;
import org.springframework.web.multipart.MultipartFile;

@Data
public class AreaRequest {
    private String name;
    private String areaCode; // 🟢 FIX LỖI getAreaCode() undefined
    private String description;
    private MultipartFile image;
    private boolean removeImage;
}
