package danang_coffee_api.repository;

import danang_coffee_api.entity.CashVoucher;
import danang_coffee_api.enums.CashVoucherStatus;
import danang_coffee_api.enums.VoucherType;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface CashVoucherRepository extends JpaRepository<CashVoucher, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT c FROM CashVoucher c WHERE c.id = :id")
    Optional<CashVoucher> findByIdForReview(@Param("id") Long id);

    // Chỉ tính tổng tiền các phiếu ĐÃ DUYỆT (APPROVED) phục vụ cho Dashboard
    @Query("SELECT COALESCE(SUM(c.amount), 0) FROM CashVoucher c " +
           "WHERE c.voucherType = :type " +
           "AND c.status = danang_coffee_api.enums.CashVoucherStatus.APPROVED " +
           "AND c.createdAt BETWEEN :start AND :end")
    BigDecimal sumAmountByTypeAndDate(
            @Param("type") VoucherType type,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    // Lấy toàn bộ phiếu mới nhất lên đầu (khi Admin không chọn ngày cụ thể)
    List<CashVoucher> findAllByOrderByCreatedAtDesc();

    // Đếm số phiếu theo trạng thái (hiển thị số phiếu PENDING chờ duyệt)
    long countByStatus(CashVoucherStatus status);

    // Giữ nguyên 2 hàm cũ lọc theo khoảng thời gian
    @EntityGraph(attributePaths = {"creator", "approvedBy"})
    List<CashVoucher> findByCreatedAtBetweenOrderByCreatedAtDesc(LocalDateTime start, LocalDateTime end);

    Optional<CashVoucher> findByIdAndCreatedAtBetween(Long id, LocalDateTime start, LocalDateTime end);

    List<CashVoucher> findByVoucherTypeAndCreatedAtBetweenOrderByCreatedAtDesc(
            VoucherType voucherType, LocalDateTime start, LocalDateTime end);
}
