package danang_coffee_api.service.admin;

import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.service.customer.BookingSupport;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import java.time.LocalDateTime;
import java.util.EnumSet;
import org.springframework.stereotype.Component;

@Component
class CatalogOperationsGuard {
    private static final EnumSet<OrderItemStatus> LOCKED_ORDER_ITEMS = EnumSet.of(
            OrderItemStatus.AWAITING_CONFIRMATION,
            OrderItemStatus.PENDING,
            OrderItemStatus.PREPARING,
            OrderItemStatus.COMPLETED);
    private static final EnumSet<BookingStatus> ACTIVE_PREORDER_STATUSES = EnumSet.of(
            BookingStatus.PENDING,
            BookingStatus.APPROVED,
            BookingStatus.CANCEL_REQUESTED);
    private static final EnumSet<BookingStatus> CLOSED_BOOKING_STATUSES = EnumSet.of(
            BookingStatus.REJECTED,
            BookingStatus.CANCELLED);

    @PersistenceContext
    private EntityManager entityManager;

    CoffeeTable requireEditableTable(Integer id) {
        CoffeeTable table = entityManager.find(CoffeeTable.class, id, LockModeType.PESSIMISTIC_WRITE);
        if (table == null || !table.isActive()) throw new IllegalArgumentException("Không tìm thấy bàn #" + id + ".");
        String label = table.getTableName();
        if (table.getStatus() == TableStatus.OCCUPIED || table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
            throw new IllegalStateException(label + " đang có khách hoặc đang chờ thanh toán. Hãy kết thúc phiên bàn trước khi sửa hoặc xóa.");
        }
        LocalDateTime now = LocalDateTime.now();
        boolean reserved = table.getStatus() == TableStatus.RESERVED || !entityManager.createQuery("""
                select b.id from Booking b where b.table.id = :id and b.status in :statuses
                    and (b.expectedEndTime >= :now or b.bookingTime >= :holdStart)
                """, Integer.class).setParameter("id", id)
                .setParameter("statuses", EnumSet.of(BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.CANCEL_REQUESTED))
                .setParameter("now", now).setParameter("holdStart", now.minusMinutes(BookingSupport.HOLD_AFTER_MINUTES))
                .setMaxResults(1).getResultList().isEmpty();
        if (reserved) throw new IllegalStateException(label + " có lịch đặt bàn đang hiệu lực. Hãy xử lý lịch đặt trước khi sửa hoặc xóa.");
        if (hasOpenItem("OrderTableItem i", "i.orderTable.table.id = :id", id)
                || hasOpenItem("OrderDetailItem i", "i.orderDetail.table.id = :id", id)) {
            throw new IllegalStateException(label + " vẫn còn món chưa phục vụ xong. Hãy xử lý các món trước khi sửa hoặc xóa.");
        }
        return table;
    }

    void requireUnused(Product product) {
        String matchingProduct = "(i.product.id = :id or exists (select c.id from ComboItem c where c.combo.id = i.combo.id and c.product.id = :id))";
        if (hasOpenItem("OrderTableItem i", matchingProduct, product.getId())
                || hasOpenOrderDetailItem(matchingProduct, product.getId())) {
            throw new IllegalStateException("Món “" + product.getName() + "” đang có trong đơn chưa phục vụ xong. Hãy xử lý các đơn đó trước khi sửa hoặc xóa.");
        }
    }

    void requireUnused(Topping topping) {
        if (hasOpenItem("OrderTableItem i join i.toppings t", "t.topping.id = :id", topping.getId())
                || hasOpenOrderDetailItem("exists (select t.id from OrderDetailItemTopping t where t.orderDetailItem.id = i.id and t.topping.id = :id)", topping.getId())) {
            throw new IllegalStateException("Topping “" + topping.getName() + "” đang có trong đơn chưa phục vụ xong. Hãy xử lý các đơn đó trước khi sửa hoặc xóa.");
        }
    }

    private boolean hasOpenOrderDetailItem(String predicate, Integer itemId) {
        return !entityManager.createQuery("""
                select i.id from OrderDetailItem i
                where not exists (
                    select closedBooking.id from Booking closedBooking
                    where closedBooking.orderDetail.id = i.orderDetail.id
                      and closedBooking.status in :closedBookingStatuses
                  )
                  and (i.status in :statuses or exists (
                    select b.id from Booking b where b.orderDetail.id = i.orderDetail.id
                      and b.status in :bookingStatuses
                  )) and """ + predicate, Integer.class)
                .setParameter("id", itemId)
                .setParameter("statuses", LOCKED_ORDER_ITEMS)
                .setParameter("closedBookingStatuses", CLOSED_BOOKING_STATUSES)
                .setParameter("bookingStatuses", ACTIVE_PREORDER_STATUSES)
                .setMaxResults(1).getResultList().isEmpty();
    }

    void requireUnusedCombo(Integer comboId) {
        if (hasOpenItem("OrderTableItem i", "i.combo.id = :id", comboId)
                || hasOpenItem("OrderDetailItem i", "i.combo.id = :id", comboId)) {
            throw new IllegalStateException("Combo đang có trong đơn chưa phục vụ xong. Hãy xử lý đơn trước khi đổi thành phần.");
        }
    }

    private boolean hasOpenItem(String from, String predicate, Integer itemId) {
        return !entityManager.createQuery("select i.id from " + from + " where i.status in :statuses and " + predicate, Integer.class)
                .setParameter("id", itemId).setParameter("statuses", LOCKED_ORDER_ITEMS).setMaxResults(1).getResultList().isEmpty();
    }
}
