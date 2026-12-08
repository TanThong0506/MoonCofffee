package danang_coffee_api.repository;

import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.enums.OrderItemStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.math.BigDecimal;
import java.util.List;

@Repository
public interface OrderDetailItemRepository extends JpaRepository<OrderDetailItem, Integer> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT item FROM OrderDetailItem item WHERE item.orderDetail.id = :orderId ORDER BY item.id")
    List<OrderDetailItem> findForTakeawayFulfillment(@Param("orderId") Integer orderId);

    interface DailyProductSale {
        String getSaleDate();
        Integer getProductId();
        Integer getComboId();
        String getProductName();
        Long getTotalQuantity();
        BigDecimal getTotalRevenue();
    }

    @Query(value = """
        SELECT CAST(DATE(COALESCE(od.payment_time, od.start_time)) AS CHAR) AS saleDate,
               p.id AS productId, c.id AS comboId,
               COALESCE(p.name, CONCAT('Combo · ', c.name)) AS productName,
               CAST(SUM(odi.quantity) AS SIGNED) AS totalQuantity,
               SUM(odi.price * odi.quantity) AS totalRevenue
        FROM order_detail_items odi
        JOIN order_detail od ON od.id = odi.order_detail_id
        LEFT JOIN products p ON p.id = odi.product_id
        LEFT JOIN combos c ON c.id = odi.combo_id
        WHERE od.payment_status IN ('PAID', 'PAID_ADVANCE')
          AND (odi.status IS NULL OR odi.status NOT IN ('CANCELLED', 'IN_CART'))
          AND (p.id IS NOT NULL OR c.id IS NOT NULL)
          AND COALESCE(od.payment_time, od.start_time) BETWEEN :start AND :end
        GROUP BY saleDate, p.id, p.name, c.id, c.name
        """, nativeQuery = true)
    List<DailyProductSale> getDailyProductSales(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    // 2. DÙNG CHO PHA CHẾ (BARISTA): Lấy danh sách món theo status (kèm area & customer)
    @Query("SELECT DISTINCT odi FROM OrderDetailItem odi " +
           "LEFT JOIN FETCH odi.orderDetail od " +
           "LEFT JOIN FETCH od.table t " +
           "LEFT JOIN FETCH t.area " +
           "LEFT JOIN FETCH od.customer " +
           "LEFT JOIN FETCH odi.product p " +
           "LEFT JOIN FETCH odi.barista b " +
           "WHERE odi.status IN :statuses " +
           "ORDER BY odi.id ASC")
    List<OrderDetailItem> findByStatusIn(@Param("statuses") List<OrderItemStatus> statuses);

    // 3. LẤY MÓN XẾP THEO ID TĂNG DẦN (JOIN FETCH đầy đủ tránh lỗi Lazy 500 & N+1)
    @Query("SELECT DISTINCT odi FROM OrderDetailItem odi " +
           "LEFT JOIN FETCH odi.orderDetail od " +
           "LEFT JOIN FETCH od.table t " +
           "LEFT JOIN FETCH t.area " +
           "LEFT JOIN FETCH od.customer " +
           "LEFT JOIN FETCH odi.product p " +
           "LEFT JOIN FETCH odi.barista b " +
           "WHERE odi.status <> danang_coffee_api.enums.OrderItemStatus.IN_CART " +
           "AND (od.orderType IS NULL OR od.orderType <> danang_coffee_api.enums.OrderType.TAKEAWAY " +
           "OR od.paymentStatus = danang_coffee_api.enums.PaymentStatus.PAID) " +
           "AND EXISTS (SELECT active.id FROM OrderDetailItem active " +
           "WHERE active.orderDetail.id = odi.orderDetail.id AND active.status IN :statuses) " +
           "ORDER BY odi.id ASC")
    List<OrderDetailItem> findItemsInActiveBills(@Param("statuses") List<OrderItemStatus> statuses);

    // 4. Cập nhật hàng loạt trạng thái món theo Order ID
    @Modifying
    @Query("UPDATE OrderDetailItem odi " +
           "SET odi.status = :newStatus " +
           "WHERE odi.orderDetail.id = :orderId AND odi.status = :oldStatus")
    void updateStatusByOrderId(@Param("orderId") Integer orderId,
                               @Param("oldStatus") OrderItemStatus oldStatus,
                               @Param("newStatus") OrderItemStatus newStatus);

    // 5. TÍNH TỔNG SỐ LƯỢNG MÓN KHÁCH ĐÃ MUA
    @Query("SELECT COALESCE(SUM(odi.quantity), 0) " +
           "FROM OrderDetailItem odi " +
           "WHERE odi.orderDetail.customer.id = :userId " +
           "AND odi.orderDetail.paymentStatus = danang_coffee_api.enums.PaymentStatus.PAID " +
           "AND odi.status IN (danang_coffee_api.enums.OrderItemStatus.COMPLETED, danang_coffee_api.enums.OrderItemStatus.SERVED)")
    Integer countTotalProductsPurchasedByUserId(@Param("userId") Long userId);

    // 6. Lấy danh sách các món theo ID Hóa đơn
    List<OrderDetailItem> findByOrderDetail_Id(Integer orderDetailId);
}
