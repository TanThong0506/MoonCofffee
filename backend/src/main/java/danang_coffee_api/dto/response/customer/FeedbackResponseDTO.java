package danang_coffee_api.dto.response.customer;

import lombok.Data;
import java.time.LocalDateTime;
import java.util.List;

@Data
public class FeedbackResponseDTO {
    private Integer id;
    private Integer orderDetailId;
    private Integer productId;
    private Integer comboId;
    private Long customerId;
    private String customerName;
    private String customerPhone;     // Số điện thoại khách hàng (hiện đầy đủ cho Admin/Manager, che bớt ở trang public)
    private String email;             // Email liên hệ khách hàng
    private String customerAvatar;
    private Integer rating;
    private boolean negativeReview;   // True nếu rating <= 3 (để highlight đánh giá xấu cần xử lý)
    private String content;
    private String imageUrl;
    private LocalDateTime createdAt;
    private String orderType;
    private List<String> orderedItems;
}
