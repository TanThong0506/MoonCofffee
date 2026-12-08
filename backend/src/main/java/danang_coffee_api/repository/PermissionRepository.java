package danang_coffee_api.repository;

import danang_coffee_api.entity.Permission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface PermissionRepository extends JpaRepository<Permission, Long> {
    boolean existsByPermissionCodeIgnoreCase(String code);
    Optional<Permission> findByPermissionCodeIgnoreCase(String code);
}
