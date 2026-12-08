package danang_coffee_api.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.DynamicUpdate;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Entity
@DynamicUpdate
@Table(name = "products")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Product {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false, precision = 10, scale = 2)
    private BigDecimal price; // Giá gốc/giá niêm yết (hoặc giá nhỏ nhất)

    @Column(name = "image_url", columnDefinition = "TEXT")
    private String imageUrl;

    @Column(name = "is_available")
    private Boolean isAvailable;

    @Column(name = "stock_quantity")
    private Integer stockQuantity;

    @Column(name = "is_visible")
    private Boolean isVisible;

    @Column(name = "created_at", updatable = false)
    private LocalDateTime createdAt;

    @Column(name = "deleted_at")
    private LocalDateTime deletedAt;

    // ==========================================
    // QUAN HỆ NHIỀU - NHIỀU VỚI DANH MỤC
    // ==========================================
    @Builder.Default
    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
        name = "product_categories",
        joinColumns = @JoinColumn(name = "product_id"),
        inverseJoinColumns = @JoinColumn(name = "category_id")
    )
    private Set<Category> categories = new HashSet<>();

    // ==========================================
    // QUAN HỆ NHIỀU - NHIỀU VỚI TOPPING HỢP LỆ
    // ==========================================
    @Builder.Default
    @ManyToMany(fetch = FetchType.EAGER)
    @JoinTable(
        name = "product_toppings",
        joinColumns = @JoinColumn(name = "product_id"),
        inverseJoinColumns = @JoinColumn(name = "topping_id")
    )
    private Set<Topping> toppings = new HashSet<>();

    // ==========================================
    // KHÓA NGOẠI N-1 TỚI BẢNG PRODUCT_SIZES
    // ==========================================
    @Builder.Default
    @OneToMany(mappedBy = "product", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ProductSize> sizes = new ArrayList<>();

    // Helper methods quản lý 2 chiều (Bi-directional)
    public void addSize(ProductSize size) {
        sizes.add(size);
        size.setProduct(this);
    }

    public void removeSize(ProductSize size) {
        sizes.remove(size);
        size.setProduct(null);
    }

    public void addTopping(Topping topping) {
        toppings.add(topping);
        topping.getProducts().add(this);
    }

    public void removeTopping(Topping topping) {
        toppings.remove(topping);
        topping.getProducts().remove(this);
    }

    @PrePersist
    public void prePersist() {
        if (this.isAvailable == null) {
            this.isAvailable = true;
        }
        if (this.stockQuantity == null) {
            this.stockQuantity = 0;
        }
        if (this.isVisible == null) {
            this.isVisible = true;
        }
        if (this.createdAt == null) {
            this.createdAt = LocalDateTime.now();
        }
    }
}
