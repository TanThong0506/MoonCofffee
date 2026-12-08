package danang_coffee_api.entity;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import danang_coffee_api.enums.OrderItemStatus;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "order_table_items", indexes = @Index(name = "idx_table_item_stock", columnList = "status, product_id, combo_id"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class OrderTableItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_table_id", nullable = false)
    @JsonIgnoreProperties({"items", "hibernateLazyInitializer", "handler"})
    private OrderTable orderTable;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "product_id", nullable = true)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    private Product product;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "combo_id", nullable = true)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
    private Combo combo;

    @Column(name = "size_name", length = 50)
    private String sizeName;

    @Column(nullable = false)
    private Integer quantity;

    @Column(name = "current_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal currentPrice;

    @Column(length = 255)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(length = 50)
    private OrderItemStatus status;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "barista_id")
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler", "password"})
    private User barista;

    @Column(name = "preparation_start_time")
    private LocalDateTime preparationStartTime;

    // ==========================================
    // DANH SÁCH TOPPING CỦA MÓN ĐANG MỞ TẠI BÀN
    // ==========================================
    @Builder.Default
    @OneToMany(mappedBy = "orderTableItem", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private List<OrderTableItemTopping> toppings = new ArrayList<>();

    public void addTopping(OrderTableItemTopping itemTopping) {
        toppings.add(itemTopping);
        itemTopping.setOrderTableItem(this);
    }

    public void removeTopping(OrderTableItemTopping itemTopping) {
        toppings.remove(itemTopping);
        itemTopping.setOrderTableItem(null);
    }

    @PrePersist
    public void prePersist() {
        if (this.status == null) {
            this.status = OrderItemStatus.PENDING;
        }
    }
}
