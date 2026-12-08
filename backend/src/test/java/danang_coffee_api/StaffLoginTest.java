package danang_coffee_api;

import danang_coffee_api.controller.public_api.AuthController;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.exception.GlobalExceptionHandler;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.security.JwtAuthenticationFilter;
import danang_coffee_api.security.JwtService;
import danang_coffee_api.service.ManagementActivityNotifications;
import danang_coffee_api.service.public_api.AuthService;
import danang_coffee_api.service.public_api.AuthenticationService;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.Optional;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class StaffLoginTest {
    @ParameterizedTest
    @ValueSource(strings = {"ADMIN", "OWNER", "MANAGER", "STAFF", "CASHIER", "WAITER", "BARISTA", "CUSTOMER"})
    void signsInOnlyAtThePortalForTheRoleEvenWhenAnOldTokenIsPresent(String roleName) throws Exception {
        String email = "employee@example.test";
        var role = new Role();
        role.setRoleName(roleName);
        var encoder = new BCryptPasswordEncoder();
        var employee = User.builder().email(email).role(role).isActive(true)
                .password(encoder.encode("test-password")).fullName("Nhân viên kiểm thử").build();
        var repository = mock(UserRepository.class);
        when(repository.findByEmail(email)).thenReturn(Optional.of(employee));

        var provider = new DaoAuthenticationProvider();
        provider.setUserDetailsService(address -> repository.findByEmail(address).orElseThrow());
        provider.setPasswordEncoder(encoder);
        var login = new AuthenticationService(repository, new JwtService(),
                new ProviderManager(provider), mock(ManagementActivityNotifications.class));

        var previousSessions = mock(UserDetailsService.class);
        var tokenReader = mock(JwtService.class);
        var filter = new JwtAuthenticationFilter(tokenReader, previousSessions);
        var mvc = MockMvcBuilders.standaloneSetup(new AuthController(login, mock(AuthService.class)))
                .setControllerAdvice(new GlobalExceptionHandler()).addFilters(filter).build();

        String allowedPortal = switch (roleName) {
            case "ADMIN", "OWNER", "MANAGER" -> "managerlogin";
            case "CUSTOMER" -> "cutomerlogin";
            case "CASHIER", "WAITER", "BARISTA" -> "stafflogin";
            default -> null;
        };
        for (String portal : List.of("cutomerlogin", "stafflogin", "managerlogin")) {
            var result = mvc.perform(post("/api/v1/auth/" + portal).header("Authorization", "Bearer obsolete-session")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                            {"email":"employee@example.test","password":"test-password"}
                            """));
            if (portal.equals(allowedPortal)) {
                result.andExpect(status().isOk())
                        .andExpect(jsonPath("$.role").value(roleName))
                        .andExpect(jsonPath("$.token").isString());
            } else {
                result.andExpect(status().isNotFound())
                        .andExpect(jsonPath("$.code").value("LOGIN_PORTAL_MISMATCH"))
                        .andExpect(jsonPath("$.message").isString())
                        .andExpect(jsonPath("$.token").doesNotExist());
            }
        }

        mvc.perform(post("/api/v1/auth/" + (allowedPortal == null ? "stafflogin" : allowedPortal))
                .header("Authorization", "Bearer obsolete-session")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"employee@example.test","password":"incorrect-password"}
                        """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.fieldErrors.password").value("Mật khẩu không chính xác."));
        verifyNoInteractions(tokenReader, previousSessions);
    }

    @Test
    void rejectsADeletedAccountSessionOnProtectedEndpoints() throws Exception {
        var jwtService = mock(JwtService.class);
        var users = mock(UserDetailsService.class);
        when(jwtService.extractUsername("obsolete-session")).thenReturn("removed@example.test");
        when(users.loadUserByUsername("removed@example.test")).thenThrow(new UsernameNotFoundException("Missing"));
        var filter = new JwtAuthenticationFilter(jwtService, users);
        var request = new MockHttpServletRequest("GET", "/api/v1/users/me");
        request.addHeader("Authorization", "Bearer obsolete-session");
        var response = new MockHttpServletResponse();
        var chain = mock(FilterChain.class);

        filter.doFilter(request, response, chain);

        assertEquals(401, response.getStatus());
        verifyNoInteractions(chain);
    }
}
