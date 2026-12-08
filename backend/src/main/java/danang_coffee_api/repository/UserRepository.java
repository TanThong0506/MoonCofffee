package danang_coffee_api.repository;

import danang_coffee_api.entity.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {

    // === CÁC HÀM CŨ (GIỮ NGUYÊN 100%) ===
    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    boolean existsByPhone(String phone);

    // === HÀM LỌC NHÂN VIÊN THEO ROLE (TỰ ĐỘNG CỦA JPA) ===
    List<User> findByRole_RoleNameIgnoreCase(String roleName);

    // ==========================================
    // BỔ SUNG: CÁC HÀM CUSTOM QUERY CHO ADMIN SERVICE
    // ==========================================
    
    // 1. Lấy tất cả nhân viên (Bỏ qua Khách hàng)
    @Query("SELECT u FROM User u WHERE u.role.roleName != 'CUSTOMER' AND u.role.roleName != 'USER'")
    List<User> findAllEmployees();

    // 2. Lấy nhân viên theo Role cụ thể (Viết hoa/thường đều nhận)
    @Query("SELECT u FROM User u WHERE (u.role.roleName != 'CUSTOMER' AND u.role.roleName != 'USER') AND UPPER(u.role.roleName) = UPPER(:roleName)")
    List<User> findEmployeesByRoleName(@Param("roleName") String roleName);

    // 3. Lấy tất cả khách hàng
    @Query("SELECT u FROM User u WHERE u.role.roleName = 'CUSTOMER' OR u.role.roleName = 'USER'")
    List<User> findAllCustomers();

    // ==========================================
    // BỔ SUNG MỚI CHO TÍNH NĂNG TÌM KHÁCH HÀNG & ÁP VOUCHER
    // ==========================================
    
    // Tìm khách hàng bằng SĐT
    Optional<User> findByPhone(String phone);

    // Tìm khách hàng bằng Tên, SĐT, hoặc Email (Chỉ tìm Role CUSTOMER/USER)
    @Query("SELECT u FROM User u WHERE (u.role.roleName = 'CUSTOMER' OR u.role.roleName = 'USER') " +
           "AND (LOWER(u.fullName) LIKE LOWER(CONCAT('%', :keyword, '%')) " +
           "OR u.phone LIKE CONCAT('%', :keyword, '%') " +
           "OR LOWER(u.email) LIKE LOWER(CONCAT('%', :keyword, '%')))")
    List<User> searchCustomers(@Param("keyword") String keyword);
}
