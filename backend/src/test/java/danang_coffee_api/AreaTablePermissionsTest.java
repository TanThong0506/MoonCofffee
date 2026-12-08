package danang_coffee_api;

import danang_coffee_api.controller.admin.AdminTableController;
import danang_coffee_api.dto.request.admin.CoffeeTableRequest;
import danang_coffee_api.service.admin.AdminTableService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.authorization.method.AuthorizationManagerBeforeMethodInterceptor;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

class AreaTablePermissionsTest {
    private final AdminTableService tables = mock(AdminTableService.class);
    private final AdminTableController controller;

    AreaTablePermissionsTest() {
        ProxyFactory proxy = new ProxyFactory(new AdminTableController(tables));
        proxy.setProxyTargetClass(true);
        proxy.addAdvisor(AuthorizationManagerBeforeMethodInterceptor.preAuthorize());
        controller = (AdminTableController) proxy.getProxy();
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void managerWithViewPermissionCannotChangeTables() {
        authenticate("ROLE_MANAGER", "AREA_VIEW", "TABLE_VIEW");
        assertThrows(AccessDeniedException.class, () -> controller.createTable(new CoffeeTableRequest()));
        assertThrows(AccessDeniedException.class, () -> controller.updateTable(1, new CoffeeTableRequest()));
        assertThrows(AccessDeniedException.class, () -> controller.deleteTable(1));
        verifyNoInteractions(tables);
    }

    @Test
    void ownerWithTableUpdatePermissionCanOnlyUpdate() {
        authenticate("ROLE_OWNER", "TABLE_UPDATE");
        CoffeeTableRequest request = new CoffeeTableRequest();
        controller.updateTable(1, request);
        assertThrows(AccessDeniedException.class, () -> controller.deleteTable(1));
        verify(tables).updateTable(1, request);
    }

    @Test
    void adminCanDeleteWithoutIndividualTablePermission() {
        authenticate("ROLE_ADMIN");
        controller.deleteTable(1);
        verify(tables).deleteTable(1);
    }

    private void authenticate(String... authorities) {
        SecurityContextHolder.getContext().setAuthentication(
                UsernamePasswordAuthenticationToken.authenticated("test-user", null,
                        Arrays.stream(authorities).map(SimpleGrantedAuthority::new).toList()));
    }
}
