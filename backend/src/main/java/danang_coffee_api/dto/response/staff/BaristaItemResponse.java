package danang_coffee_api.dto.response.staff;

import io.swagger.v3.oas.annotations.media.Schema;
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
@Schema(description = "Thông tin chi tiết món hoặc combo trong hàng đợi pha chế")
public class BaristaItemResponse {

    @Schema(description = "ID chi tiết món/combo trong đơn", example = "301")
    private Integer itemId;

    @Schema(description = "Nguồn bảng dữ liệu (ORDER_DETAIL hoặc ORDER_TABLE)", example = "ORDER_TABLE")
    private String source;

    @Schema(description = "Số Bill / Mã đơn hàng", example = "105")
    private Integer orderId;

    @Schema(description = "Mã loại đơn (DINE_IN, TAKEAWAY, DELIVERY, BOOKING)", example = "DINE_IN")
    private String orderType;

    @Schema(description = "Nhãn hiển thị loại đơn cho Pha chế (Tại bàn, Mang về, Giao hàng, Đặt trước)", example = "Tại bàn")
    private String orderTypeLabel;

    @Schema(description = "Trạng thái thanh toán của đơn (UNPAID, PAID, PAID_ADVANCE, PARTIALLY_PAID)", example = "UNPAID")
    private String paymentStatus;

    @Schema(description = "Đánh dấu món thuộc đơn khách đặt bàn trước", example = "false")
    private Boolean isPreOrder;

    @Schema(description = "ID đặt bàn (nếu là đơn đặt trước)", example = "12")
    private Integer bookingId;

    @Schema(description = "Giờ khách hẹn đến (nếu là đơn đặt trước)", example = "2026-11-16T15:30:00")
    private LocalDateTime bookingTime;

    @Schema(description = "Trạng thái đơn đặt bàn (PENDING, APPROVED, COMPLETED)", example = "APPROVED")
    private String bookingStatus;

    @Schema(description = "Tên khách hàng (nếu có)", example = "Nguyễn Văn A")
    private String customerName;

    @Schema(description = "ID bàn (null nếu mang về hoặc giao hàng)", example = "1")
    private Integer tableId;

    @Schema(description = "Tên bàn (VD: Bàn 01) hoặc 'Mang về' / 'Giao hàng'", example = "Bàn 01")
    private String tableName;

    @Schema(description = "Tên khu vực của bàn hoặc 'Mang đi / Quầy thu ngân'", example = "Tầng 1 - Máy lạnh")
    private String areaName;

    @Schema(description = "ID sản phẩm (nếu là món lẻ)", example = "5")
    private Integer productId;

    @Schema(description = "ID combo (nếu là combo)", example = "2")
    private Integer comboId;

    @Schema(description = "Đánh dấu dòng này là Combo", example = "false")
    private Boolean isCombo;

    @Schema(description = "Tên sản phẩm hoặc tên Combo", example = "Cà phê muối")
    private String productName;

    @Schema(description = "Kích cỡ món", example = "Size L")
    private String sizeName;

    @Schema(description = "Số lượng", example = "2")
    private Integer quantity;

    @Builder.Default
    @Schema(description = "Danh sách các món con bên trong Combo (rỗng nếu là món lẻ)")
    private List<BaristaComboSubItemResponse> comboItems = new ArrayList<>();

    @Schema(description = "Món này có topping hay không", example = "true")
    private Boolean hasTopping;

    @Schema(description = "Chuỗi tóm tắt danh sách topping để đọc nhanh", example = "Trân châu đen (x1), Kem cheese (x1)")
    private String toppingSummary;

    @Builder.Default
    @Schema(description = "Danh sách chi tiết topping đi kèm")
    private List<BaristaToppingResponse> toppings = new ArrayList<>();

    @Schema(description = "Ghi chú pha chế từ khách/phục vụ", example = "Ít ngọt, nhiều đá")
    private String note;

    @Schema(description = "Trạng thái món (PENDING, PREPARING, COMPLETED, SERVED)", example = "PENDING")
    private String status;

    @Schema(description = "Tên nhân viên pha chế đang thực hiện", example = "Trần Văn B")
    private String baristaName;

    @Schema(description = "Thời gian khách gọi món", example = "2026-11-16T10:15:00")
    private LocalDateTime orderTime;
}