package danang_coffee_api.dto.request.customer;

import danang_coffee_api.enums.PaymentMethod;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotEmpty;
import lombok.*;

import java.util.List;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@Schema(description = "Dữ liệu gửi đơn đặt món (Tại bàn hoặc Mang về)")
public class PlaceOrderRequest {

    @Schema(description = "ID bàn khách đang ngồi (Bắt buộc khi đặt tại bàn; để null nếu đặt Mang về)", example = "1")
    private Integer tableId;

    @Schema(description = "Phương thức thanh toán dự kiến (CASH, BANK_TRANSFER, CARD, PAYPAL - mặc định CASH)", example = "CASH")
    private PaymentMethod paymentMethod;
    
    @Schema(description = "Email của khách hàng (Dùng khi nhân viên order thay cho khách đã có tài khoản)", example = "khachhang@gmail.com")
    private String customerEmail;
    
    @Schema(description = "Số điện thoại của khách hàng (Dùng khi nhân viên order thay cho khách, tùy chọn)", example = "0901234567")
    private String customerPhone;

    @NotEmpty(message = "Danh sách món ăn không được để trống")
    @Schema(description = "Danh sách các món khách chọn trong giỏ hàng", requiredMode = Schema.RequiredMode.REQUIRED)
    private List<CartItemRequest> items;
}