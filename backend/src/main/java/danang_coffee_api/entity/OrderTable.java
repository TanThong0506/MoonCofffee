package danang_coffee_api.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import danang_coffee_api.enums.OrderType;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "order_table")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class OrderTable {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Enumerated(EnumType.STRING)
    @Column(name = "order_type", length = 50, nullable = false)
    private OrderType orderType;

    @Column(name = "start_time", updatable = false)
    @CreationTimestamp
    private LocalDateTime startTime;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "table_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ToString.Exclude
    private CoffeeTable table;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "server_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "password"})
    @ToString.Exclude
    private User server;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "customer_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "password"})
    @ToString.Exclude
    private User customer;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "voucher_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    @ToString.Exclude
    private Voucher voucher;

    @Builder.Default
    @OneToMany(mappedBy = "orderTable", cascade = CascadeType.ALL, orphanRemoval = true)
    @ToString.Exclude
    private List<OrderTableItem> items = new ArrayList<>();

    public void addItem(OrderTableItem item) {
        items.add(item);
        item.setOrderTable(this);
    }

    public void removeItem(OrderTableItem item) {
        items.remove(item);
        item.setOrderTable(null);
    }

    @PrePersist
    public void prePersist() {
        if (this.orderType == null) {
            this.orderType = OrderType.DINE_IN;
        }
        if (this.startTime == null) {
            this.startTime = LocalDateTime.now();
        }
    }
}