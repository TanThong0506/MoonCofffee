package danang_coffee_api.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import danang_coffee_api.enums.OrderItemStatus;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "order_detail_items", indexes = @Index(name = "idx_detail_item_stock", columnList = "status, product_id, combo_id"))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class OrderDetailItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(name = "order_detail_id", insertable = false, updatable = false)
    private Integer orderDetailId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_detail_id")
    @JsonIgnore
    private OrderDetail orderDetail;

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

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price;

    @Column(length = 255)
    private String note;

    @Enumerated(EnumType.STRING)
    @Column(length = 50)
    private OrderItemStatus status; // PENDING, PREPARING, COMPLETED, CANCELLED

    @Column(name = "barista_id", insertable = false, updatable = false)
    private Long baristaId;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "barista_id")
    @JsonIgnoreProperties({"password", "hibernateLazyInitializer", "handler"})
    private User barista;

    @Column(name = "preparation_start_time")
    private LocalDateTime preparationStartTime;

    // ==========================================
    // DANH SÁCH TOPPING CỦA MÓN TRONG HÓA ĐƠN
    // ==========================================
    @Builder.Default
    @OneToMany(mappedBy = "orderDetailItem", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    private List<OrderDetailItemTopping> toppings = new ArrayList<>();

    public void addTopping(OrderDetailItemTopping itemTopping) {
        toppings.add(itemTopping);
        itemTopping.setOrderDetailItem(this);
    }

    public void removeTopping(OrderDetailItemTopping itemTopping) {
        toppings.remove(itemTopping);
        itemTopping.setOrderDetailItem(null);
    }
}
