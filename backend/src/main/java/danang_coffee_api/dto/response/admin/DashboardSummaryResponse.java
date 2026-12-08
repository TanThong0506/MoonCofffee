package danang_coffee_api.dto.response.admin;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DashboardSummaryResponse {
    private BigDecimal periodRevenue;    // Doanh thu trong khoảng thời gian đã chọn (PAID)

    // --- GIỮ NGUYÊN 3 TRƯỜNG DÒNG TIỀN (THU/CHI/THỰC THU) ---
    private BigDecimal totalOtherIncome; // Thu khác (Từ Phiếu Thu)
    private BigDecimal totalExpense;     // Chi phí (Từ Phiếu Chi)
    private BigDecimal netRevenue;       // Thực thu (Lợi nhuận thực tế)

    private long totalOrders;            // Tổng số đơn hàng PAID trong kỳ
    private String topSellingProductName;
    private Long topSellingProductQuantity;

    private String topSellingToppingName;
    private Long topSellingToppingQuantity;

    // 2 phương thức thanh toán: Tiền mặt & PayPal
    private long cashOrders;
    private long paypalOrders;
}