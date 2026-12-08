package danang_coffee_api;

import danang_coffee_api.config.SecurityConfig;
import danang_coffee_api.controller.admin.AdminCashVoucherController;
import danang_coffee_api.controller.staff.cashier.CashierCashVoucherController;
import danang_coffee_api.dto.response.staff.CashVoucherResponse;
import danang_coffee_api.entity.CashVoucher;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.CashVoucherStatus;
import danang_coffee_api.enums.VoucherType;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.security.JwtAuthenticationFilter;
import danang_coffee_api.security.JwtService;
import danang_coffee_api.service.admin.AdminCashVoucherService;
import danang_coffee_api.service.staff.CashierOrderService.CashierService;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.math.BigDecimal;
import java.util.Arrays;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringJUnitWebConfig(CashVoucherPermissionsTest.WebConfig.class)
class CashVoucherPermissionsTest {
    private static final String MANAGEMENT = "/api/v1/admin/cash-vouchers";
    private static final String CASHIER = "/api/v1/staff/cashier/cash-vouchers";
    private static final String EMAIL = "cash-voucher-test@example.test";
    private static final String TOKEN = "cash-voucher-test-token";
    private static final String AUTH = "Bearer " + TOKEN;

    @Autowired private WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") private Filter securityFilter;
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    @Autowired private AdminCashVoucherService management;
    @Autowired private CashierService cashier;
    private MockMvc mvc;

    @BeforeEach
    void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(securityFilter).build();
    }

    @Test
    void cashierCreatesWithPermissionAndCannotReview() throws Exception {
        when(cashier.createCashVoucher(VoucherType.RECEIPT, "Đặt cọc", BigDecimal.TEN, null, null, null))
                .thenReturn(CashVoucherResponse.builder().id(42L).status("PENDING").build());
        var create = multipart(CASHIER).header("Authorization", AUTH).param("voucherType", "RECEIPT")
                .param("title", "Đặt cọc").param("amount", "10");

        authenticate("ROLE_CASHIER", "CASHIER_ACTIVITY");
        mvc.perform(create).andExpect(status().isForbidden());
        mvc.perform(get(CASHIER).header("Authorization", AUTH)).andExpect(status().isForbidden());

        authenticate("ROLE_CASHIER", "CASHIER_ACTIVITY", "CASH_VOUCHER_CREATE", "CASH_VOUCHER_VIEW", "CASH_VOUCHER_APPROVE");
        mvc.perform(create).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PENDING"));
        mvc.perform(get(CASHIER).header("Authorization", AUTH)).andExpect(status().isOk());
        mvc.perform(put(CASHIER + "/42/approve").header("Authorization", AUTH)).andExpect(status().isNotFound());
        mvc.perform(put(MANAGEMENT + "/42/approve").header("Authorization", AUTH)).andExpect(status().isForbidden());
        mvc.perform(put(MANAGEMENT + "/42/reject").header("Authorization", AUTH)).andExpect(status().isForbidden());
    }

    @Test
    void managementRoutesApplyCreationAndReviewPermissionsIndependently() throws Exception {
        var voucher = CashVoucher.builder().id(42L).status(CashVoucherStatus.APPROVED).build();
        when(management.createVoucher(any(), isNull())).thenReturn(voucher);
        when(management.approveVoucher(42L)).thenReturn(voucher);
        var create = post(MANAGEMENT).header("Authorization", AUTH).contentType(MediaType.APPLICATION_JSON)
                .content("{\"voucherType\":\"RECEIPT\",\"title\":\"Đặt cọc\",\"amount\":10}");
        var approve = put(MANAGEMENT + "/42/approve").header("Authorization", AUTH);

        for (String role : new String[]{"ROLE_MANAGER", "ROLE_OWNER"}) {
            authenticate(role, "CASH_VOUCHER_CREATE");
            mvc.perform(create).andExpect(status().isCreated());
            mvc.perform(approve).andExpect(status().isForbidden());
            authenticate(role, "CASH_VOUCHER_APPROVE");
            mvc.perform(create).andExpect(status().isForbidden());
            mvc.perform(approve).andExpect(status().isOk());
        }
        authenticate("ROLE_ADMIN");
        mvc.perform(create).andExpect(status().isCreated());
        mvc.perform(approve).andExpect(status().isOk());
    }

    private void authenticate(String... authorities) {
        User user = mock(User.class);
        when(user.isEnabled()).thenReturn(true);
        doReturn(Arrays.stream(authorities).map(SimpleGrantedAuthority::new).toList()).when(user).getAuthorities();
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(user));
        when(jwt.extractUsername(TOKEN)).thenReturn(EMAIL);
        when(jwt.isTokenValid(TOKEN, user)).thenReturn(true);
    }

    @Configuration
    @EnableWebMvc
    @Import({SecurityConfig.class, AdminCashVoucherController.class, CashierCashVoucherController.class})
    static class WebConfig {
        @Bean UserRepository userRepository() { return mock(UserRepository.class); }
        @Bean JwtService jwtService() { return mock(JwtService.class); }
        @Bean AdminCashVoucherService adminCashVoucherService() { return mock(AdminCashVoucherService.class); }
        @Bean CashierService cashierService() { return mock(CashierService.class); }
        @Bean JwtAuthenticationFilter jwtAuthenticationFilter(JwtService jwt, UserDetailsService users) {
            return new JwtAuthenticationFilter(jwt, users);
        }
    }
}
