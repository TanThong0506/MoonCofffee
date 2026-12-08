package danang_coffee_api;

import danang_coffee_api.controller.public_api.UserController;
import danang_coffee_api.entity.MembershipRank;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.MembershipRankRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.MembershipService;
import danang_coffee_api.service.public_api.CloudinaryService;
import danang_coffee_api.service.public_api.ProfileService;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProfileApiMembershipTest {
    private final UserRepository users = mock(UserRepository.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);
    private final MembershipRankRepository ranks = mock(MembershipRankRepository.class);
    private final ProfileService profiles = new ProfileService(users, encoder, mock(CloudinaryService.class),
            new MembershipService(ranks));
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new UserController(profiles)).build();

    @Test
    void profileShowsUpdatedRankAndPreservesAccumulatedSpending() throws Exception {
        var amount = new BigDecimal("90000.50");
        User customer = User.builder()
                .id(6L).email("customer@example.test").role(new Role(6, "CUSTOMER"))
                .membershipRank("GOLD").totalSpent(amount).build();
        MembershipRank bronze = rank("BRONZE", "0");
        MembershipRank gold = rank("GOLD", "75000");
        when(ranks.findAll()).thenReturn(List.of(gold, bronze));
        when(users.findByEmail(customer.getEmail())).thenReturn(Optional.of(customer));
        when(users.save(customer)).thenReturn(customer);

        var customerAuth = UsernamePasswordAuthenticationToken.authenticated(customer.getEmail(), null, List.of());
        mvc.perform(get("/api/v1/users/me").principal(customerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.membershipRank").value("BRONZE"))
                .andExpect(jsonPath("$.loyaltyPoints").value(1))
                .andExpect(jsonPath("$.totalSpent").doesNotExist());

        gold.setMinTotalSpent(new BigDecimal("50000"));

        mvc.perform(get("/api/v1/users/me").principal(customerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.membershipRank").value("GOLD"))
                .andExpect(jsonPath("$.loyaltyPoints").value(1));
        mvc.perform(put("/api/v1/users/profile").principal(customerAuth)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"fullName\":\"Test Customer\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.membershipRank").value("GOLD"))
                .andExpect(jsonPath("$.user.loyaltyPoints").value(1));
        assertEquals(amount, customer.getTotalSpent());
    }

    @Test
    void staffProfileKeepsCustomerMembershipFieldsEmpty() throws Exception {
        User staff = User.builder().email("staff@example.test").role(new Role(3, "WAITER")).build();
        when(users.findByEmail(staff.getEmail())).thenReturn(Optional.of(staff));

        mvc.perform(get("/api/v1/users/me").principal(
                        UsernamePasswordAuthenticationToken.authenticated(staff.getEmail(), null, List.of())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.membershipRank").isEmpty())
                .andExpect(jsonPath("$.loyaltyPoints").isEmpty());
    }

    private MembershipRank rank(String name, String minimumSpend) {
        MembershipRank rank = new MembershipRank();
        rank.setId("BRONZE".equals(name) ? 1 : 2);
        rank.setRankName(name);
        rank.setMinTotalSpent(new BigDecimal(minimumSpend));
        return rank;
    }
}
