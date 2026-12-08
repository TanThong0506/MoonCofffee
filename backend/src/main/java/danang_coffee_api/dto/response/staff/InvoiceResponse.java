package danang_coffee_api.dto.response.staff;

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
public class InvoiceResponse {
    private Integer orderId;
    private String source;
    private String tableName;
    private String areaName;
    private String cashierName;
    private Long cashierId;
    private String customerName;
    private LocalDateTime startTime;
    private LocalDateTime paymentTime;
    private BigDecimal totalAmount;
    private BigDecimal discountPercent;
    private BigDecimal discountAmount;
    private String voucherCode;
    private BigDecimal finalAmount;
    private String paymentMethod;
    private String paymentStatus;
    private String paymentReference;
    private BigDecimal cashReceived;
    private BigDecimal cashChange;
    private List<InvoiceItem> items;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InvoiceItem {
        private Integer itemId;
        private Integer productId;
        private Integer comboId;
        private Boolean isCombo;
        private String productName;
        private Integer quantity;
        private BigDecimal price;
        private BigDecimal subTotal;
        private String status;
        private String note;
    }
}
