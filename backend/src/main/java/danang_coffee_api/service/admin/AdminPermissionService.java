package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.PermissionAssignRequest;
import danang_coffee_api.entity.Permission;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.PermissionRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.security.WorkspacePermission;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

import static danang_coffee_api.service.staff.StaffBookingService.BOOKING_APPROVE_PERMISSION;

@Service
@RequiredArgsConstructor
public class AdminPermissionService {

    public static final String BARISTA_STOCK_PERMISSION = "BARISTA_STOCK_UPDATE";
    public static final String BARISTA_STOCK_PERMISSION_CHANGED = "UPDATE_BARISTA_STOCK_PERMISSION";

    private final UserRepository userRepository;
    private final PermissionRepository permissionRepository;
    private final AuditLogService auditLog;

    @PersistenceContext
    private EntityManager entityManager;

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void registerBaristaStockPermission() {
        if (!permissionRepository.existsByPermissionCodeIgnoreCase(BARISTA_STOCK_PERMISSION)) {
            permissionRepository.save(Permission.builder()
                    .permissionCode(BARISTA_STOCK_PERMISSION)
                    .description("Cập nhật số lượng tồn kho của từng sản phẩm")
                    .build());
        }
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void registerWorkspacePermissions() {
        for (WorkspacePermission feature : WorkspacePermission.values()) {
            if (permissionRepository.existsByPermissionCodeIgnoreCase(feature.name())) continue;
            var permission = permissionRepository.saveAndFlush(Permission.builder()
                    .permissionCode(feature.name()).description(feature.description()).build());
            if (!feature.enabledByDefault()) continue;

            entityManager.createNativeQuery("""
                    INSERT INTO role_permissions (role_id, permission_id, is_mandatory, is_enabled)
                    SELECT id, :permissionId, 0, 1 FROM roles WHERE role_name IN (:roles)
                    """)
                    .setParameter("permissionId", permission.getId()).setParameter("roles", feature.roles()).executeUpdate();
            entityManager.createNativeQuery("""
                    INSERT INTO user_permissions (user_id, permission_id)
                    SELECT u.id, :permissionId FROM users u
                    JOIN roles r ON r.id = u.role_id WHERE r.role_name IN (:roles)
                    """)
                    .setParameter("permissionId", permission.getId()).setParameter("roles", feature.roles()).executeUpdate();
        }
    }

    // =========================================================================
    // 1. LẤY MA TRẬN PHÂN QUYỀN ĐẦY ĐỦ (VAI TRÒ + USERS + QUYỀN + CỜ KHÓA)
    // =========================================================================
    @Transactional(readOnly = true)
    public Map<String, Object> getPermissionMatrix() {
        User caller = getCurrentUser();
        boolean callerIsAdmin = isAdmin(caller);

        List<User> users = userRepository.findAll();
        List<Permission> permissions = permissionRepository.findAll()
                .stream()
                .sorted(Comparator.comparing(Permission::getId))
                .collect(Collectors.toList());

        // Đọc cấu hình role_permissions từ DB (role_id -> danh sách quyền bắt buộc & mặc định)
        Map<Long, Set<Long>> mandatoryByRole = new HashMap<>();
        Map<Long, Set<Long>> defaultEnabledByRole = new HashMap<>();
        Map<Long, List<Map<String, Object>>> rolePermDetailsMap = new HashMap<>();

        @SuppressWarnings("unchecked")
        List<Object[]> rpRows = entityManager.createNativeQuery(
                "SELECT role_id, permission_id, COALESCE(is_mandatory, 0), COALESCE(is_enabled, 0) " +
                "FROM role_permissions ORDER BY role_id ASC, permission_id ASC"
        ).getResultList();

        for (Object[] row : rpRows) {
            long roleId = ((Number) row[0]).longValue();
            long permissionId = ((Number) row[1]).longValue();
            boolean isMandatory = toBoolean(row[2]);
            boolean isEnabled = toBoolean(row[3]);

            if (isMandatory) {
                mandatoryByRole.computeIfAbsent(roleId, k -> new LinkedHashSet<>()).add(permissionId);
                isEnabled = true; // Quyền bắt buộc luôn ở trạng thái bật
            }
            if (isEnabled) {
                defaultEnabledByRole.computeIfAbsent(roleId, k -> new LinkedHashSet<>()).add(permissionId);
            }

            Map<String, Object> rpDetail = new LinkedHashMap<>();
            rpDetail.put("permissionId", permissionId);
            rpDetail.put("isMandatory", isMandatory);
            rpDetail.put("isEnabled", isEnabled);
            rolePermDetailsMap.computeIfAbsent(roleId, k -> new ArrayList<>()).add(rpDetail);
        }

        // Lấy danh sách vai trò (nếu là OWNER thì ẩn ADMIN & OWNER để tránh tự sửa quyền cấp cao)
        @SuppressWarnings("unchecked")
        List<Object[]> roleRows = entityManager.createNativeQuery(
                "SELECT id, role_name FROM roles ORDER BY id ASC"
        ).getResultList();

        List<Map<String, Object>> roleListDto = new ArrayList<>();
        for (Object[] rRow : roleRows) {
            long rId = ((Number) rRow[0]).longValue();
            String rName = rRow[1] != null ? rRow[1].toString() : "";

            if (!callerIsAdmin && !canManageTargetRole(caller, rName)) {
                continue;
            }

            Map<String, Object> roleMap = new LinkedHashMap<>();
            roleMap.put("id", rId);
            roleMap.put("roleName", rName);
            roleMap.put("mandatoryPermissionIds", new ArrayList<>(mandatoryByRole.getOrDefault(rId, Collections.emptySet())));
            roleMap.put("defaultPermissionIds", new ArrayList<>(defaultEnabledByRole.getOrDefault(rId, Collections.emptySet())));
            roleMap.put("rolePermissions", rolePermDetailsMap.getOrDefault(rId, Collections.emptyList()));
            roleListDto.add(roleMap);
        }

        // Map danh sách Users kèm vai trò & quyền bắt buộc (lọc theo phạm vi của người gọi)
        List<Map<String, Object>> userListDto = users.stream()
                .filter(user -> {
                    if (callerIsAdmin) return true;
                    String rName = (user.getRole() != null && user.getRole().getRoleName() != null)
                            ? user.getRole().getRoleName()
                            : "CUSTOMER";
                    return canManageTargetRole(caller, rName);
                })
                .map(user -> {
                    Map<String, Object> map = new LinkedHashMap<>();
                    map.put("id", user.getId());
                    map.put("fullName", user.getFullName());
                    map.put("email", user.getEmail());

                    Long roleId = (user.getRole() != null && user.getRole().getId() != null)
                            ? ((Number) user.getRole().getId()).longValue()
                            : null;
                    String roleName = (user.getRole() != null && user.getRole().getRoleName() != null)
                            ? user.getRole().getRoleName()
                            : "CUSTOMER";

                    map.put("roleId", roleId);
                    map.put("roleName", roleName);

                    Set<Long> mandatoryIds = roleId != null
                            ? mandatoryByRole.getOrDefault(roleId, Collections.emptySet())
                            : Collections.emptySet();
                    Set<Long> defaultIds = roleId != null
                            ? defaultEnabledByRole.getOrDefault(roleId, Collections.emptySet())
                            : Collections.emptySet();

                    // Hợp nhất quyền thực tế trong user_permissions với quyền bắt buộc của role
                    Set<Long> effectivePermIds = new LinkedHashSet<>(mandatoryIds);
                    if (user.getPermissions() != null) {
                        user.getPermissions().stream()
                                .map(Permission::getId)
                                .forEach(effectivePermIds::add);
                    }

                    map.put("permissionIds", new ArrayList<>(effectivePermIds));
                    map.put("mandatoryPermissionIds", new ArrayList<>(mandatoryIds));
                    map.put("defaultPermissionIds", new ArrayList<>(defaultIds));
                    return map;
                })
                .collect(Collectors.toList());

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("roles", roleListDto);
        response.put("users", userListDto);
        response.put("permissions", permissions);
        response.put("canManageBaristaStock", callerIsAdmin);
        Map<String, Set<String>> featureRoles = new LinkedHashMap<>();
        for (WorkspacePermission feature : WorkspacePermission.values()) {
            featureRoles.put(feature.name(), feature.roles());
        }
        response.put("featureRoles", featureRoles);
        return response;
    }

    // =========================================================================
    // 2. CẬP NHẬT QUYỀN CHO 1 USER CỤ THỂ (TỰ ĐỘNG BẢO TOÀN QUYỀN is_mandatory = 1)
    // =========================================================================
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<Long> updateUserPermissions(Long userId, PermissionAssignRequest request) {
        User caller = getCurrentUser();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng có ID: " + userId));
        lockBaristaPermissions(user);

        Long roleId = (user.getRole() != null && user.getRole().getId() != null)
                ? ((Number) user.getRole().getId()).longValue()
                : null;
        String roleName = (user.getRole() != null && user.getRole().getRoleName() != null)
                ? user.getRole().getRoleName()
                : "CUSTOMER";

        validateTargetRoleAccess(caller, roleName);

        Set<Long> targetIds = new LinkedHashSet<>();
        if (request != null && request.getPermissionIds() != null) {
            targetIds.addAll(request.getPermissionIds());
        }

        // Nếu là ADMIN -> luôn giữ toàn quyền hệ thống
        if ("ADMIN".equalsIgnoreCase(roleName)) {
            permissionRepository.findAll().forEach(p -> targetIds.add(p.getId()));
        } else if (roleId != null) {
            // Bắt buộc giữ lại toàn bộ quyền có is_mandatory = 1 của vai trò này
            targetIds.addAll(getMandatoryPermissionIdsByRole(roleId));
        }
        preserveUserPermission(user, targetIds, adminOnlyBookingPermission(caller));
        Permission stockPermission = permissionRepository.findByPermissionCodeIgnoreCase(BARISTA_STOCK_PERMISSION)
                .orElse(null);
        boolean hadStockPermission = stockPermission != null && hasPermission(user, stockPermission);
        if (stockPermission != null && !"ADMIN".equalsIgnoreCase(roleName)) {
            if (!"BARISTA".equalsIgnoreCase(roleName)) {
                targetIds.remove(stockPermission.getId());
            } else if (!isAdmin(caller)) {
                preserveUserPermission(user, targetIds, stockPermission);
            }
        }

        List<Permission> selectedPermissions = targetIds.isEmpty()
                ? Collections.emptyList()
                : permissionRepository.findAllById(targetIds).stream()
                        .filter(permission -> "ADMIN".equalsIgnoreCase(roleName)
                                || WorkspacePermission.appliesTo(permission.getPermissionCode(), roleName))
                        .toList();

        Set<Long> previousIds = user.getPermissions().stream().map(Permission::getId).collect(Collectors.toSet());
        if (user.getPermissions() != null) {
            user.getPermissions().clear();
            user.getPermissions().addAll(selectedPermissions);
        } else {
            user.setPermissions(new HashSet<>(selectedPermissions));
        }

        userRepository.save(user);
        logBaristaStockPermissionChange(caller, user, stockPermission, hadStockPermission);
        Set<Long> currentIds = selectedPermissions.stream().map(Permission::getId).collect(Collectors.toSet());
        if (!currentIds.equals(previousIds)) {
            auditLog.logTwoWay("UPDATE_USER_PERMISSIONS", "users", user.getId(), user.getId(),
                    caller.getFullName() + " đã cập nhật quyền của " + user.getFullName() + ".",
                    "Bạn đã cập nhật quyền của " + user.getFullName() + ".",
                    "Quyền truy cập của bạn đã được cập nhật.");
        }

        return selectedPermissions.stream()
                .map(Permission::getId)
                .sorted()
                .collect(Collectors.toList());
    }

    // =========================================================================
    // 3. CẬP NHẬT QUYỀN MẶC ĐỊNH THEO VAI TRÒ (role_permissions) & ĐỒNG BỘ USER
    // =========================================================================
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<Long> updateRolePermissions(Long roleId, PermissionAssignRequest request, boolean syncUsers) {
        User caller = getCurrentUser();

        @SuppressWarnings("unchecked")
        List<Object> roleNameRows = entityManager.createNativeQuery(
                "SELECT role_name FROM roles WHERE id = :roleId"
        ).setParameter("roleId", roleId).getResultList();

        if (roleNameRows.isEmpty() || roleNameRows.get(0) == null) {
            throw new RuntimeException("Không tìm thấy vai trò có ID: " + roleId);
        }

        String targetRoleName = roleNameRows.get(0).toString();
        validateTargetRoleAccess(caller, targetRoleName);

        List<Permission> allPermissions = permissionRepository.findAll();
        Permission stockPermission = allPermissions.stream()
                .filter(permission -> BARISTA_STOCK_PERMISSION.equalsIgnoreCase(permission.getPermissionCode()))
                .findFirst().orElse(null);
        Set<Long> validSystemPermIds = allPermissions.stream()
                .filter(permission -> "ADMIN".equalsIgnoreCase(targetRoleName)
                        || WorkspacePermission.appliesTo(permission.getPermissionCode(), targetRoleName))
                .map(Permission::getId)
                .collect(Collectors.toSet());
        if (stockPermission != null) validSystemPermIds.remove(stockPermission.getId());

        boolean targetIsAdmin = "ADMIN".equalsIgnoreCase(targetRoleName);
        Set<Long> mandatoryIds = targetIsAdmin ? Set.of() : getMandatoryPermissionIdsByRole(roleId);
        Set<Long> finalEnabledIds = new LinkedHashSet<>();
        if (targetIsAdmin) {
            // ADMIN luôn bật toàn bộ quyền
            finalEnabledIds.addAll(validSystemPermIds);
        } else {
            if (request != null && request.getPermissionIds() != null) {
                for (Long id : request.getPermissionIds()) {
                    if (validSystemPermIds.contains(id)) {
                        finalEnabledIds.add(id);
                    }
                }
            }
            // Luôn bảo toàn các quyền cốt lõi is_mandatory = 1 của vai trò
            finalEnabledIds.addAll(mandatoryIds);
        }
        if (stockPermission != null) finalEnabledIds.remove(stockPermission.getId());
        Permission protectedPermission = adminOnlyBookingPermission(caller);
        if (protectedPermission != null) {
            Long permissionId = protectedPermission.getId();
            Set<Long> defaultPermissions = getDefaultEnabledPermissionIdsByRole(roleId);
            if (defaultPermissions.contains(permissionId) || mandatoryIds.contains(permissionId)) {
                finalEnabledIds.add(permissionId);
            } else {
                finalEnabledIds.remove(permissionId);
            }
        }

        // Cập nhật từng dòng trong bảng role_permissions
        for (Long permId : validSystemPermIds) {
            if (protectedPermission != null && protectedPermission.getId().equals(permId)) continue;
            int enabledFlag = finalEnabledIds.contains(permId) ? 1 : 0;

            @SuppressWarnings("unchecked")
            List<Object> existing = entityManager.createNativeQuery(
                    "SELECT COALESCE(is_mandatory, 0) FROM role_permissions " +
                    "WHERE role_id = :roleId AND permission_id = :permId"
            )
            .setParameter("roleId", roleId)
            .setParameter("permId", permId)
            .getResultList();

            if (!existing.isEmpty()) {
                boolean isMandatory = toBoolean(existing.get(0));
                int resolvedEnabled = isMandatory ? 1 : enabledFlag;
                entityManager.createNativeQuery(
                        "UPDATE role_permissions SET is_enabled = :enabled " +
                        "WHERE role_id = :roleId AND permission_id = :permId"
                )
                .setParameter("enabled", resolvedEnabled)
                .setParameter("roleId", roleId)
                .setParameter("permId", permId)
                .executeUpdate();
            } else if (enabledFlag == 1) {
                entityManager.createNativeQuery(
                        "INSERT INTO role_permissions (role_id, permission_id, is_mandatory, is_enabled) " +
                        "VALUES (:roleId, :permId, 0, 1)"
                )
                .setParameter("roleId", roleId)
                .setParameter("permId", permId)
                .executeUpdate();
            }
        }

        // Đồng bộ xuống toàn bộ tài khoản đang giữ vai trò này nếu syncUsers = true
        if (syncUsers) {
            List<Permission> enabledPerms = finalEnabledIds.isEmpty()
                    ? Collections.emptyList()
                    : permissionRepository.findAllById(finalEnabledIds);

            List<User> roleUsers = userRepository.findAll().stream()
                    .filter(u -> u.getRole() != null
                            && u.getRole().getId() != null
                            && ((Number) u.getRole().getId()).longValue() == roleId)
                    .sorted(Comparator.comparing(User::getId))
                    .collect(Collectors.toList());

            for (User u : roleUsers) {
                lockBaristaPermissions(u);
                if (u.getRole() == null || u.getRole().getId() == null || roleId != u.getRole().getId().longValue()) continue;
                Set<Permission> updatedPermissions = new HashSet<>(enabledPerms);
                if (protectedPermission != null) {
                    updatedPermissions.removeIf(p -> p.getId().equals(protectedPermission.getId()));
                    if (hasPermission(u, protectedPermission)) updatedPermissions.add(protectedPermission);
                }
                if (stockPermission != null && hasPermission(u, stockPermission)) {
                    updatedPermissions.add(stockPermission);
                }
                u.setPermissions(updatedPermissions);
            }
            userRepository.saveAll(roleUsers);
        }

        return finalEnabledIds.stream().sorted().collect(Collectors.toList());
    }

    // =========================================================================
    // 4. KHÔI PHỤC QUYỀN CỦA 1 USER VỀ ĐÚNG MẶC ĐỊNH CỦA VAI TRÒ HIỆN TẠI
    // =========================================================================
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public List<Long> resetUserPermissionsToRoleDefault(Long userId) {
        User caller = getCurrentUser();
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng có ID: " + userId));
        lockBaristaPermissions(user);

        Long roleId = (user.getRole() != null && user.getRole().getId() != null)
                ? ((Number) user.getRole().getId()).longValue()
                : null;
        String roleName = (user.getRole() != null && user.getRole().getRoleName() != null)
                ? user.getRole().getRoleName()
                : "CUSTOMER";

        validateTargetRoleAccess(caller, roleName);

        Set<Long> defaultIds = new LinkedHashSet<>();
        if ("ADMIN".equalsIgnoreCase(roleName)) {
            permissionRepository.findAll().forEach(p -> defaultIds.add(p.getId()));
        } else if (roleId != null) {
            defaultIds.addAll(getDefaultEnabledPermissionIdsByRole(roleId));
            defaultIds.addAll(getMandatoryPermissionIdsByRole(roleId));
        }
        preserveUserPermission(user, defaultIds, adminOnlyBookingPermission(caller));
        Permission stockPermission = permissionRepository.findByPermissionCodeIgnoreCase(BARISTA_STOCK_PERMISSION)
                .orElse(null);
        boolean hadStockPermission = stockPermission != null && hasPermission(user, stockPermission);
        if (stockPermission != null && !"ADMIN".equalsIgnoreCase(roleName)) {
            defaultIds.remove(stockPermission.getId());
            if (!isAdmin(caller) && "BARISTA".equalsIgnoreCase(roleName)) {
                preserveUserPermission(user, defaultIds, stockPermission);
            }
        }

        List<Permission> defaultPerms = defaultIds.isEmpty()
                ? Collections.emptyList()
                : permissionRepository.findAllById(defaultIds);

        if (user.getPermissions() != null) {
            user.getPermissions().clear();
            user.getPermissions().addAll(defaultPerms);
        } else {
            user.setPermissions(new HashSet<>(defaultPerms));
        }

        userRepository.save(user);
        logBaristaStockPermissionChange(caller, user, stockPermission, hadStockPermission);

        return defaultPerms.stream()
                .map(Permission::getId)
                .sorted()
                .collect(Collectors.toList());
    }

    // =========================================================================
    // HELPER METHODS
    // =========================================================================
    private User getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            throw new AccessDeniedException("Chưa đăng nhập hoặc phiên làm việc đã hết hạn!");
        }
        if (auth.getPrincipal() instanceof User user) {
            return user;
        }
        return userRepository.findByEmail(auth.getName())
                .orElseThrow(() -> new AccessDeniedException("Không tìm thấy tài khoản hiện tại!"));
    }

    private boolean isAdmin(User user) {
        return user.getRole() != null && "ADMIN".equalsIgnoreCase(user.getRole().getRoleName());
    }

    private Permission adminOnlyBookingPermission(User caller) {
        return isAdmin(caller) ? null : permissionRepository.findByPermissionCodeIgnoreCase(BOOKING_APPROVE_PERMISSION)
                .orElse(null);
    }

    private boolean hasPermission(User user, Permission permission) {
        return user.getPermissions() != null && user.getPermissions().stream()
                .anyMatch(current -> permission.getId().equals(current.getId()));
    }

    private void lockBaristaPermissions(User user) {
        if (user.getRole() != null && "BARISTA".equalsIgnoreCase(user.getRole().getRoleName())) {
            entityManager.refresh(user, LockModeType.PESSIMISTIC_WRITE);
        }
    }

    private void preserveUserPermission(User user, Set<Long> selectedIds, Permission permission) {
        if (permission == null) return;
        if (hasPermission(user, permission)) {
            selectedIds.add(permission.getId());
        } else {
            selectedIds.remove(permission.getId());
        }
    }

    private void logBaristaStockPermissionChange(User caller, User user, Permission permission, boolean previous) {
        if (permission == null || user.getRole() == null || !"BARISTA".equalsIgnoreCase(user.getRole().getRoleName())) return;
        boolean enabled = hasPermission(user, permission);
        if (previous == enabled) return;
        String action = enabled ? "đã cấp" : "đã thu hồi";
        String callerName = caller.getFullName() != null ? caller.getFullName() : caller.getEmail();
        String userName = user.getFullName() != null ? user.getFullName() : user.getEmail();
        String detail = action + " quyền cập nhật tồn kho cho " + userName + ".";
        auditLog.logTwoWay(BARISTA_STOCK_PERMISSION_CHANGED, "users", user.getId(), user.getId(),
                callerName + " " + detail, "Bạn " + detail,
                enabled ? "Admin đã cấp quyền cập nhật tồn kho cho bạn."
                        : "Admin đã thu hồi quyền cập nhật tồn kho của bạn.");
    }

    private boolean canManageTargetRole(User caller, String targetRoleName) {
        if (isAdmin(caller)) return true;
        if (targetRoleName == null) return false;
        String upperTarget = targetRoleName.trim().toUpperCase();
        // Chủ quán (OWNER) chỉ quản lý phân quyền cho MANAGER, Nhân viên và Khách hàng
        return !upperTarget.equals("ADMIN") && !upperTarget.equals("OWNER");
    }

    private void validateTargetRoleAccess(User caller, String targetRoleName) {
        if (!canManageTargetRole(caller, targetRoleName)) {
            throw new AccessDeniedException("Chủ quán không được phép chỉnh sửa quyền hạn của Admin hoặc Chủ quán!");
        }
    }

    private Set<Long> getMandatoryPermissionIdsByRole(Long roleId) {
        @SuppressWarnings("unchecked")
        List<Object> rows = entityManager.createNativeQuery(
                "SELECT permission_id FROM role_permissions WHERE role_id = :roleId AND is_mandatory = 1"
        ).setParameter("roleId", roleId).getResultList();

        Set<Long> ids = new LinkedHashSet<>();
        for (Object o : rows) {
            if (o instanceof Number n) {
                ids.add(n.longValue());
            }
        }
        return ids;
    }

    private Set<Long> getDefaultEnabledPermissionIdsByRole(Long roleId) {
        @SuppressWarnings("unchecked")
        List<Object> rows = entityManager.createNativeQuery(
                "SELECT permission_id FROM role_permissions WHERE role_id = :roleId AND is_enabled = 1"
        ).setParameter("roleId", roleId).getResultList();

        Set<Long> ids = new LinkedHashSet<>();
        for (Object o : rows) {
            if (o instanceof Number n) {
                ids.add(n.longValue());
            }
        }
        return ids;
    }

    private boolean toBoolean(Object val) {
        if (val == null) return false;
        if (val instanceof Boolean b) return b;
        if (val instanceof Number n) return n.intValue() != 0;
        String s = val.toString().trim();
        return "1".equals(s) || "true".equalsIgnoreCase(s);
    }
}
