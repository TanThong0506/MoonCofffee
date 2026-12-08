package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.UserCreateRequest;
import danang_coffee_api.dto.request.admin.UserUpdateRequest;
import danang_coffee_api.dto.response.admin.UserResponse;
import danang_coffee_api.entity.MembershipRank;
import danang_coffee_api.entity.Permission;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.RolePermission;
import danang_coffee_api.entity.User;
import danang_coffee_api.service.MembershipService;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.RolePermissionRepository;
import danang_coffee_api.repository.RoleRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.staff.StaffShiftTime;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.BeanUtils;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminUserService {

    private final UserRepository userRepository;
    private final AttendanceRepository attendanceRepository;
    private final RoleRepository roleRepository;
    private final MembershipService membership;
    private final RolePermissionRepository rolePermissionRepository;
    private final PasswordEncoder passwordEncoder;

    private UserResponse mapToResponse(User user) {
        return mapToResponse(user, isCustomerRole(user.getRole()) ? membership.ranks() : List.of());
    }

    private UserResponse mapToResponse(User user, List<MembershipRank> configuredRanks) {
        UserResponse response = new UserResponse();
        BeanUtils.copyProperties(user, response);
        response.setAvatar(user.getAvatar());
        if (user.getRole() != null) {
            response.setRoleName(user.getRole().getRoleName());
        }
        boolean customer = isCustomerRole(user.getRole());
        response.setMembershipRank(customer ? membership.rankFor(user.getTotalSpent(), configuredRanks) : null);
        response.setLoyaltyPoints(customer ? MembershipService.points(user.getTotalSpent()) : null);
        return response;
    }

    // 3. LẤY DANH SÁCH USER THEO PHẠM VI VAI TRÒ CỦA NGƯỜI GỌI
    @Transactional(readOnly = true)
    public List<UserResponse> getUsers(String roleName, String rank) {
        User caller = getCurrentUser();
        List<User> users = roleName != null && !roleName.isBlank()
                ? userRepository.findByRole_RoleNameIgnoreCase(roleName.trim()) : userRepository.findAll();

        // Lọc đúng danh sách đối tượng thuộc phạm vi quản lý của từng cấp:
        // - ADMIN: Toàn bộ hệ thống
        // - OWNER: MANAGER + Nhân viên (BARISTA, CASHIER, WAITER) + Khách hàng (CUSTOMER)
        // - MANAGER: Nhân viên (BARISTA, CASHIER, WAITER) + Khách hàng (CUSTOMER)
        // - Nhân viên (BARISTA, CASHIER, WAITER): Chỉ thấy Khách hàng (CUSTOMER)
        if (!isAdmin(caller)) {
            users = users.stream()
                    .filter(u -> canAccessTargetRole(caller, u.getRole()))
                    .collect(Collectors.toList());
        }

        var configuredRanks = users.stream().anyMatch(user -> isCustomerRole(user.getRole()))
                ? membership.ranks() : List.<MembershipRank>of();
        return users.stream().map(user -> mapToResponse(user, configuredRanks))
                .filter(user -> rank == null || rank.isBlank() || rank.trim().equalsIgnoreCase(user.getMembershipRank()))
                .toList();
    }

    // 5. TẠO MỚI TÀI KHOẢN & GIAO VAI TRÒ
    @Transactional
    public UserResponse createUser(UserCreateRequest request) {
        User caller = getCurrentUser();

        if (userRepository.existsByEmail(request.getEmail())) {
            throw new RuntimeException("Email đã tồn tại trên hệ thống!");
        }

        Role role;
        if (request.getRoleId() == null) {
            // Nếu nhân viên tạo nhanh khách hàng mà không truyền roleId -> mặc định là CUSTOMER
            if (isStaff(caller)) {
                role = roleRepository.findByRoleNameIgnoreCase("CUSTOMER")
                        .orElseThrow(() -> new RuntimeException("Không tìm thấy vai trò khách hàng trong hệ thống!"));
            } else {
                throw new IllegalArgumentException("Vui lòng chọn vai trò (roleId) khi tạo tài khoản!");
            }
        } else {
            role = roleRepository.findById(request.getRoleId())
                    .orElseThrow(() -> new RuntimeException("Role ID không tồn tại!"));
        }

        // Kiểm tra phạm vi Role được phép tạo:
        // - ADMIN: Tạo được bất kỳ vai trò nào
        // - OWNER: Tạo được MANAGER, Nhân viên (BARISTA, CASHIER, WAITER) và Khách hàng (CUSTOMER)
        // - MANAGER: Tạo được Nhân viên (BARISTA, CASHIER, WAITER) và Khách hàng (CUSTOMER)
        // - Nhân viên (BARISTA, CASHIER, WAITER): Chỉ được tạo Khách hàng (CUSTOMER)
        validateTargetAccess(caller, role);

        User user = new User();
        BeanUtils.copyProperties(request, user);

        if (request.getPassword() != null && !request.getPassword().isEmpty()) {
            user.setPassword(passwordEncoder.encode(request.getPassword()));
        }

        user.setRole(role);
        user.setIsActive(true);

        setupHourlyWage(user, role, request.getHourlyWage());
        syncDefaultPermissionsByRole(user, role);

        return mapToResponse(userRepository.save(user));
    }

    // 6. CẬP NHẬT TÀI KHOẢN
    @Transactional
    public UserResponse updateUser(Long id, UserUpdateRequest request) {
        User caller = getCurrentUser();
        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng với ID: " + id));

        validateTargetAccess(caller, user.getRole());

        if (request.getFullName() != null) user.setFullName(request.getFullName());
        if (request.getPhone() != null) user.setPhone(request.getPhone());
        if (request.getAvatar() != null) user.setAvatar(request.getAvatar());

        // Nếu có thay đổi trạng thái chặn / mở khóa tài khoản
        if (request.getIsActive() != null && !request.getIsActive().equals(user.getIsActive())) {
            validateBlockPermission(caller);
            if (caller.getId().equals(user.getId()) && !request.getIsActive()) {
                throw new IllegalArgumentException("Không thể tự chặn tài khoản của chính mình!");
            }
            user.setIsActive(request.getIsActive());
        }

        BigDecimal updatedWage = request.getHourlyWage() != null ? request.getHourlyWage() : user.getHourlyWage();

        setupHourlyWage(user, user.getRole(), updatedWage);

        return mapToResponse(userRepository.save(user));
    }

    // 7. CHẶN / MỞ KHÓA NHANH TÀI KHOẢN (ADMIN & OWNER, hoặc tài khoản được cấp USER_LOCK)
    @Transactional
    public UserResponse updateUserStatus(Long id, boolean isActive) {
        User caller = getCurrentUser();
        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng với ID: " + id));

        validateTargetAccess(caller, user.getRole());
        validateBlockPermission(caller);

        if (caller.getId().equals(user.getId()) && !isActive) {
            throw new IllegalArgumentException("Không thể tự chặn tài khoản của chính mình!");
        }

        user.setIsActive(isActive);
        return mapToResponse(userRepository.save(user));
    }

    // 8. GIAO / THAY ĐỔI VAI TRÒ TÀI KHOẢN
    @Transactional
    public UserResponse changeUserRole(Long id, String roleName) {
        User caller = getCurrentUser();

        if (roleName == null || roleName.trim().isEmpty()) {
            throw new IllegalArgumentException("Tên vai trò mới không được để trống!");
        }

        String normalizedRoleName = roleName.trim().toUpperCase();

        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng với ID: " + id));

        // Kiểm tra quyền tác động lên tài khoản mục tiêu hiện tại
        validateTargetAccess(caller, user.getRole());

        String currentRoleName = user.getRole() == null ? "" : user.getRole().getRoleName();
        if (isStaffRole(currentRoleName) && !currentRoleName.equalsIgnoreCase(normalizedRoleName)) {
            ensureStaffIsOffShift(user, "thay đổi vai trò");
        }

        // Kiểm tra vai trò mới được phép giao theo cấp bậc của người gọi:
        if (isAdmin(caller)) {
            if (caller.getId().equals(user.getId()) && !"ADMIN".equals(normalizedRoleName)) {
                throw new IllegalArgumentException("Không thể tự hạ vai trò ADMIN của chính mình!");
            }
        } else if (isOwner(caller)) {
            if (!isManagerRole(normalizedRoleName) && !isStaffRole(normalizedRoleName) && !isCustomerRole(normalizedRoleName)) {
                throw new AccessDeniedException("Chủ quán chỉ được giao vai trò quản lý, pha chế, thu ngân, phục vụ hoặc khách hàng.");
            }
        } else if (isManager(caller)) {
            // Quản lý (MANAGER) chỉ được phân loại nhân viên giữa 3 vị trí: BARISTA, CASHIER, WAITER
            if (!isStaffRole(normalizedRoleName)) {
                throw new AccessDeniedException("Quản lý chỉ được giao các vị trí pha chế, thu ngân và phục vụ.");
            }
        } else {
            throw new AccessDeniedException("Bạn không có quyền thay đổi vai trò tài khoản!");
        }

        Role newRole = roleRepository.findByRoleNameIgnoreCase(normalizedRoleName)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy vai trò " + normalizedRoleName + " trong hệ thống!"));

        Permission stockPermission = user.getRole() != null
                && "BARISTA".equalsIgnoreCase(user.getRole().getRoleName()) && "BARISTA".equals(normalizedRoleName)
                ? user.getPermissions().stream().filter(this::isBaristaStockPermission).findFirst().orElse(null)
                : null;
        user.setRole(newRole);
        setupHourlyWage(user, newRole, user.getHourlyWage());
        syncDefaultPermissionsByRole(user, newRole);
        if (stockPermission != null) user.getPermissions().add(stockPermission);

        return mapToResponse(userRepository.save(user));
    }

    // 10. XÓA USER
    @Transactional
    public void deleteUser(Long id) {
        User caller = getCurrentUser();
        User user = userRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy người dùng để xóa!"));

        validateTargetAccess(caller, user.getRole());

        if (caller.getId().equals(user.getId())) {
            throw new IllegalArgumentException("Không thể tự xóa tài khoản của chính mình!");
        }

        ensureStaffIsOffShift(user, "xóa");

        userRepository.delete(user);
    }

    private void ensureStaffIsOffShift(User user, String operation) {
        if (!isStaffRole(user.getRole() == null ? null : user.getRole().getRoleName())) return;

        LocalDateTime now = LocalDateTime.now();
        boolean working = attendanceRepository
                .findByUserIdAndCheckOutIsNullAndCheckInIsNotNullOrderByCheckInDesc(user.getId())
                .stream()
                .anyMatch(attendance -> StaffShiftTime.isOpen(attendance, now));

        if (working) {
            throw new IllegalStateException("Không thể " + operation
                    + " nhân viên vì họ đang trong ca làm. Vui lòng chờ nhân viên kết ca rồi thử lại.");
        }
    }

    // =======================================================
    // CÁC HÀM BỔ TRỢ KIỂM TRA PHẠM VI VAI TRÒ & ĐỒNG BỘ QUYỀN
    // =======================================================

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

    private boolean isOwner(User user) {
        return user.getRole() != null && "OWNER".equalsIgnoreCase(user.getRole().getRoleName());
    }

    private boolean isManager(User user) {
        return user.getRole() != null && "MANAGER".equalsIgnoreCase(user.getRole().getRoleName());
    }

    private boolean isStaff(User user) {
        return user.getRole() != null && isStaffRole(user.getRole().getRoleName());
    }

    private boolean isManagerRole(String roleName) {
        return roleName != null && "MANAGER".equalsIgnoreCase(roleName.trim());
    }

    private boolean isCustomerRole(Role role) {
        if (role == null || role.getRoleName() == null) return false;
        return isCustomerRole(role.getRoleName());
    }

    private boolean isCustomerRole(String roleName) {
        if (roleName == null) return false;
        String name = roleName.trim().toUpperCase();
        return name.equals("CUSTOMER") || name.equals("USER");
    }

    private boolean isStaffRole(String roleName) {
        if (roleName == null) return false;
        String upperName = roleName.trim().toUpperCase();
        return upperName.equals("BARISTA") || upperName.equals("CASHIER") || upperName.equals("WAITER");
    }

    private boolean canAccessTargetRole(User caller, Role targetRole) {
        if (isAdmin(caller)) return true;
        if (targetRole == null || targetRole.getRoleName() == null) return false;

        String targetName = targetRole.getRoleName().trim().toUpperCase();

        // Chủ quán (OWNER) thao tác được với Quản lý (MANAGER), Nhân viên (BARISTA, CASHIER, WAITER) và Khách hàng (CUSTOMER)
        if (isOwner(caller)) {
            return isManagerRole(targetName) || isStaffRole(targetName) || isCustomerRole(targetName);
        }

        // Quản lý (MANAGER) thao tác được với Nhân viên (BARISTA, CASHIER, WAITER) và Khách hàng (CUSTOMER)
        if (isManager(caller)) {
            return isStaffRole(targetName) || isCustomerRole(targetName);
        }

        // Nhân viên (BARISTA, CASHIER, WAITER) chỉ thao tác được với Khách hàng (CUSTOMER)
        return isCustomerRole(targetName);
    }

    private void validateTargetAccess(User caller, Role targetRole) {
        if (!canAccessTargetRole(caller, targetRole)) {
            if (isOwner(caller)) {
                throw new AccessDeniedException("Chủ quán chỉ có quyền thao tác với Quản lý, Nhân viên và Khách hàng!");
            }
            if (isManager(caller)) {
                throw new AccessDeniedException("Quản lý chỉ có quyền thao tác với Nhân viên và Khách hàng!");
            }
            throw new AccessDeniedException("Nhân viên chỉ có quyền thêm mới tài khoản Khách hàng!");
        }
    }

    private void validateBlockPermission(User caller) {
        if (!isAdmin(caller) && !isOwner(caller) && !caller.hasExtraPermission("USER_LOCK")) {
            throw new AccessDeniedException("Chỉ Admin, Chủ quán hoặc tài khoản được cấp quyền khóa mới có thể chặn/mở khóa tài khoản!");
        }
    }

    private void syncDefaultPermissionsByRole(User user, Role role) {
        if ("ADMIN".equalsIgnoreCase(role.getRoleName())) {
            user.getPermissions().clear();
            return;
        }
        List<RolePermission> enabledRolePerms = rolePermissionRepository.findByIdRoleIdAndIsEnabledTrue(role.getId());
        Set<Permission> defaultPerms = enabledRolePerms.stream()
                .map(RolePermission::getPermission)
                .filter(permission -> !isBaristaStockPermission(permission))
                .collect(Collectors.toSet());
        user.setPermissions(defaultPerms);
    }

    private boolean isBaristaStockPermission(Permission permission) {
        return AdminPermissionService.BARISTA_STOCK_PERMISSION.equalsIgnoreCase(permission.getPermissionCode());
    }

    private void setupHourlyWage(User user, Role role, BigDecimal wage) {
        user.setHourlyWage(isCustomerRole(role) ? null : (wage != null ? wage : BigDecimal.ZERO));
    }
}
