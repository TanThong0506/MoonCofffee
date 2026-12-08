package danang_coffee_api.dto.response.admin;

import danang_coffee_api.entity.InvoicePricingSnapshot;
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
    private Integer id;
    private String orderType;
    private String paymentMethod;
    private String paymentStatus;
    private LocalDateTime startTime;
    private LocalDateTime paymentTime;

    private BigDecimal totalAmount;
    private BigDecimal discountPercent;
    private BigDecimal finalAmount;
    private String note;

    private String customerName;
    private String customerPhone;
    private String tableName;
    private String areaName;
    private String cashierName;
    private String waiterName;
    private String voucherCode;
    private BigDecimal cashReceived;
    private BigDecimal cashChange;
    private String paymentReference;
    private InvoicePricingSnapshot pricing;

    private List<InvoiceItemResponse> items;

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InvoiceItemResponse {
        private Integer id;
        private Integer productId;
        private Integer comboId;
        private String productName;
        private String productImage;
        private String sizeName;
        private Integer quantity;
        private BigDecimal price;
        private String status;
        private String note;
        private String baristaName;
        private List<InvoiceToppingResponse> toppings;
    }

    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class InvoiceToppingResponse {
        private Integer id;
        private Integer toppingId;
        private String toppingName;
        private Integer quantity;
        private BigDecimal price;
    }
}
