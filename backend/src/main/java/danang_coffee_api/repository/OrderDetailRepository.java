package danang_coffee_api.repository;

import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.enums.PaymentStatus;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface OrderDetailRepository extends JpaRepository<OrderDetail, Integer> {

    Optional<OrderDetail> findFirstByTableIdOrderByIdDesc(Integer tableId);

    Optional<OrderDetail> findFirstByTableIdAndPaymentStatusNotOrderByStartTimeDesc(Integer tableId, PaymentStatus paymentStatus);

    Optional<OrderDetail> findFirstByTableIdAndPaymentStatusOrderByIdDesc(Integer tableId, PaymentStatus paymentStatus);

    @Query("""
            SELECT od FROM OrderDetail od
            WHERE od.customer.id = :customerId AND od.paymentStatus IN :paymentStatuses
              AND (:reviewed IS NULL
                  OR (:reviewed = true AND EXISTS (SELECT f.id FROM Feedback f WHERE f.orderDetail = od))
                  OR (:reviewed = false AND NOT EXISTS (SELECT f.id FROM Feedback f WHERE f.orderDetail = od)))
            ORDER BY CASE WHEN od.id = :highlightedId THEN 0 ELSE 1 END, od.startTime DESC, od.id DESC
            """)
    Slice<OrderDetail> findCustomerHistory(Long customerId, Collection<PaymentStatus> paymentStatuses,
            Boolean reviewed, Integer highlightedId, Pageable pageable);

    List<OrderDetail> findByTableIdAndPaymentStatusInAndStartTimeGreaterThanEqualOrderByIdDesc(
            Integer tableId, Collection<PaymentStatus> paymentStatuses, LocalDateTime startTime
    );

    List<OrderDetail> findByTableIdAndStartTimeGreaterThanEqualOrderByStartTimeDesc(
            Integer tableId, LocalDateTime sessionStartTime
    );

    interface InvoiceProjection {
        Integer getId();
        String getOrderType();
        String getPaymentMethod();
        String getPaymentStatus();
        LocalDateTime getStartTime();
        LocalDateTime getPaymentTime();
        BigDecimal getTotalAmount();
        BigDecimal getDiscountPercent();
        BigDecimal getFinalAmount();
        String getNote();
        String getCustomerName();
        String getCustomerPhone();
        String getTableName();
        String getAreaName();
        String getCashierName();
        String getWaiterName();
        String getVoucherCode();
        BigDecimal getCashReceived();
        BigDecimal getCashChange();
        String getPaymentReference();
    }

    interface InvoiceItemProjection {
        Integer getId();
        Integer getProductId();
        Integer getComboId();
        String getProductName();
        String getProductImage();
        String getSizeName();
        Integer getQuantity();
        BigDecimal getPrice();
        String getStatus();
        String getNote();
        String getBaristaName();
    }

    @Query(value = """
        SELECT * FROM order_detail od
        WHERE od.payment_status IN ('PAID', 'PAID_ADVANCE')
          AND COALESCE(od.payment_time, od.start_time) BETWEEN :start AND :end
        ORDER BY COALESCE(od.payment_time, od.start_time) DESC
    """, nativeQuery = true)
    List<OrderDetail> findPaidOrdersBetweenDesc(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    @Query(value = """
        SELECT * FROM order_detail od
        WHERE od.payment_status IN ('PAID', 'PAID_ADVANCE')
          AND COALESCE(od.payment_time, od.start_time) BETWEEN :start AND :end
        ORDER BY COALESCE(od.payment_time, od.start_time) ASC
    """, nativeQuery = true)
    List<OrderDetail> findPaidOrdersBetweenAsc(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    @Query(value = """
        SELECT 
            od.id AS id,
            od.order_type AS orderType,
            od.payment_method AS paymentMethod,
            od.payment_status AS paymentStatus,
            od.start_time AS startTime,
            od.payment_time AS paymentTime,
            od.total_amount AS totalAmount,
            od.discount_percent AS discountPercent,
            od.final_amount AS finalAmount,
            od.note AS note,
            c.full_name AS customerName,
            c.phone AS customerPhone,
            t.table_name AS tableName,
            ca.full_name AS cashierName,
            w.full_name AS waiterName,
            v.code AS voucherCode
        FROM order_detail od
        LEFT JOIN users c ON od.customer_id = c.id
        LEFT JOIN tables t ON od.table_id = t.id
        LEFT JOIN users ca ON od.cashier_id = ca.id
        LEFT JOIN users w ON od.waiter_id = w.id
        LEFT JOIN vouchers v ON od.voucher_id = v.id
        WHERE od.payment_status IN ('PAID', 'PAID_ADVANCE')
          AND COALESCE(od.payment_time, od.start_time) BETWEEN :start AND :end
        ORDER BY COALESCE(od.payment_time, od.start_time) DESC
    """, nativeQuery = true)
    List<InvoiceProjection> findPaidInvoiceSummariesBetween(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    @Query(value = """
        SELECT 
            od.id AS id,
            od.order_type AS orderType,
            od.payment_method AS paymentMethod,
            od.payment_status AS paymentStatus,
            od.start_time AS startTime,
            od.payment_time AS paymentTime,
            od.total_amount AS totalAmount,
            od.discount_percent AS discountPercent,
            od.final_amount AS finalAmount,
            od.note AS note,
            c.full_name AS customerName,
            c.phone AS customerPhone,
            t.table_name AS tableName,
            a.area_name AS areaName,
            ca.full_name AS cashierName,
            w.full_name AS waiterName,
            v.code AS voucherCode,
            od.cash_received AS cashReceived,
            od.cash_change AS cashChange,
            COALESCE(od.paypal_capture_id, od.paypal_order_id) AS paymentReference
        FROM order_detail od
        LEFT JOIN users c ON od.customer_id = c.id
        LEFT JOIN tables t ON od.table_id = t.id
        LEFT JOIN areas a ON t.area_id = a.id
        LEFT JOIN users ca ON od.cashier_id = ca.id
        LEFT JOIN users w ON od.waiter_id = w.id
        LEFT JOIN vouchers v ON od.voucher_id = v.id
        WHERE od.id = :invoiceId AND od.payment_status IN ('PAID', 'PAID_ADVANCE')
    """, nativeQuery = true)
    Optional<InvoiceProjection> findInvoiceSummaryById(@Param("invoiceId") Integer invoiceId);

    @Query(value = """
        SELECT 
            odi.id AS id,
            odi.product_id AS productId,
            odi.combo_id AS comboId,
            COALESCE(p.name, c.name) AS productName,
            COALESCE(p.image_url, c.image_url) AS productImage,
            odi.size_name AS sizeName,
            odi.quantity AS quantity,
            odi.price AS price,
            odi.status AS status,
            odi.note AS note,
            b.full_name AS baristaName
        FROM order_detail_items odi
        LEFT JOIN products p ON odi.product_id = p.id
        LEFT JOIN combos c ON odi.combo_id = c.id
        LEFT JOIN users b ON odi.barista_id = b.id
        WHERE odi.order_detail_id = :invoiceId
        ORDER BY odi.id ASC
    """, nativeQuery = true)
    List<InvoiceItemProjection> findInvoiceItemsByOrderId(@Param("invoiceId") Integer invoiceId);

    // Gỡ toàn bộ khóa ngoại (bookings, feedbacks, toppings, items) trước khi xóa order_detail
    @Modifying
    @Query(value = "UPDATE bookings SET order_detail_id = NULL WHERE order_detail_id = :invoiceId", nativeQuery = true)
    void detachBookingsByOrderId(@Param("invoiceId") Integer invoiceId);

    @Modifying
    @Query(value = "DELETE FROM feedbacks WHERE order_detail_id = :invoiceId", nativeQuery = true)
    void deleteFeedbacksByOrderId(@Param("invoiceId") Integer invoiceId);

    @Modifying
    @Query(value = """
        DELETE odit FROM order_detail_item_toppings odit
        INNER JOIN order_detail_items odi ON odit.order_detail_item_id = odi.id
        WHERE odi.order_detail_id = :invoiceId
    """, nativeQuery = true)
    void deleteToppingsByOrderId(@Param("invoiceId") Integer invoiceId);

    @Modifying
    @Query(value = "DELETE FROM order_detail_items WHERE order_detail_id = :invoiceId", nativeQuery = true)
    void deleteItemsByOrderId(@Param("invoiceId") Integer invoiceId);

    @Modifying
    @Query(value = "DELETE FROM order_detail WHERE id = :invoiceId", nativeQuery = true)
    void deleteOrderById(@Param("invoiceId") Integer invoiceId);
}
