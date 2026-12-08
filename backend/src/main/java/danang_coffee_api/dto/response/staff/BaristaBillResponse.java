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
@Schema(description = "Thông tin toàn bộ món gom theo từng Bill cho quầy Pha chế")
public class BaristaBillResponse {

    @Schema(description = "Số Bill / Mã đơn hàng", example = "105")
    private Integer orderId;

    @Schema(description = "Nguồn dữ liệu (ORDER_DETAIL hoặc ORDER_TABLE)", example = "ORDER_TABLE")
    private String source;

    @Schema(description = "Loại đơn (DINE_IN, TAKEAWAY, DELIVERY, BOOKING)", example = "DINE_IN")
    private String orderType;

    @Schema(description = "Nhãn loại đơn", example = "Tại bàn")
    private String orderTypeLabel;

    @Schema(description = "Trạng thái thanh toán", example = "UNPAID")
    private String paymentStatus;

    @Schema(description = "Đơn đặt bàn trước", example = "false")
    private Boolean isPreOrder;

    @Schema(description = "ID đặt bàn (nếu có)", example = "12")
    private Integer bookingId;

    @Schema(description = "Giờ khách hẹn đến (nếu đặt trước)", example = "2026-11-16T15:30:00")
    private LocalDateTime bookingTime;

    @Schema(description = "Trạng thái đặt bàn", example = "APPROVED")
    private String bookingStatus;

    @Schema(description = "Tên khách hàng", example = "Nguyễn Văn A")
    private String customerName;

    @Schema(description = "ID bàn", example = "1")
    private Integer tableId;

    @Schema(description = "Tên bàn / Vị trí", example = "Bàn 01")
    private String tableName;

    @Schema(description = "Khu vực", example = "Tầng 1 - Máy lạnh")
    private String areaName;

    @Schema(description = "Thời gian tạo bill", example = "2026-11-16T10:15:00")
    private LocalDateTime orderTime;

    @Schema(description = "Tổng số món trong bill", example = "3")
    private Integer totalItemsCount;

    @Schema(description = "Số món đang chờ pha chế (PENDING)", example = "1")
    private Integer pendingCount;

    @Schema(description = "Số món đang pha chế (PREPARING)", example = "1")
    private Integer preparingCount;

    @Schema(description = "Số món đã pha xong (COMPLETED)", example = "1")
    private Integer completedCount;

    @Builder.Default
    @Schema(description = "Danh sách toàn bộ món trong bill (kèm size và topping)")
    private List<BaristaItemResponse> items = new ArrayList<>();
}