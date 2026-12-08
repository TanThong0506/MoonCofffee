package danang_coffee_api.dto.request.staff;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class StaffBookingRequest {
    // Có thể truyền customerId HOẶC chỉ cần nhập customerEmail / customerPhone để hệ thống tự tìm & gán tài khoản
    private Long customerId;
    private String customerName;
    private String customerPhone;
    private String customerEmail;

    private Integer tableId;
    private LocalDateTime bookingTime;
    private LocalDateTime expectedEndTime;
    private Integer numberOfPeople;
    private String note;
    private String voucherCode;

    // Với role ADMIN (và MANAGER/OWNER): hệ thống luôn tạo thẳng APPROVED (bỏ qua bước gửi yêu cầu PENDING)
    // Với role CASHIER: mặc định true -> APPROVED, nếu truyền false -> PENDING
    private Boolean autoApprove;

    // Dành cho Admin/Quản lý/Thu ngân khi khách đến trực tiếp và muốn đặt bàn + nhận bàn ngay lập tức
    private Boolean immediateCheckIn;

    private List<BookingItemReq> items;
    private List<BookingItemReq> preOrderItems;

    public List<BookingItemReq> resolveItems() {
        return items != null ? items : preOrderItems;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BookingItemReq {
        private Integer productId;
        private Integer comboId;
        private Boolean isCombo;
        private String sizeName;
        private Integer quantity;
        private String note;
        private List<BookingToppingReq> toppings;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BookingToppingReq {
        private Integer toppingId;
        private Integer quantity;
    }
}