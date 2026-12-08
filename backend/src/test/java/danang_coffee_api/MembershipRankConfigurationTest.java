package danang_coffee_api;

import danang_coffee_api.controller.admin.AdminRankController;
import danang_coffee_api.controller.admin.AdminRankController.RankRequest;
import danang_coffee_api.entity.MembershipRank;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.repository.MembershipRankRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.MembershipService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.authorization.method.AuthorizationManagerBeforeMethodInterceptor;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class MembershipRankConfigurationTest {
    private final MembershipRankRepository ranks = mock(MembershipRankRepository.class);
    private final VoucherRepository vouchers = mock(VoucherRepository.class);
    private final AuditLogService audit = mock(AuditLogService.class);
    private final AdminRankController controller;

    MembershipRankConfigurationTest() {
        ProxyFactory proxy = new ProxyFactory(new AdminRankController(ranks, vouchers, new MembershipService(ranks), audit));
        proxy.setProxyTargetClass(true);
        proxy.addAdvisor(AuthorizationManagerBeforeMethodInterceptor.preAuthorize());
        controller = (AdminRankController) proxy.getProxy();
    }

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @ParameterizedTest
    @ValueSource(strings = {"ROLE_ADMIN", "ROLE_OWNER", "ROLE_MANAGER"})
    void managementCanCreateEditAndRemovePointThresholds(String role) {
        authenticate(role);
        when(ranks.saveAndFlush(any(MembershipRank.class))).thenAnswer(invocation -> {
            MembershipRank saved = invocation.getArgument(0);
            if (saved.getId() == null) saved.setId(2);
            return saved;
        });
        assertEquals(5, controller.createRank(new RankRequest("Bạc", BigDecimal.valueOf(5), 2)).minPoints());

        MembershipRank rank = new MembershipRank();
        rank.setId(1);
        rank.setRankName("BẠC");
        rank.setMinTotalSpent(new BigDecimal("250000"));
        when(ranks.findById(1)).thenReturn(Optional.of(rank));
        when(ranks.findAll()).thenReturn(List.of(rank));

        assertEquals(5, controller.getAllRanks().getFirst().minPoints());
        var changed = controller.updateRank(1, new RankRequest("Trăng bạc", BigDecimal.valueOf(6), 2));
        assertEquals(6, changed.minPoints());
        assertEquals(new BigDecimal("300000"), rank.getMinTotalSpent());
        verify(vouchers).renameTargetRank("BẠC", "TRĂNG BẠC");
        verify(audit).log(eq("CREATE_MEMBERSHIP_RANK"), eq("membership_ranks"), eq(2),
                contains("đã tạo hạng thành viên"), isNull(), any());
        verify(audit).log(eq("UPDATE_MEMBERSHIP_RANK"), eq("membership_ranks"), eq(1),
                contains("TRĂNG BẠC"), any(), eq(changed));

        controller.deleteRank(1);
        verify(vouchers).disableForDeletedRank("TRĂNG BẠC");
        verify(ranks).delete(rank);
        verify(audit).log(eq("DELETE_MEMBERSHIP_RANK"), eq("membership_ranks"), eq(1),
                contains("đã xóa hạng thành viên"), eq(changed), isNull());
    }

    @Test
    void renamesAndRemovesRanksWithoutExpandingVoucherAudience() {
        authenticate("ROLE_MANAGER");
        MembershipRank rank = new MembershipRank();
        rank.setId(1);
        rank.setRankName("BẠC");
        rank.setMinTotalSpent(BigDecimal.ZERO);
        when(ranks.findById(1)).thenReturn(Optional.of(rank));
        when(ranks.findAll()).thenReturn(List.of(rank));
        Voucher multiple = new Voucher();
        multiple.setRankAudience(Set.of("BẠC", "VÀNG"));
        Voucher single = new Voucher();
        single.setRankAudience(Set.of("BẠC"));
        when(vouchers.findTargetingRank("BẠC")).thenReturn(List.of(multiple, single));
        when(vouchers.findTargetingRank("TRĂNG BẠC")).thenReturn(List.of(multiple, single));

        controller.updateRank(1, new RankRequest("Trăng bạc", BigDecimal.ZERO, 0));
        assertEquals(Set.of("TRĂNG BẠC", "VÀNG"), multiple.applicableRanks());
        assertEquals(Set.of("TRĂNG BẠC"), single.applicableRanks());

        controller.deleteRank(1);
        assertEquals(Set.of("VÀNG"), multiple.applicableRanks());
        assertEquals(Set.of("TRĂNG BẠC"), single.applicableRanks());
        assertFalse(single.getIsActive());
    }

    @Test
    void cashierCannotConfigureRanks() {
        authenticate("ROLE_CASHIER");
        assertThrows(AccessDeniedException.class,
                () -> controller.createRank(new RankRequest("Bạc", BigDecimal.TEN, 2)));
        verifyNoInteractions(ranks, vouchers, audit);
    }

    @Test
    void rejectsFractionalAndNegativePointThresholds() {
        authenticate("ROLE_ADMIN");
        assertThrows(IllegalArgumentException.class,
                () -> controller.createRank(new RankRequest("Bạc", new BigDecimal("1.5"), 2)));
        assertThrows(IllegalArgumentException.class,
                () -> controller.createRank(new RankRequest("Bạc", BigDecimal.valueOf(-1), 2)));
        verifyNoInteractions(ranks, vouchers, audit);
    }

    private void authenticate(String role) {
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken("test-user", null, role));
    }
}
