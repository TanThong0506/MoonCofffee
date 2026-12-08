package danang_coffee_api.entity;

import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "order_detail")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"}) 
@Builder
public class OrderDetail {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Enumerated(EnumType.STRING)
    @Column(name = "order_type", length = 50, nullable = false)
    private OrderType orderType;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "table_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ToString.Exclude
    private CoffeeTable table;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "cashier_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ToString.Exclude
    private User cashier;

    @Column(name = "cash_received", precision = 14, scale = 2)
    private BigDecimal cashReceived;

    @Column(name = "cash_change", precision = 14, scale = 2)
    private BigDecimal cashChange;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "waiter_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ToString.Exclude
    private User waiter;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id", nullable = true)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ToString.Exclude
    private User customer;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "invoice_email", length = 254)
    private String invoiceEmail;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "voucher_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ToString.Exclude
    private Voucher voucher;

    @Column(name = "discount_percent", precision = 5, scale = 2)
    private BigDecimal discountPercent;

    @Column(name = "total_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalAmount;

    @Column(name = "final_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal finalAmount;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "invoice_pricing")
    private InvoicePricingSnapshot invoicePricing;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method", length = 50)
    private PaymentMethod paymentMethod;

    @Column(name = "cash_requested")
    @Builder.Default
    private Boolean cashRequested = false;

    public boolean hasCashPaymentRequest() {
        return table != null && paymentStatus == PaymentStatus.UNPAID && paymentMethod == PaymentMethod.CASH
                && paypalOrderId == null
                && (Boolean.TRUE.equals(cashRequested)
                    || (cashRequested == null && table.getStatus() == danang_coffee_api.enums.TableStatus.PAYMENT_REQUESTED));
    }

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_status")
    private PaymentStatus paymentStatus;

    @Column(columnDefinition = "TEXT")
    private String note;

    @Column(name = "start_time", nullable = false)
    private LocalDateTime startTime;

    // Mã PayPal do server tạo; không lấy từ frontend để ghi nhận PAID.
    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "paypal_order_id", length = 100, unique = true)
    private String paypalOrderId;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "paypal_capture_id", length = 100, unique = true)
    private String paypalCaptureId;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "paypal_expected_vnd", precision = 10, scale = 2)
    private BigDecimal paypalExpectedVnd;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "paypal_expected_usd", precision = 12, scale = 2)
    private BigDecimal paypalExpectedUsd;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "paypal_approve_url", length = 2048)
    private String paypalApproveUrl;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "paypal_created_at")
    private LocalDateTime paypalCreatedAt;

    @Column(name = "payment_time")
    private LocalDateTime paymentTime;

    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "takeaway_access_hash", length = 64)
    private String takeawayAccessHash;

    @Column(name = "takeaway_confirmed_at")
    private LocalDateTime takeawayConfirmedAt;

    public boolean isAwaitingTakeawayConfirmation() {
        return orderType == OrderType.TAKEAWAY && takeawayAccessHash != null && takeawayConfirmedAt == null;
    }
    
    @OneToMany(mappedBy = "orderDetail", cascade = CascadeType.ALL, orphanRemoval = true)
    @ToString.Exclude
    private List<OrderDetailItem> items;

    @PrePersist
    public void prePersist() {
        if (this.startTime == null) this.startTime = LocalDateTime.now();
        if (this.discountPercent == null) {
            this.discountPercent = BigDecimal.ZERO;
        }
        if (this.paymentMethod == null && this.takeawayAccessHash == null) {
            this.paymentMethod = PaymentMethod.CASH;
        }
        if (this.paymentStatus == null) {
            this.paymentStatus = PaymentStatus.UNPAID; 
        }
        if (this.totalAmount == null) {
            this.totalAmount = BigDecimal.ZERO;
        }
        if (this.finalAmount == null) {
            this.finalAmount = BigDecimal.ZERO;
        }
    }
}
