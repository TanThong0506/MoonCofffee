package danang_coffee_api.entity;

import danang_coffee_api.enums.DiscountType;
import danang_coffee_api.enums.VoucherScope;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.BatchSize;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

@Entity
@Table(name = "vouchers")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Voucher {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(nullable = false, unique = true, length = 50)
    private String code; // Mã nhập (VD: WELCOME10, GIAM20K)

    @Column(nullable = false)
    private String description; // Mô tả (VD: Giảm 10% cho khách mới)

    @Enumerated(EnumType.STRING)
    @Column(name = "discount_type", nullable = false)
    private DiscountType discountType; // Kiểu giảm: %, TIỀN, COMBO

    @Enumerated(EnumType.STRING)
    @Column(name = "voucher_scope", nullable = false)
    private VoucherScope voucherScope; // Phạm vi: TOÀN BILL, KHÁCH MỚI, SẢN PHẨM

    @ElementCollection
    @CollectionTable(name = "voucher_products", joinColumns = @JoinColumn(name = "voucher_id"))
    @Column(name = "product_id", nullable = false)
    @Builder.Default
    private Set<Integer> productIds = new HashSet<>();

    @Column(name = "discount_value", nullable = false, precision = 10, scale = 2)
    private BigDecimal discountValue; // Giá trị giảm (VD: 10 nếu là %, hoặc 20000 nếu là TIỀN)

    @Column(name = "max_discount_amount", precision = 10, scale = 2)
    private BigDecimal maxDiscountAmount; // Mức giảm tối đa (Dành cho % - VD: Giảm 10% tối đa 50k)

    @Column(name = "min_order_amount", precision = 10, scale = 2)
    private BigDecimal minOrderAmount; // Đơn tối thiểu để áp dụng

    @Column(name = "start_date")
    private LocalDateTime startDate;

    @Column(name = "end_date")
    private LocalDateTime endDate;

    @Column(name = "usage_limit")
    private Integer usageLimit; // Tổng số lượt sử dụng tối đa (VD: 100 lượt)

    @Column(name = "used_count")
    @Builder.Default
    private Integer usedCount = 0; // Số lượt đã dùng

    @Column(name = "is_active")
    @Builder.Default
    private Boolean isActive = true;

    @Column(name = "created_at", updatable = false)
    @CreationTimestamp
    private LocalDateTime createdAt;

    @Column(name = "target_rank")
    private String targetRank;

    @ElementCollection
    @CollectionTable(name = "voucher_target_ranks", joinColumns = @JoinColumn(name = "voucher_id"))
    @Column(name = "rank_name", nullable = false, length = 50)
    @BatchSize(size = 64)
    @Builder.Default
    private Set<String> targetRanks = new HashSet<>();

    @Builder.Default
    @Column(name = "allow_guest", nullable = false)
    private Boolean allowGuest = true;

    public Set<String> applicableRanks() {
        if (!targetRanks.isEmpty()) return targetRanks;
        String rank = targetRank == null ? "" : targetRank.trim().toUpperCase(Locale.ROOT);
        return rank.isEmpty() || "ALL".equals(rank) || "GUEST".equals(rank) ? Set.of() : Set.of(rank);
    }

    public boolean isGuestOnly() {
        return targetRanks.isEmpty() && targetRank != null && "GUEST".equalsIgnoreCase(targetRank.trim());
    }

    public void setRankAudience(Set<String> ranks) {
        targetRanks.clear();
        targetRanks.addAll(ranks);
        targetRank = targetRanks.stream().sorted().findFirst().orElse("ALL");
    }

    public static boolean appliesTo(Voucher voucher, Product product, Combo combo) {
        if (voucher != null && voucher.getVoucherScope() == VoucherScope.SPECIFIC_PRODUCT) {
            return combo == null && product != null && voucher.getProductIds().contains(product.getId());
        }
        return combo == null || Boolean.TRUE.equals(combo.getAllowVoucher());
    }
}
