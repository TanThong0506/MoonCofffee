package danang_coffee_api.dto.response.admin;

import lombok.Builder;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class InvoiceDetailResponse {
    private Integer invoiceId;
    private String tableName;
    private String waiterName;   // Ai phục vụ
    private String cashierName;  // Ai thu ngân
    private String customerName; // Khách hàng (Nếu null thì trả về "Khách vãng lai" hoặc "Khách ID: xxx")
    private Long customerId;
    private String paymentMethod;
    private BigDecimal totalAmount;
    private LocalDateTime createdAt;
    private List<ItemDetail> items;

    @Data
    @Builder
    public static class ItemDetail {
        private String productName;
        private Integer quantity;
        private BigDecimal price;
        private String baristaName; // Ai pha chế ly này
    }
}