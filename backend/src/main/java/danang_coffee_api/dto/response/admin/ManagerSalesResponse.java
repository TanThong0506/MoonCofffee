package danang_coffee_api.dto.response.admin;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record ManagerSalesResponse(List<InvoiceRow> invoices, List<Day> days) {
    public record InvoiceRow(Integer id, String orderType, String paymentMethod, String paymentStatus,
                             LocalDateTime paidAt, String tableName, BigDecimal finalAmount) {}

    public record Day(LocalDate date, List<ProductCount> drinksSold, List<ToppingCount> toppingsSold) {}

    public record ProductCount(Integer productId, Integer comboId, String productName, Long totalQuantity) {}

    public record ToppingCount(Integer toppingId, String toppingName, Long totalQuantity) {}

    public record InvoiceDetail(Integer id, String orderType, String paymentMethod, String paymentStatus,
                                LocalDateTime paymentTime, LocalDateTime startTime, String customerName,
                                String tableName, String cashierName, String voucherCode, BigDecimal totalAmount,
                                BigDecimal finalAmount, List<InvoiceItem> items) {}

    public record InvoiceItem(Integer id, String productName, String sizeName, Integer quantity,
                              BigDecimal price, String status, String note, List<InvoiceTopping> toppings) {}

    public record InvoiceTopping(Integer id, String toppingName, Integer quantity, BigDecimal price) {}
}
