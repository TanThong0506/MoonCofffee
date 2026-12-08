package danang_coffee_api.repository;

import danang_coffee_api.entity.MembershipRank;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface MembershipRankRepository extends JpaRepository<MembershipRank, Integer> {
    boolean existsByRankNameIgnoreCase(String rankName);
}
