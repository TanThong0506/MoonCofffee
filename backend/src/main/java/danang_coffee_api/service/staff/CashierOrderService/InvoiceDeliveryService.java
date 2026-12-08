package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.config.StoreBrand;
import danang_coffee_api.dto.response.staff.InvoiceResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.TakeawayOrderHistory;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.service.public_api.EmailService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Objects;

import static org.springframework.http.HttpStatus.CONFLICT;
import static org.springframework.http.HttpStatus.NOT_FOUND;
import static org.springframework.web.util.HtmlUtils.htmlEscape;

@Service
@RequiredArgsConstructor
public class InvoiceDeliveryService {
    private static final DateTimeFormatter TIME_FORMAT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final EntityManager entityManager;
    private final OrderDetailItemRepository orderItems;
    private final CashierInvoiceService invoices;
    private final PlatformTransactionManager transactions;
    private final EmailService emailService;

    @Transactional
    public String getRecipient(Integer orderId) {
        return requireActiveInvoice(orderId).getInvoiceEmail();
    }

    public void send(Integer orderId, String address) {
        String recipient = address.trim();
        byte[] receipt = new TransactionTemplate(transactions).execute(status -> {
            OrderDetail order = requireActiveInvoice(orderId);
            byte[] attachment = renderReceipt(invoices.generateInvoice(order)).getBytes(StandardCharsets.UTF_8);
            order.setInvoiceEmail(recipient);
            return attachment;
        });
        emailService.sendInvoiceEmail(recipient, orderId, receipt);
    }

    private OrderDetail requireActiveInvoice(Integer orderId) {
        OrderDetail order = entityManager.find(OrderDetail.class, orderId);
        if (order == null) throw new ResponseStatusException(NOT_FOUND, "Không tìm thấy hóa đơn.");

        CoffeeTable table = order.getTable();
        // Dọn hoặc chuyển bàn dùng cùng thứ tự khóa, bàn trước rồi tới hóa đơn.
        if (table != null) entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(order, LockModeType.PESSIMISTIC_WRITE);
        if (!Objects.equals(table == null ? null : table.getId(), order.getTable() == null ? null : order.getTable().getId())) {
            throw new ResponseStatusException(CONFLICT, "Hóa đơn vừa chuyển bàn. Mở lại hóa đơn để tiếp tục.");
        }
        if (!PaymentStatus.isFullyPaid(order.getPaymentStatus())) {
            throw new ResponseStatusException(CONFLICT, "Chỉ gửi hóa đơn đã thanh toán đầy đủ.");
        }
        if (table != null && order.getOrderType() == OrderType.DINE_IN) {
            LocalDateTime sessionStart = table.getSessionStartTime();
            if (!table.isActive() || (table.getStatus() != TableStatus.OCCUPIED && table.getStatus() != TableStatus.PAYMENT_REQUESTED)
                    || sessionStart == null || order.getStartTime() == null || order.getStartTime().isBefore(sessionStart)) {
                throw new ResponseStatusException(CONFLICT, "Phiên bàn của hóa đơn đã kết thúc. Chỉ gửi khi bàn chưa dọn.");
            }
            return order;
        }
        if (table == null && order.getOrderType() == OrderType.TAKEAWAY) {
            if (entityManager.find(TakeawayOrderHistory.class, orderId) != null
                    || orderItems.findByOrderDetail_Id(orderId).stream().noneMatch(item ->
                            item.getStatus() != OrderItemStatus.SERVED && item.getStatus() != OrderItemStatus.CANCELLED)) {
                throw new ResponseStatusException(CONFLICT, "Đơn mang về đã kết thúc. Chỉ gửi khi đơn chưa giao.");
            }
            return order;
        }
        throw new ResponseStatusException(CONFLICT, "Hóa đơn chưa thuộc phiên bàn hoặc đơn mang về đang phục vụ.");
    }

    static String renderReceipt(InvoiceResponse invoice) {
        NumberFormat currency = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("vi-VN"));
        StringBuilder rows = new StringBuilder();
        for (InvoiceResponse.InvoiceItem item : invoice.getItems()) {
            rows.append("<tr><td>").append(escape(item.getProductName())).append("</td><td class=\"amount\">")
                    .append(item.getQuantity()).append("</td><td class=\"amount\">")
                    .append(money(currency, item.getSubTotal())).append("</td></tr>");
        }
        LocalDateTime time = invoice.getPaymentTime() != null ? invoice.getPaymentTime() : invoice.getStartTime();
        String location = escape(invoice.getTableName());
        if (invoice.getAreaName() != null) location += " · " + escape(invoice.getAreaName());
        String method = switch (invoice.getPaymentMethod() == null ? "" : invoice.getPaymentMethod()) {
            case "CASH" -> "Tiền mặt";
            case "PAYPAL" -> "PayPal";
            default -> escape(invoice.getPaymentMethod());
        };
        String cash = invoice.getCashReceived() == null ? "" :
                "<dt>Tiền khách đưa</dt><dd>" + money(currency, invoice.getCashReceived())
                + "</dd><dt>Tiền trả lại</dt><dd>" + money(currency, invoice.getCashChange()) + "</dd>";
        return """
                <!doctype html>
                <html lang="vi">
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width, initial-scale=1">
                  <title>Hóa đơn #%s</title>
                  <style>
                    body { font: 15px/1.5 system-ui, sans-serif; color: #301f15; margin: 24px 16px; }
                    main { max-width: 42rem; margin: auto; }
                    h1 { margin: 0; font-size: 1.6rem; }
                    header { padding-bottom: 12px; border-bottom: 2px solid #9a6440; }
                    dl { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 6px 14px; }
                    dd { margin: 0; text-align: right; overflow-wrap: anywhere; }
                    table { border-collapse: collapse; width: 100%%; }
                    th, td { padding: 8px 6px; border-bottom: 1px solid #dac6b5; text-align: left; }
                    .amount { text-align: right; }
                    @media print { body { margin: 0; } tr { break-inside: avoid; } }
                  </style>
                </head>
                <body>
                  <main>
                    <header><strong>%s</strong><h1>Hóa đơn #%s</h1></header>
                    <dl>
                      <dt>Khách hàng</dt><dd>%s</dd>
                      <dt>Vị trí</dt><dd>%s</dd>
                      <dt>Thời gian</dt><dd>%s</dd>
                      <dt>Phương thức</dt><dd>%s</dd>
                      <dt>Voucher</dt><dd>%s</dd>
                    </dl>
                    <table>
                      <thead><tr><th>Món</th><th class="amount">SL</th><th class="amount">Thành tiền</th></tr></thead>
                      <tbody>%s</tbody>
                    </table>
                    <dl>
                      <dt>Tạm tính</dt><dd>%s</dd>
                      <dt>Giảm giá</dt><dd>%s</dd>
                      <dt><strong>Đã thanh toán</strong></dt><dd><strong>%s</strong></dd>
                      %s
                    </dl>
                  </main>
                </body>
                </html>
                """.formatted(invoice.getOrderId(), escape(StoreBrand.NAME), invoice.getOrderId(), escape(invoice.getCustomerName()),
                location, time == null ? "—" : TIME_FORMAT.format(time), method,
                invoice.getVoucherCode() == null || invoice.getVoucherCode().isBlank()
                        ? "Không áp dụng" : escape(invoice.getVoucherCode()),
                rows, money(currency, invoice.getTotalAmount()), money(currency, invoice.getDiscountAmount()),
                money(currency, invoice.getFinalAmount()), cash);
    }

    private static String money(NumberFormat currency, BigDecimal amount) {
        return currency.format(amount == null ? BigDecimal.ZERO : amount);
    }

    private static String escape(String text) {
        return text == null ? "—" : htmlEscape(text, StandardCharsets.UTF_8.name());
    }
}
