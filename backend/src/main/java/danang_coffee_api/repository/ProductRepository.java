package danang_coffee_api.repository;

import danang_coffee_api.dto.response.admin.ProductRankingEntry;
import danang_coffee_api.entity.Product;
import danang_coffee_api.enums.PaymentStatus;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Collection;

@Repository
public interface ProductRepository extends JpaRepository<Product, Integer> {
    List<Product> findByDeletedAtIsNullOrderByNameAsc();

    @Query("""
            SELECT new danang_coffee_api.dto.response.admin.ProductRankingEntry(p.id, p.name, p.isAvailable, p.imageUrl)
            FROM Product p WHERE p.deletedAt IS NULL ORDER BY p.name, p.id
            """)
    List<ProductRankingEntry> findRankingCatalog();

    interface ReservedStock {
        Integer getProductId();
        Long getUnits();
    }

    @Query(value = """
            SELECT COALESCE(pending.product_id, component.product_id) AS productId,
                   SUM(pending.quantity * COALESCE(component.quantity, 1)) AS units
            FROM (
                SELECT product_id, combo_id, quantity FROM order_table_items
                WHERE status IN ('IN_CART', 'AWAITING_CONFIRMATION', 'PENDING', 'PREPARING')
                UNION ALL
                SELECT item.product_id, item.combo_id, item.quantity
                FROM order_detail_items item JOIN order_detail bill ON bill.id = item.order_detail_id
                WHERE item.status IN ('IN_CART', 'AWAITING_CONFIRMATION', 'PENDING', 'PREPARING')
                  AND bill.id <> :replacedBill
                  AND (bill.order_type <> 'BOOKING' OR EXISTS (
                      SELECT 1 FROM bookings booking WHERE booking.order_detail_id = bill.id
                      AND booking.status IN ('PENDING', 'APPROVED', 'CANCEL_REQUESTED', 'COMPLETED')
                  ))
            ) pending
            LEFT JOIN combo_items component ON component.combo_id = pending.combo_id AND pending.product_id IS NULL
            WHERE COALESCE(pending.product_id, component.product_id) IN (:productIds)
            GROUP BY COALESCE(pending.product_id, component.product_id)
            """, nativeQuery = true)
    List<ReservedStock> findReservedStock(@Param("productIds") Collection<Integer> productIds,
                                         @Param("replacedBill") int replacedBill);

    // ADMIN QUẢN LÝ
    @Query("SELECT DISTINCT p FROM Product p LEFT JOIN FETCH p.categories LEFT JOIN FETCH p.sizes")
    List<Product> findAllWithDetails();

    @Query(
        value = "SELECT DISTINCT p FROM Product p LEFT JOIN FETCH p.categories",
        countQuery = "SELECT COUNT(p) FROM Product p"
    )
    Page<Product> findAllAdminProducts(Pageable pageable);
    
    @Query("SELECT DISTINCT p FROM Product p LEFT JOIN FETCH p.categories LEFT JOIN FETCH p.sizes WHERE p.deletedAt IS NOT NULL")
    List<Product> findSoftDeletedProducts();

    @Modifying
    @Query("UPDATE Product p SET p.isAvailable = :isAvailable WHERE p.id = :id")
    void updateAvailability(@Param("id") Integer id, @Param("isAvailable") Boolean isAvailable);

    // PUBLIC / KHÁCH HÀNG
    @Query("""
            SELECT p.id FROM Product p
            WHERE p.deletedAt IS NULL AND p.isAvailable = true
              AND (p.isVisible IS NULL OR p.isVisible = true)
            """)
    List<Integer> findPublicProductIds();

    @Query("SELECT DISTINCT p FROM Product p LEFT JOIN FETCH p.categories LEFT JOIN FETCH p.sizes WHERE p.deletedAt IS NULL AND p.isAvailable = true")
    List<Product> findByDeletedAtIsNullAndIsAvailableTrue();

    @Query("""
            SELECT p FROM Product p
            WHERE p.deletedAt IS NULL AND p.isAvailable = true
              AND (p.isVisible IS NULL OR p.isVisible = true)
            """)
    List<Product> findPublicProducts(Pageable pageable);

    @Query("SELECT DISTINCT p FROM Product p LEFT JOIN FETCH p.categories LEFT JOIN FETCH p.sizes JOIN p.categories c WHERE c.id = :categoryId AND p.deletedAt IS NULL AND p.isAvailable = true")
    List<Product> findByCategoryIdAndDeletedAtIsNullAndIsAvailableTrue(@Param("categoryId") Integer categoryId);

    @Query("""
            SELECT p FROM OrderDetailItem item JOIN item.product p
            WHERE item.orderDetail.paymentStatus IN :paidStatuses
              AND (item.status IS NULL OR item.status NOT IN
                   (danang_coffee_api.enums.OrderItemStatus.CANCELLED, danang_coffee_api.enums.OrderItemStatus.IN_CART))
              AND p.deletedAt IS NULL AND p.isAvailable = true
              AND (p.isVisible IS NULL OR p.isVisible = true)
            GROUP BY p
            HAVING SUM(item.quantity) > 0
            ORDER BY SUM(item.quantity) DESC, p.id ASC
            """)
    List<Product> findTopBestSellers(@Param("paidStatuses") Collection<PaymentStatus> paidStatuses, Pageable pageable);

    Page<Product> findByCategories_IdAndDeletedAtIsNullAndIsAvailableTrue(Integer categoryId, Pageable pageable);

    Page<Product> findByNameContainingIgnoreCaseAndDeletedAtIsNullAndIsAvailableTrue(String keyword, Pageable pageable);

    // THỐNG KÊ & CHỐNG N+1
    @Query("SELECT COALESCE(SUM(odi.quantity), 0L) FROM OrderDetailItem odi WHERE odi.product.id = :productId")
    Long getTotalSoldByProductId(@Param("productId") Integer productId);

    interface ProductReviewStat {
        Integer getProductId();
        Long getTotalReviews();
        Double getAverageRating();
    }

    String MATCH_PRODUCT_REVIEW = """
        f.productId = p.id OR (f.productId IS NULL AND f.comboId IS NULL AND EXISTS (
            SELECT item.id FROM OrderDetailItem item WHERE item.orderDetail = f.orderDetail AND item.product = p
              AND (item.status IS NULL OR item.status NOT IN
                (danang_coffee_api.enums.OrderItemStatus.CANCELLED, danang_coffee_api.enums.OrderItemStatus.IN_CART))))
        """;

    @Query("SELECT p.id AS productId, COUNT(f.id) AS totalReviews, COALESCE(AVG(f.rating), 0.0) AS averageRating " +
           "FROM Product p JOIN Feedback f ON (" + MATCH_PRODUCT_REVIEW + ") " +
           "WHERE p.id IN :productIds GROUP BY p.id")
    List<ProductReviewStat> getReviewStatsByProductIds(@Param("productIds") List<Integer> productIds);

    interface ProductSalesStat {
        Integer getProductId();
        Long getTotalSold();
    }

    @Query("SELECT odi.product.id AS productId, SUM(odi.quantity) AS totalSold " +
           "FROM OrderDetailItem odi " +
           "WHERE odi.product.id IN :productIds " +
           "GROUP BY odi.product.id")
    List<ProductSalesStat> getSalesStatsByProductIds(@Param("productIds") List<Integer> productIds);
    @Query("""
        SELECT p
        FROM Product p
        JOIN Feedback f ON (
        """ + MATCH_PRODUCT_REVIEW + """
        )
        WHERE p.deletedAt IS NULL
          AND p.isAvailable = true
          AND (p.isVisible IS NULL OR p.isVisible = true)
        GROUP BY p
        HAVING COUNT(DISTINCT f.id) > 0
        ORDER BY AVG(f.rating) DESC, COUNT(DISTINCT f.id) DESC, p.createdAt DESC
    """)
    List<Product> findTopRatedProducts(Pageable pageable);
}
