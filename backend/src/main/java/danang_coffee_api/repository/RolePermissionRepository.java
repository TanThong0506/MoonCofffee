package danang_coffee_api.repository;

import danang_coffee_api.entity.RolePermission;
import danang_coffee_api.entity.RolePermissionId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RolePermissionRepository extends JpaRepository<RolePermission, RolePermissionId> {

    List<RolePermission> findByIdRoleId(Integer roleId);

    Optional<RolePermission> findByIdRoleIdAndIdPermissionId(Integer roleId, Long permissionId);

    List<RolePermission> findByIdRoleIdAndIsEnabledTrue(Integer roleId);
}