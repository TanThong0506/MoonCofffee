package danang_coffee_api.repository;

import danang_coffee_api.entity.Voucher;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface VoucherRepository extends JpaRepository<Voucher, Integer> {
    @Modifying
    @Query("UPDATE Voucher v SET v.targetRank = :newName WHERE UPPER(v.targetRank) = UPPER(:oldName) AND v.targetRanks IS EMPTY")
    int renameTargetRank(@Param("oldName") String oldName, @Param("newName") String newName);

    @Modifying
    @Query("UPDATE Voucher v SET v.isActive = false WHERE UPPER(v.targetRank) = UPPER(:rankName) AND v.targetRanks IS EMPTY")
    int disableForDeletedRank(@Param("rankName") String rankName);

    @Query("SELECT v FROM Voucher v WHERE :rankName MEMBER OF v.targetRanks")
    List<Voucher> findTargetingRank(@Param("rankName") String rankName);

    
    // === CÁC HÀM BỒ ĐÃ LÀM TỪ TRƯỚC ===
    Optional<Voucher> findByCode(String code);
    
    Optional<Voucher> findByCodeIgnoreCase(String code);
    
    boolean existsByCode(String code);

    // === HÀM MỚI BỔ SUNG ĐỂ TÌM VOUCHER HỢP LỆ CHO API ===
    @Query("SELECT v FROM Voucher v WHERE v.isActive = true " +
           "AND (v.startDate IS NULL OR v.startDate <= :now) " +
           "ORDER BY CASE WHEN v.endDate IS NULL OR v.endDate >= :now THEN 0 ELSE 1 END, v.id DESC")
    List<Voucher> findVisibleVouchers(@Param("now") LocalDateTime now);

    interface HeldUse {
        Integer getVoucherId();
        Long getUses();
    }

    @Query(value = """
            SELECT held.voucher_id AS voucherId, COUNT(*) AS uses
            FROM (
                SELECT orders.voucher_id FROM order_table orders
                WHERE orders.voucher_id IN (:voucherIds)
                  AND EXISTS (SELECT 1 FROM order_table_items item
                              WHERE item.order_table_id = orders.id AND item.status <> 'CANCELLED')
                UNION ALL
                SELECT bill.voucher_id FROM order_detail bill
                WHERE bill.voucher_id IN (:voucherIds) AND bill.payment_status = 'UNPAID'
                  AND EXISTS (SELECT 1 FROM order_detail_items item
                              WHERE item.order_detail_id = bill.id AND item.status <> 'CANCELLED')
                  AND (bill.order_type <> 'BOOKING' OR EXISTS (
                      SELECT 1 FROM bookings booking WHERE booking.order_detail_id = bill.id
                      AND booking.status IN ('PENDING', 'APPROVED', 'CANCEL_REQUESTED', 'COMPLETED')
                  ))
            ) held
            GROUP BY held.voucher_id
            """, nativeQuery = true)
    List<HeldUse> findHeldUses(@Param("voucherIds") Collection<Integer> voucherIds);
}
