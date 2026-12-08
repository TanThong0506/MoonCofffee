package danang_coffee_api.dto.response.customer;

import io.swagger.v3.oas.annotations.media.Schema;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Schema(description = "Thông tin tổng quan hóa đơn & trạng thái toàn bộ món hiện tại của bàn/đơn mang về")
public class CustomerOrderResponse {

    @Schema(description = "Mã hóa đơn (OrderDetail ID)", example = "108")
    private Integer id;

    @Schema(description = "Tên bàn kèm tên khu vực (hoặc 'Mang về / Online')", example = "Bàn 01 (Tầng 1 - Máy lạnh)")
    private String tableName;
    private String tableLabel;
    private String areaName;
    private String orderType;

    @Schema(description = "Thời gian bắt đầu mở đơn", example = "2026-11-12T08:30:00")
    private LocalDateTime startTime;

    @Schema(description = "Thời gian thanh toán (null nếu chưa thanh toán)", example = "null")
    private LocalDateTime paymentTime;

    @Schema(description = "Tổng tiền gốc trước khi áp dụng Voucher", example = "105000.00")
    private BigDecimal originalTotalAmount;

    @Schema(description = "Số tiền được giảm từ Voucher (0 nếu chưa áp mã)", example = "15000.00")
    private BigDecimal discountAmount;

    @Schema(description = "Mã Voucher đang áp dụng cho hóa đơn (null nếu chưa áp mã)", example = "COFFEE15K")
    private String voucherCode;

    @Schema(description = "Số tiền cuối cùng khách cần thanh toán (đã trừ giảm giá)", example = "90000.00")
    private BigDecimal totalAmount;

    @Schema(description = "Trạng thái thanh toán: UNPAID | PARTIALLY_PAID | PAID", example = "UNPAID")
    private String paymentStatus;

    @Schema(description = "Phương thức thanh toán: CASH | BANK_TRANSFER | CARD | PAYPAL", example = "CASH")
    private String paymentMethod;
    private boolean cashRequested;

    // Phân biệt đơn tạm và hóa đơn thật, không dùng ID trùng nguồn.
    private String source;
    private Boolean paypalPending;
    private Boolean awaitingStaffConfirmation;

    private Integer feedbackRating;

    @Schema(description = "Danh sách toàn bộ các món hợp lệ (không bao gồm món đã hủy) kèm trạng thái từng món")
    private List<CustomerOrderItemResponse> items;

    private List<CancelledItem> cancelledItems;

    public record CancelledItem(Integer itemId, String productName, String reason) {}
}
