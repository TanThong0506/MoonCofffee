package danang_coffee_api.repository;

import danang_coffee_api.entity.OrderDetailItemTopping;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface OrderDetailItemToppingRepository extends JpaRepository<OrderDetailItemTopping, Integer> {

    // --- GIỮ NGUYÊN 2 HÀM CŨ ---
    List<OrderDetailItemTopping> findByOrderDetailItem_Id(Integer orderDetailItemId);
    List<OrderDetailItemTopping> findByOrderDetailItem_IdIn(List<Integer> orderDetailItemIds);

    // --- PROJECTION THỐNG KÊ TOPPING ---
    interface DailyToppingProjection {
        String getSaleDate();
        Integer getToppingId();
        String getToppingName();
        Long getTotalQuantity();
        BigDecimal getTotalRevenue();
    }

    // --- PROJECTION LẤY TOPPING CỦA TỪNG MÓN TRONG CHI TIẾT HÓA ĐƠN ---
    interface ItemToppingProjection {
        Integer getId();
        Integer getOrderDetailItemId();
        Integer getToppingId();
        String getToppingName();
        Integer getQuantity();
        BigDecimal getPrice();
    }

    @Query(value = """
        SELECT 
            CAST(DATE(COALESCE(od.payment_time, od.start_time)) AS CHAR) AS saleDate,
            odit.topping_id AS toppingId,
            MAX(odit.topping_name) AS toppingName,
            CAST(SUM(odit.quantity * odi.quantity) AS SIGNED) AS totalQuantity,
            SUM(odit.price * odit.quantity * odi.quantity) AS totalRevenue
        FROM order_detail_item_toppings odit
        INNER JOIN order_detail_items odi ON odit.order_detail_item_id = odi.id
        INNER JOIN order_detail od ON odi.order_detail_id = od.id
        WHERE od.payment_status IN ('PAID', 'PAID_ADVANCE')
          AND (odi.status IS NULL OR odi.status NOT IN ('CANCELLED', 'IN_CART'))
          AND COALESCE(od.payment_time, od.start_time) BETWEEN :start AND :end
        GROUP BY saleDate, odit.topping_id
        ORDER BY saleDate ASC, totalQuantity DESC
    """, nativeQuery = true)
    List<DailyToppingProjection> getDailyToppingSales(
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    @Query(value = """
        SELECT 
            id AS id,
            order_detail_item_id AS orderDetailItemId,
            topping_id AS toppingId,
            topping_name AS toppingName,
            quantity AS quantity,
            price AS price
        FROM order_detail_item_toppings
        WHERE order_detail_item_id IN (:itemIds)
        ORDER BY id ASC
    """, nativeQuery = true)
    List<ItemToppingProjection> findToppingsByItemIds(@Param("itemIds") List<Integer> itemIds);
}
