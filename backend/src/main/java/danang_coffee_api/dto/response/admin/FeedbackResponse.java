package danang_coffee_api.dto.response.admin;

import lombok.Builder;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@Builder
public class FeedbackResponse {
    private Integer id;
    private Integer orderDetailId;
    private Integer productId;
    private Integer comboId;
    private String customerName;   
    private String email;          // Bổ sung email
    private String phone;
    private Integer rating;        
    private String content;        // Đã đổi thành content cho chuẩn Entity
    private String imageUrl;       // Bổ sung ảnh khách chụp
    private LocalDateTime createdAt;
}
