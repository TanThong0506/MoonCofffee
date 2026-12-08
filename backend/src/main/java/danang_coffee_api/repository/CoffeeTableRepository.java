package danang_coffee_api.repository;

import danang_coffee_api.dto.response.customer.CustomerCheckedInTable;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.enums.TableStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CoffeeTableRepository extends JpaRepository<CoffeeTable, Integer> {
    
    // 🟢 1. Đổi findByTableCode -> findByTableName
    Optional<CoffeeTable> findByTableName(String tableName);

    // Tìm tất cả bàn thuộc 1 Khu vực
    List<CoffeeTable> findByAreaIdAndDeletedAtIsNull(Integer areaId);

    List<CoffeeTable> findByDeletedAtIsNull();

    // Tìm tất cả bàn theo Trạng thái (AVAILABLE, OCCUPIED...)
    List<CoffeeTable> findByStatus(TableStatus status);

    // 🟢 2. Đổi t.tableCode thành t.tableName trong câu Query
    @Query("SELECT t FROM CoffeeTable t WHERE t.deletedAt IS NULL AND (CAST(t.id AS string) = :identifier OR t.tableName = :identifier)")
    Optional<CoffeeTable> findByIdentifier(@Param("identifier") String identifier);

    @Query("""
            SELECT new danang_coffee_api.dto.response.customer.CustomerCheckedInTable(
                b.id, t.id, t.tableName, COALESCE(a.areaName, a.name))
            FROM CoffeeTable t LEFT JOIN t.area a, Booking b
            WHERE t.activeBookingId = b.id AND b.customer.id = :customerId
                AND b.status = 'COMPLETED' AND t.deletedAt IS NULL
                AND t.status IN ('OCCUPIED', 'PAYMENT_REQUESTED')
            ORDER BY a.areaName, t.tableName, t.id
            """)
    List<CustomerCheckedInTable> findCheckedInTables(@Param("customerId") Long customerId);
}
