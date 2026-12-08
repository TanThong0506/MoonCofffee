package danang_coffee_api.service;

import danang_coffee_api.entity.MembershipRank;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.MembershipRankRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Comparator;
import java.util.List;

@Service
@RequiredArgsConstructor
public class MembershipService {
    private static final BigDecimal VND_PER_POINT = BigDecimal.valueOf(50_000);
    private final MembershipRankRepository ranks;

    public static long points(BigDecimal totalSpent) {
        return nonNegative(totalSpent).divide(VND_PER_POINT, 0, RoundingMode.DOWN).longValueExact();
    }

    public static long minimumPoints(MembershipRank rank) {
        return nonNegative(rank.getMinTotalSpent()).divide(VND_PER_POINT, 0, RoundingMode.UP).longValueExact();
    }

    public static BigDecimal spendForPoints(long points) {
        return VND_PER_POINT.multiply(BigDecimal.valueOf(points));
    }

    private static BigDecimal nonNegative(BigDecimal value) {
        return value == null ? BigDecimal.ZERO : value.max(BigDecimal.ZERO);
    }

    public List<MembershipRank> ranks() {
        return ranks.findAll().stream()
                .sorted(Comparator.comparing((MembershipRank rank) -> nonNegative(rank.getMinTotalSpent()))
                        .thenComparing(MembershipRank::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
    }

    public String rankFor(User customer) {
        return customer == null ? null : rankFor(customer.getTotalSpent(), ranks());
    }

    public String rankFor(BigDecimal totalSpent, List<MembershipRank> configuredRanks) {
        long points = points(totalSpent);
        for (int i = configuredRanks.size() - 1; i >= 0; i--) {
            MembershipRank rank = configuredRanks.get(i);
            if (minimumPoints(rank) <= points) return rank.getRankName();
        }
        return null;
    }
}
