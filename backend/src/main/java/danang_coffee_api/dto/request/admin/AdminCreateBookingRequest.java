package danang_coffee_api.dto.request.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AdminCreateBookingRequest {

    // Gắn tài khoản khách hàng có sẵn (truyền customerId HOẶC SĐT/Email của tài khoản khách)
    private Long customerId;
    private String customerName;
    private String customerPhone;
    private String customerEmail;

    private Integer tableId;
    private LocalDateTime bookingTime;
    private LocalDateTime expectedEndTime;
    private Integer numberOfPeople;
    private String note;

    // Mặc định true: Admin thêm lịch thì duyệt luôn sang APPROVED
    private Boolean autoApprove;
    // Cho phép Admin đặt đè nếu muốn bỏ qua cảnh báo trùng khung giờ
    private Boolean forceOverride;

    // Tùy chọn đặt món trước & áp voucher
    private String voucherCode;

    @Builder.Default
    private List<AdminOrderRequest.OrderItemInput> preOrderItems = new ArrayList<>();
}