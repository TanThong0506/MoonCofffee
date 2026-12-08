package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.PermissionAssignRequest;
import danang_coffee_api.entity.Permission;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.PermissionRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static danang_coffee_api.service.admin.AdminPermissionService.BARISTA_STOCK_PERMISSION;
import static danang_coffee_api.service.admin.AdminPermissionService.BARISTA_STOCK_PERMISSION_CHANGED;
import static danang_coffee_api.service.staff.StaffBookingService.BOOKING_APPROVE_PERMISSION;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BaristaStockPermissionTest {
    @Mock private UserRepository users;
    @Mock private PermissionRepository permissions;
    @Mock private AuditLogService audit;
    @Mock private EntityManager entityManager;
    @InjectMocks private AdminPermissionService service;

    private final Permission stock = Permission.builder().id(12L).permissionCode(BARISTA_STOCK_PERMISSION).build();
    private final User barista = User.builder().id(5L).fullName("An").role(new Role(5, "BARISTA")).build();

    @BeforeEach
    void injectEntityManager() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void adminCanEnableAndDisableThePermissionAndNotifyTheBaristaBothTimes() {
        setUpActor("ADMIN");

        assertThat(barista.hasExtraPermission(BARISTA_STOCK_PERMISSION)).isFalse();
        assertThat(service.updateUserPermissions(5L, request(12L))).containsExactly(12L);
        assertThat(service.updateUserPermissions(5L, request())).isEmpty();

        verify(audit).logTwoWay(BARISTA_STOCK_PERMISSION_CHANGED, "users", 5L, 5L,
                "Minh đã cấp quyền cập nhật tồn kho cho An.", "Bạn đã cấp quyền cập nhật tồn kho cho An.",
                "Admin đã cấp quyền cập nhật tồn kho cho bạn.");
        verify(audit).logTwoWay(BARISTA_STOCK_PERMISSION_CHANGED, "users", 5L, 5L,
                "Minh đã thu hồi quyền cập nhật tồn kho cho An.", "Bạn đã thu hồi quyền cập nhật tồn kho cho An.",
                "Admin đã thu hồi quyền cập nhật tồn kho của bạn.");
    }

    @Test
    void ownerCannotGrantOrRemoveTheBaristasStockPermission() {
        setUpActor("OWNER");

        assertThat(service.updateUserPermissions(5L, request(12L))).isEmpty();
        barista.getPermissions().add(stock);
        assertThat(service.updateUserPermissions(5L, request())).containsExactly(12L);
        verifyNoInteractions(audit);
    }

    @Test
    void syncingRoleDefaultsDoesNotGrantStockToNewBaristasOrRemoveIndividualGrants() {
        authenticate("ADMIN");
        barista.getPermissions().add(stock);
        var newBarista = User.builder().id(6L).role(new Role(5, "BARISTA")).build();
        when(users.findAll()).thenReturn(List.of(barista, newBarista));
        when(permissions.findAll()).thenReturn(List.of(stock));
        stubRoleQuery("SELECT role_name FROM roles WHERE id = :roleId", List.of("BARISTA"));
        stubMandatoryRolePermissions();

        assertThat(service.updateRolePermissions(5L, request(12L), true)).isEmpty();
        assertThat(barista.hasExtraPermission(BARISTA_STOCK_PERMISSION)).isTrue();
        assertThat(newBarista.hasExtraPermission(BARISTA_STOCK_PERMISSION)).isFalse();
        verifyNoInteractions(audit);
    }

    private void setUpActor(String role) {
        authenticate(role);
        when(users.findById(5L)).thenReturn(Optional.of(barista));
        when(permissions.findByPermissionCodeIgnoreCase(BARISTA_STOCK_PERMISSION)).thenReturn(Optional.of(stock));
        if ("OWNER".equals(role)) {
            when(permissions.findByPermissionCodeIgnoreCase(BOOKING_APPROVE_PERMISSION)).thenReturn(Optional.empty());
        }
        when(permissions.findAllById(Set.of(12L))).thenReturn(List.of(stock));
        stubMandatoryRolePermissions();
    }

    private void authenticate(String role) {
        var actor = User.builder().id(1L).fullName("Minh").role(new Role(1, role)).build();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(actor, null, actor.getAuthorities()));
    }

    private void stubMandatoryRolePermissions() {
        stubRoleQuery("SELECT permission_id FROM role_permissions WHERE role_id = :roleId AND is_mandatory = 1", List.of());
    }

    private void stubRoleQuery(String sql, List<?> result) {
        var query = mock(Query.class);
        when(entityManager.createNativeQuery(sql)).thenReturn(query);
        when(query.setParameter("roleId", 5L)).thenReturn(query);
        when(query.getResultList()).thenReturn(result);
    }

    private PermissionAssignRequest request(Long... ids) {
        var request = new PermissionAssignRequest();
        request.setPermissionIds(List.of(ids));
        return request;
    }
}
