package danang_coffee_api.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "takeaway_order_history_items")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class TakeawayOrderHistoryItem {
    @Id
    @Column(name = "order_detail_item_id")
    private Integer id;

    @MapsId
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_detail_item_id")
    private OrderDetailItem invoiceItem;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "order_detail_id")
    private TakeawayOrderHistory order;

    public TakeawayOrderHistoryItem(TakeawayOrderHistory order, OrderDetailItem invoiceItem) {
        this.order = order;
        this.invoiceItem = invoiceItem;
    }
}
