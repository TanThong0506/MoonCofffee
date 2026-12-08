package danang_coffee_api.dto.request.customer;

import lombok.Data;

@Data
public class FeedbackRequestDTO {
    private Integer orderDetailId;
    private Integer orderItemId;
    private Long customerId;     // Tùy chọn: Backend sẽ tự đối chiếu với tài khoản đang đăng nhập
    private Integer rating;      // Từ 1 đến 5 sao
    private String content;      // Nội dung đánh giá (bắt buộc)
    private String imageUrl;     // URL hình ảnh đính kèm (tùy chọn)
    private Boolean removeImage;
    private String email;        // Tùy chọn: Nếu bỏ trống sẽ tự lấy email từ tài khoản User
}
