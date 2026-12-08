package danang_coffee_api.repository;

import danang_coffee_api.entity.Shift;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface ShiftRepository extends JpaRepository<Shift, Integer> {
    // Kiểm tra tên ca đã tồn tại chưa (khi tạo mới)
    boolean existsByName(String name);

    // Tìm ca làm theo tên (để lấy giờ và maxCapacity)
    Optional<Shift> findByName(String name);
}