package danang_coffee_api.controller.admin;

import danang_coffee_api.entity.MembershipRank;
import danang_coffee_api.repository.MembershipRankRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.MembershipService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.math.BigDecimal;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Objects;

@RestController
@RequestMapping("/api/v1/admin/ranks")
@RequiredArgsConstructor
@PreAuthorize("hasAnyRole('ADMIN', 'OWNER', 'MANAGER')")
public class AdminRankController {
    private final MembershipRankRepository ranks;
    private final VoucherRepository vouchers;
    private final MembershipService membership;
    private final AuditLogService audit;

    public record RankRequest(String rankName, BigDecimal minPoints, Integer discountPercent) {}

    public record RankResponse(Integer id, String rankName, long minPoints, Integer discountPercent) {
        static RankResponse from(MembershipRank rank) {
            return new RankResponse(rank.getId(), rank.getRankName(), MembershipService.minimumPoints(rank),
                    rank.getDiscountPercent());
        }
    }

    @GetMapping
    public List<RankResponse> getAllRanks() {
        return membership.ranks().stream().map(RankResponse::from).toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public RankResponse createRank(@RequestBody RankRequest request) {
        return saveRank(new MembershipRank(), request);
    }

    @PutMapping("/{id}")
    @Transactional
    public RankResponse updateRank(@PathVariable Integer id, @RequestBody RankRequest request) {
        return saveRank(requireRank(id), request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteRank(@PathVariable Integer id) {
        MembershipRank rank = requireRank(id);
        vouchers.disableForDeletedRank(rank.getRankName());
        for (var voucher : vouchers.findTargetingRank(rank.getRankName())) {
            var remaining = new HashSet<>(voucher.getTargetRanks());
            remaining.remove(rank.getRankName());
            if (remaining.isEmpty()) {
                voucher.setIsActive(false);
            } else {
                voucher.setRankAudience(remaining);
            }
        }
        ranks.delete(rank);
        audit.log("DELETE_MEMBERSHIP_RANK", "membership_ranks", id,
                "đã xóa hạng thành viên “" + rank.getRankName() + "”.", RankResponse.from(rank), null);
    }

    private MembershipRank requireRank(Integer id) {
        return ranks.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy hạng thành viên."));
    }

    private RankResponse saveRank(MembershipRank rank, RankRequest request) {
        String name = request.rankName() == null ? "" : request.rankName().trim().toUpperCase(Locale.ROOT);
        BigDecimal requestedPoints = request.minPoints();
        int discount = request.discountPercent() == null ? 0 : request.discountPercent();
        if (name.isEmpty() || name.length() > 50 || "ALL".equals(name) || "GUEST".equals(name)) {
            throw new IllegalArgumentException("Vui lòng nhập tên hạng hợp lệ, tối đa 50 ký tự.");
        }
        if (requestedPoints == null || requestedPoints.signum() < 0
                || requestedPoints.stripTrailingZeros().scale() > 0
                || requestedPoints.compareTo(BigDecimal.valueOf(Integer.MAX_VALUE)) > 0) {
            throw new IllegalArgumentException("Mốc hạng phải là số điểm nguyên từ 0 đến 2.147.483.647.");
        }
        long points = requestedPoints.longValueExact();
        if (discount < 0 || discount > 100) throw new IllegalArgumentException("Mức ưu đãi phải từ 0% đến 100%.");
        List<MembershipRank> others = membership.ranks().stream()
                .filter(other -> !Objects.equals(other.getId(), rank.getId())).toList();
        if (others.stream().anyMatch(other -> name.equalsIgnoreCase(other.getRankName()))) {
            throw new IllegalArgumentException("Tên hạng này đã tồn tại.");
        }
        boolean sameThreshold = rank.getId() != null && MembershipService.minimumPoints(rank) == points;
        if (!sameThreshold && others.stream().anyMatch(other -> MembershipService.minimumPoints(other) == points)) {
            throw new IllegalArgumentException("Mốc điểm này đã được dùng cho một hạng khác.");
        }

        RankResponse before = rank.getId() == null ? null : RankResponse.from(rank);
        String oldName = rank.getRankName();
        rank.setRankName(name);
        if (!sameThreshold) rank.setMinTotalSpent(MembershipService.spendForPoints(points));
        rank.setDiscountPercent(discount);
        ranks.saveAndFlush(rank);
        if (oldName != null && !oldName.equals(name)) {
            vouchers.renameTargetRank(oldName, name);
            for (var voucher : vouchers.findTargetingRank(oldName)) {
                var selected = new HashSet<>(voucher.getTargetRanks());
                selected.remove(oldName);
                selected.add(name);
                voucher.setRankAudience(selected);
            }
        }
        RankResponse saved = RankResponse.from(rank);
        String action = before == null ? "CREATE_MEMBERSHIP_RANK" : "UPDATE_MEMBERSHIP_RANK";
        String activity = before == null ? "đã tạo hạng thành viên" : "đã cập nhật hạng thành viên";
        audit.log(action, "membership_ranks", saved.id(),
                activity + " “" + name + "” (" + saved.minPoints() + " điểm).", before, saved);
        return saved;
    }
}
