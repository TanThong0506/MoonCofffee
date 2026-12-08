package danang_coffee_api.repository;

import danang_coffee_api.entity.OrderTableItem;
import danang_coffee_api.enums.OrderItemStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface OrderTableItemRepository extends JpaRepository<OrderTableItem, Integer> {

    List<OrderTableItem> findByOrderTable_Id(Integer orderTableId);

    // Dùng cho màn hình Pha chế (FIFO) - JOIN FETCH sẵn để tránh lỗi Lazy
    @Query("SELECT DISTINCT oti FROM OrderTableItem oti " +
           "LEFT JOIN FETCH oti.orderTable ot " +
           "LEFT JOIN FETCH ot.table t " +
           "LEFT JOIN FETCH t.area " +
           "LEFT JOIN FETCH oti.product p " +
           "LEFT JOIN FETCH oti.barista b " +
           "WHERE oti.status <> danang_coffee_api.enums.OrderItemStatus.IN_CART " +
           "AND t.id IS NOT NULL " +
           "AND (ot.orderType IS NULL OR ot.orderType <> danang_coffee_api.enums.OrderType.TAKEAWAY) " +
           "AND EXISTS (SELECT active.id FROM OrderTableItem active " +
           "WHERE active.orderTable.id = oti.orderTable.id AND active.status IN :statuses) " +
           "ORDER BY oti.id ASC")
    List<OrderTableItem> findItemsInActiveBills(@Param("statuses") List<OrderItemStatus> statuses);
}
