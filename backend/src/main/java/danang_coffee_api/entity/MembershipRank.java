package danang_coffee_api.entity;

import jakarta.persistence.*;
import lombok.Data;
import java.math.BigDecimal;

@Entity
@Table(name = "membership_ranks")
@Data
public class MembershipRank {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;

    @Column(unique = true, nullable = false)
    private String rankName; // VD: BRONZE, SILVER, GOLD, VIP

    @Column(nullable = false)
    private BigDecimal minTotalSpent; // Mức tiền tối thiểu để đạt Rank này (VD: 5,000,000)

    private Integer discountPercent; // Ưu đãi giảm giá (VD: 5% cho GOLD, 10% cho VIP)
}