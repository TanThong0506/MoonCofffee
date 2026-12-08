package danang_coffee_api.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(name = "takeaway_order_history")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TakeawayOrderHistory {
    @Id
    @Column(name = "order_detail_id")
    private Integer id;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_detail_id")
    private OrderDetail invoice;

    @Column(name = "delivered_at", nullable = false)
    private LocalDateTime deliveredAt;

    public TakeawayOrderHistory(OrderDetail invoice, LocalDateTime deliveredAt) {
        this.invoice = invoice;
        this.deliveredAt = deliveredAt;
    }
}
