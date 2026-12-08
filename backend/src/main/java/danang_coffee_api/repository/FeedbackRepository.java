package danang_coffee_api.repository;

import danang_coffee_api.dto.response.admin.FeedbackGroupResponse.ReviewItem;
import danang_coffee_api.dto.response.admin.ReviewableProductSearchResponse.ProductMatch;
import danang_coffee_api.entity.Feedback;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.enums.OrderItemStatus;

import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface FeedbackRepository extends JpaRepository<Feedback, Integer> {

    // =========================================================================
    // GIỮ NGUYÊN HÀM CŨ ĐỂ ADMIN XEM & XÓA SẢN PHẨM / ĐƠN HÀNG
    // =========================================================================
    @Query("SELECT DISTINCT f FROM Feedback f " +
           "JOIN FETCH f.orderDetail od " +
           "LEFT JOIN FETCH od.customer " +
           "WHERE f.productId = :productId OR (f.productId IS NULL AND f.comboId IS NULL AND EXISTS (" +
           "SELECT odi.id FROM OrderDetailItem odi WHERE odi.orderDetail = od AND odi.product.id = :productId " +
           "AND (odi.status IS NULL OR odi.status NOT IN (danang_coffee_api.enums.OrderItemStatus.CANCELLED, " +
           "danang_coffee_api.enums.OrderItemStatus.IN_CART)))) " +
           "ORDER BY f.createdAt DESC")
    List<Feedback> findFeedbacksByProductId(@Param("productId") Integer productId);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Transactional
    @Query("DELETE FROM Feedback f WHERE f.orderDetail.id = :orderDetailId")
    void deleteByOrderDetailId(@Param("orderDetailId") Integer orderDetailId);

    // =========================================================================
    // CÁC HÀM MỚI CHO LUỒNG ĐÁNH GIÁ & CHĂM SÓC KHÁCH HÀNG
    // =========================================================================
    boolean existsByOrderDetailId(Integer orderDetailId);

    Optional<Feedback> findByOrderDetailId(Integer orderDetailId);

    @Query("""
            SELECT NEW danang_coffee_api.dto.response.admin.ReviewableProductSearchResponse$ProductMatch(
                item.id, od.id, COALESCE(c.name, p.name), item.sizeName, customer.fullName,
                COALESCE(od.paymentTime, od.startTime))
            FROM OrderDetailItem item
            JOIN item.orderDetail od
            JOIN od.customer customer
            LEFT JOIN item.product p
            LEFT JOIN item.combo c
            WHERE od.paymentStatus = danang_coffee_api.enums.PaymentStatus.PAID
              AND item.status IN :readyStatuses
              AND LOWER(COALESCE(c.name, p.name)) LIKE LOWER(:pattern) ESCAPE '!'
              AND NOT EXISTS (SELECT f.id FROM Feedback f WHERE f.orderDetail = od)
              AND NOT EXISTS (SELECT other.id FROM OrderDetailItem other WHERE other.orderDetail = od
                  AND (other.status IS NULL OR (other.status NOT IN :readyStatuses
                    AND other.status <> danang_coffee_api.enums.OrderItemStatus.CANCELLED)))
            ORDER BY COALESCE(od.paymentTime, od.startTime) DESC, od.id DESC, item.id ASC
            """)
    Slice<ProductMatch> searchReviewableProducts(@Param("pattern") String pattern,
                                                @Param("readyStatuses") Collection<OrderItemStatus> readyStatuses,
                                                Pageable page);

    interface OrderRating {
        Integer getOrderId();
        Integer getRating();
    }

    @Query("""
            SELECT f.orderDetail.id AS orderId, MAX(f.rating) AS rating
            FROM Feedback f WHERE f.orderDetail.id IN :orderIds
            GROUP BY f.orderDetail.id
            """)
    List<OrderRating> findRatingsForOrders(Collection<Integer> orderIds);

    @Query("""
            SELECT NEW danang_coffee_api.dto.response.admin.FeedbackGroupResponse$ReviewItem(
                f.id, f.rating, f.createdAt, COALESCE(f.productId, p.id), COALESCE(reviewedProduct.name, p.name),
                COALESCE(f.comboId, c.id), COALESCE(reviewedCombo.name, c.name))
            FROM Feedback f
            JOIN f.orderDetail od
            LEFT JOIN od.items i ON f.productId IS NULL AND f.comboId IS NULL AND
                (i.status IS NULL OR i.status NOT IN
                (danang_coffee_api.enums.OrderItemStatus.CANCELLED, danang_coffee_api.enums.OrderItemStatus.IN_CART))
            LEFT JOIN i.product p
            LEFT JOIN i.combo c
            LEFT JOIN Product reviewedProduct ON reviewedProduct.id = f.productId
            LEFT JOIN Combo reviewedCombo ON reviewedCombo.id = f.comboId
            WHERE (:fromTime IS NULL OR f.createdAt >= :fromTime)
              AND (:untilTime IS NULL OR f.createdAt < :untilTime)
              AND (:itemType IS NULL
                OR (:itemType = 'PRODUCT' AND COALESCE(f.productId, p.id) = :itemId)
                OR (:itemType = 'COMBO' AND COALESCE(f.productId, p.id) IS NULL AND COALESCE(f.comboId, c.id) = :itemId)
                OR (:itemType = 'OTHER' AND f.productId IS NULL AND f.comboId IS NULL AND NOT EXISTS (
                    SELECT linked.id FROM OrderDetailItem linked
                    WHERE linked.orderDetail = od
                      AND (linked.product IS NOT NULL OR linked.combo IS NOT NULL)
                      AND (linked.status IS NULL OR linked.status NOT IN
                        (danang_coffee_api.enums.OrderItemStatus.CANCELLED, danang_coffee_api.enums.OrderItemStatus.IN_CART))
                )))
            ORDER BY f.createdAt DESC, f.id DESC
            """)
    List<ReviewItem> findReviewItems(
            @Param("fromTime") LocalDateTime fromTime,
            @Param("untilTime") LocalDateTime untilTime,
            @Param("itemType") String itemType,
            @Param("itemId") Integer itemId
    );

    @Query("""
            SELECT f FROM Feedback f
            JOIN FETCH f.orderDetail od
            LEFT JOIN FETCH od.customer
            WHERE f.id IN :ids
            ORDER BY f.createdAt DESC, f.id DESC
            """)
    List<Feedback> findWithCustomers(@Param("ids") Collection<Integer> ids);

    @Query("SELECT odi FROM OrderDetailItem odi " +
           "LEFT JOIN FETCH odi.product " +
           "LEFT JOIN FETCH odi.combo " +
           "WHERE odi.orderDetail.id = :orderDetailId ORDER BY odi.id ASC")
    List<OrderDetailItem> findItemsByOrderDetailId(@Param("orderDetailId") Integer orderDetailId);

    @Query(value = """
        SELECT p.*
        FROM products p
        INNER JOIN (
            SELECT odi.product_id AS product_id,
                   AVG(f.rating) AS avg_rating,
                   COUNT(DISTINCT f.id) AS review_count
            FROM order_detail_items odi
            INNER JOIN feedbacks f ON f.order_detail_id = odi.order_detail_id
                AND f.combo_id IS NULL AND (f.product_id IS NULL OR f.product_id = odi.product_id)
            WHERE odi.status IS NULL OR odi.status NOT IN ('CANCELLED', 'IN_CART')
            GROUP BY odi.product_id
            HAVING COUNT(DISTINCT f.id) > 0
        ) stats ON p.id = stats.product_id
        WHERE p.deleted_at IS NULL
          AND p.is_available = 1
          AND (p.is_visible IS NULL OR p.is_visible = 1)
        ORDER BY stats.avg_rating DESC, stats.review_count DESC, p.created_at DESC
        LIMIT :limit
    """, nativeQuery = true)
    List<Product> findTopRatedProducts(@Param("limit") int limit);
}
