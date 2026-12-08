package danang_coffee_api.repository;

import danang_coffee_api.entity.Topping;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ToppingRepository extends JpaRepository<Topping, Integer> {

    // Lấy danh sách topping đang hoạt động (chưa xóa mềm)
    List<Topping> findByDeletedAtIsNullOrderByIdDesc();

    // Lấy danh sách topping trong thùng rác (đã xóa mềm)
    List<Topping> findByDeletedAtIsNotNullOrderByDeletedAtDesc();

    // Lấy danh sách topping khả dụng để Admin tích chọn gán vào món nước
    List<Topping> findByDeletedAtIsNullAndIsAvailableTrueAndIsVisibleTrueOrderByNameAsc();

    // Kiểm tra trùng tên khi thêm mới
    boolean existsByNameIgnoreCaseAndDeletedAtIsNull(String name);

    // Kiểm tra trùng tên khi cập nhật (trừ chính nó)
    boolean existsByNameIgnoreCaseAndIdNotAndDeletedAtIsNull(String name, Integer id);
}