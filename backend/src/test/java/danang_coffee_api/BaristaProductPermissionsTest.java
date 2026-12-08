package danang_coffee_api;

import danang_coffee_api.config.SecurityConfig;
import danang_coffee_api.controller.admin.AdminProductController;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.security.JwtAuthenticationFilter;
import danang_coffee_api.security.JwtService;
import danang_coffee_api.service.admin.AdminProductService;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.junit.jupiter.web.SpringJUnitWebConfig;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;

import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Optional;

import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringJUnitWebConfig(BaristaProductPermissionsTest.WebConfig.class)
class BaristaProductPermissionsTest {
    private static final String PRODUCTS = "/api/v1/admin/products";
    private static final String AUTH = "Bearer product-permissions-test";
    private static final String EMAIL = "barista-test@example.test";

    @Autowired private WebApplicationContext context;
    @Autowired @Qualifier("springSecurityFilterChain") private Filter securityFilter;
    @Autowired private UserRepository users;
    @Autowired private JwtService jwt;
    @Autowired private AdminProductService products;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = MockMvcBuilders.webAppContextSetup(context).addFilters(securityFilter).build();
    }

    @Test
    void baristaRightsAreCheckedAfterEveryGrantAndRevocation() throws Exception {
        authenticate("ROLE_BARISTA");
        mvc.perform(get(PRODUCTS).header("Authorization", AUTH)).andExpect(status().isForbidden());

        authenticate("ROLE_BARISTA", "PRODUCT_VIEW");
        mvc.perform(get(PRODUCTS).header("Authorization", AUTH)).andExpect(status().isOk());
        mvc.perform(editProduct()).andExpect(status().isForbidden());
        mvc.perform(editStock()).andExpect(status().isForbidden());

        authenticate("ROLE_BARISTA", "PRODUCT_VIEW", "PRODUCT_MANAGE");
        mvc.perform(editProduct()).andExpect(status().isOk());
        mvc.perform(editStock()).andExpect(status().isForbidden());
        mvc.perform(editProductWithStock()).andExpect(status().isForbidden());

        authenticate("ROLE_BARISTA", "BARISTA_STOCK_UPDATE");
        when(products.updateStock(11, 8, 5)).thenReturn(8);
        mvc.perform(get(PRODUCTS).header("Authorization", AUTH)).andExpect(status().isOk());
        mvc.perform(editProduct()).andExpect(status().isForbidden());
        mvc.perform(editStock()).andExpect(status().isOk()).andExpect(jsonPath("$.stockQuantity").value(8));

        authenticate("ROLE_BARISTA", "PRODUCT_VIEW");
        mvc.perform(editStock()).andExpect(status().isForbidden());
    }

    @Test
    void baristaCannotUseOtherProductAdminRoutes() throws Exception {
        authenticate("ROLE_BARISTA", "PRODUCT_MANAGE", "PRODUCT_TOPPING_ASSIGN");
        mvc.perform(delete(PRODUCTS + "/11").header("Authorization", AUTH)).andExpect(status().isForbidden());
        mvc.perform(get(PRODUCTS + "/trash").header("Authorization", AUTH)).andExpect(status().isForbidden());
        mvc.perform(post(PRODUCTS).header("Authorization", AUTH)).andExpect(status().isForbidden());
        mvc.perform(patch(PRODUCTS + "/11/restore").header("Authorization", AUTH)).andExpect(status().isForbidden());
        mvc.perform(patch(PRODUCTS + "/11/toppings").header("Authorization", AUTH)).andExpect(status().isForbidden());
    }

    @Test
    void waiterAndCashierCannotUseBaristaEditorWithProductPermissions() throws Exception {
        for (String role : new String[]{"ROLE_WAITER", "ROLE_CASHIER"}) {
            authenticate(role, "PRODUCT_VIEW", "PRODUCT_UPDATE", "BARISTA_STOCK_UPDATE");
            mvc.perform(get(PRODUCTS).header("Authorization", AUTH)).andExpect(status().isForbidden());
            mvc.perform(editProduct()).andExpect(status().isForbidden());
            mvc.perform(editStock()).andExpect(status().isForbidden());
        }
    }

    @Test
    void operationalPermissionsRespectRolesAndRevocationOnTheSameSession() throws Exception {
        String baristaQueue = "/api/v1/staff/bartender/bills/pending";
        String customerBooking = "/api/v1/customer/bookings/my-bookings";
        String cashRegister = "/api/v1/staff/cashier/activity";

        authenticate("ROLE_BARISTA");
        mvc.perform(get(baristaQueue).header("Authorization", AUTH)).andExpect(status().isForbidden());
        authenticate("ROLE_BARISTA", "BARISTA_QUEUE_VIEW");
        // No operational controller in this fixture. A 404 means the security filter allowed it.
        mvc.perform(get(baristaQueue).header("Authorization", AUTH)).andExpect(status().isNotFound());
        mvc.perform(put("/api/v1/staff/bartender/items/12/complete").header("Authorization", AUTH))
                .andExpect(status().isForbidden());
        authenticate("ROLE_BARISTA", "BARISTA_QUEUE_VIEW", "BARISTA_PREPARE");
        mvc.perform(put("/api/v1/staff/bartender/items/12/complete").header("Authorization", AUTH))
                .andExpect(status().isNotFound());
        authenticate("ROLE_BARISTA");
        mvc.perform(get(baristaQueue).header("Authorization", AUTH)).andExpect(status().isForbidden());
        authenticate("ROLE_CUSTOMER", "BARISTA_QUEUE_VIEW");
        mvc.perform(get(baristaQueue).header("Authorization", AUTH)).andExpect(status().isForbidden());
        mvc.perform(get(customerBooking).header("Authorization", AUTH)).andExpect(status().isForbidden());
        authenticate("ROLE_CUSTOMER", "CUSTOMER_BOOKING");
        mvc.perform(get(customerBooking).header("Authorization", AUTH)).andExpect(status().isNotFound());
        authenticate("ROLE_MANAGER");
        mvc.perform(get(cashRegister).header("Authorization", AUTH)).andExpect(status().isForbidden());
        authenticate("ROLE_OWNER", "TABLE_ACTIVITY_VIEW");
        mvc.perform(get(cashRegister).header("Authorization", AUTH)).andExpect(status().isNotFound());
    }

    private static MockHttpServletRequestBuilder editProduct() {
        return editProduct("{\"name\":\"Cà phê\",\"categoryIds\":[1],\"price\":35000}");
    }

    private static MockHttpServletRequestBuilder editProductWithStock() {
        return editProduct("{\"name\":\"Cà phê\",\"categoryIds\":[1],\"price\":35000,\"stockQuantity\":8}");
    }

    private static MockHttpServletRequestBuilder editProduct(String json) {
        byte[] request = json.getBytes(StandardCharsets.UTF_8);
        return multipart(HttpMethod.PUT, PRODUCTS + "/11")
                .file(new MockMultipartFile("request", "request.json", MediaType.APPLICATION_JSON_VALUE, request))
                .header("Authorization", AUTH);
    }

    private static MockHttpServletRequestBuilder editStock() {
        return patch(PRODUCTS + "/11/stock").header("Authorization", AUTH)
                .contentType(MediaType.APPLICATION_JSON).content("{\"stockQuantity\":8,\"expectedStockQuantity\":5}");
    }

    private void authenticate(String... authorities) {
        User user = mock(User.class);
        when(user.isEnabled()).thenReturn(true);
        doReturn(Arrays.stream(authorities).map(SimpleGrantedAuthority::new).toList()).when(user).getAuthorities();
        when(users.findByEmail(EMAIL)).thenReturn(Optional.of(user));
        String token = AUTH.substring(7);
        when(jwt.extractUsername(token)).thenReturn(EMAIL);
        when(jwt.isTokenValid(token, user)).thenReturn(true);
    }

    @Configuration
    @EnableWebMvc
    @Import({SecurityConfig.class, AdminProductController.class})
    static class WebConfig {
        @Bean UserRepository userRepository() { return mock(UserRepository.class); }
        @Bean JwtService jwtService() { return mock(JwtService.class); }
        @Bean AdminProductService adminProductService() { return mock(AdminProductService.class); }

        @Bean
        JwtAuthenticationFilter jwtAuthenticationFilter(JwtService jwt, UserDetailsService users) {
            return new JwtAuthenticationFilter(jwt, users);
        }
    }
}
