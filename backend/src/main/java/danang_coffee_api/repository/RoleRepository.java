package danang_coffee_api.repository;

import danang_coffee_api.entity.Role;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface RoleRepository extends JpaRepository<Role, Integer> {

    // Phục vụ cho AuthService & AdminEmployeeService
    Optional<Role> findByRoleName(String roleName);

    // Phục vụ cho AdminUserService (Tìm kiếm không phân biệt hoa/thường)
    Optional<Role> findByRoleNameIgnoreCase(String roleName);
}