package danang_coffee_api.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "bookings")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Booking {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "booking_time", nullable = false)
    private LocalDateTime bookingTime;

    @Column(name = "number_of_people")
    private Integer numberOfPeople;

    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "customer_name", length = 100)
    private String customerName;

    @Column(name = "customer_phone", length = 20)
    private String customerPhone;

    @Column(name = "expected_end_time")
    private LocalDateTime expectedEndTime;

    @Column(name = "note", columnDefinition = "TEXT")
    private String note;

    @Column(name = "cancel_reason", length = 500)
    private String cancelReason;

    @Column(name = "has_pending_item_update")
    @Builder.Default
    private Boolean hasPendingItemUpdate = false;

    @Column(name = "pending_update_payload", columnDefinition = "LONGTEXT")
    private String pendingUpdatePayload;

    @Enumerated(EnumType.STRING)
    @Column(name = "status")
    @Builder.Default
    private BookingStatus status = BookingStatus.PENDING;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id")
    private User customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "table_id")
    private CoffeeTable table;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_booking_id")
    private Booking groupBooking;

    @Column(name = "group_size")
    private Integer groupSize;

    @JsonIgnore
    public boolean belongsToGroup() {
        return groupBooking != null || groupSize != null;
    }

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_status")
    @Builder.Default
    private PaymentStatus paymentStatus = PaymentStatus.UNPAID;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_detail_id", unique = true)
    private OrderDetail orderDetail;

    @Column(name = "is_locked")
    @Builder.Default
    private Boolean isLocked = false;

    @Column(name = "is_prepaid")
    @Builder.Default
    private Boolean isPrepaid = false;

    @Column(name = "is_reminded")
    @Builder.Default
    private Boolean isReminded = false;

    @Column(name = "preparation_released_at")
    private LocalDateTime preparationReleasedAt;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method")
    @Builder.Default
    private PaymentMethod paymentMethod = PaymentMethod.CASH;

    @Column(name = "paypal_order_id", length = 100)
    private String paypalOrderId;

    @Column(name = "total_amount", precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal totalAmount = BigDecimal.ZERO;

    @Column(name = "discount_amount", precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "final_amount", precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal finalAmount = BigDecimal.ZERO;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "voucher_id")
    private Voucher voucher;

    @JsonIgnore
    public boolean isUnpaidPayPalBooking() {
        if (paymentMethod != PaymentMethod.PAYPAL) {
            return false;
        }
        PaymentStatus effectiveStatus = orderDetail != null && orderDetail.getPaymentStatus() != null
                ? orderDetail.getPaymentStatus() : paymentStatus;
        return effectiveStatus != PaymentStatus.PAID && effectiveStatus != PaymentStatus.PAID_ADVANCE;
    }
}
