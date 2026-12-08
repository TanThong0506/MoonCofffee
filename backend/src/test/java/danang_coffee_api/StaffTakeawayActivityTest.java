package danang_coffee_api;

import danang_coffee_api.controller.staff.common.StaffActivityController;
import danang_coffee_api.dto.request.public_api.OrderRequest;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.public_api.OrderPaymentService;
import danang_coffee_api.service.staff.CashierOrderService.StaffActivityService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class StaffTakeawayActivityTest {
    @Mock private StaffActivityService activity;
    @Mock private UserRepository users;
    @Mock private AttendanceRepository attendance;
    @InjectMocks private OrderPaymentService payments;

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "OWNER"})
    void managementIdentityUsesTheAuthenticatedPrincipalWithoutAnAttendanceRequirement(String roleName) {
        User actor = new User();
        actor.setId(25L);
        actor.setEmail("operator@example.test");
        actor.setIsActive(true);
        actor.setRole(new Role(2, roleName));
        when(users.findByEmail(actor.getEmail())).thenReturn(Optional.of(actor));
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(actor.getEmail(), null, "ROLE_" + roleName));
        try {
            assertThat(payments.resolveCashPaymentActor().getId()).isEqualTo(25L);
            verifyNoInteractions(attendance);
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void takeawayRoutesReturnTheOrderSourceExpectedByTheManager() throws Exception {
        var mvc = MockMvcBuilders.standaloneSetup(new StaffActivityController(activity, null)).build();
        var row = Map.<String, Object>of("orderId", 12, "source", "ORDER_TABLE", "paymentStatus", "UNPAID");
        when(activity.createOrder(isNull(), any(OrderRequest.class))).thenReturn(row);
        when(activity.takeawayOrders()).thenReturn(List.of(row));

        mvc.perform(post("/api/v1/staff/common/activity/orders/takeaway")
                        .contentType("application/json").content("{\"items\":[{\"productId\":9,\"quantity\":1}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("ORDER_TABLE"));
        mvc.perform(get("/api/v1/staff/common/activity/orders/takeaway"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].orderId").value(12));
    }

    @Test
    void takeawaysExposeAuthorizationErrorsAsForbidden() throws Exception {
        when(activity.takeawayOrders()).thenThrow(new AccessDeniedException("Không có quyền thao tác"));
        MockMvcBuilders.standaloneSetup(new StaffActivityController(activity, null)).build()
                .perform(get("/api/v1/staff/common/activity/orders/takeaway"))
                .andExpect(status().isForbidden());
    }
}
