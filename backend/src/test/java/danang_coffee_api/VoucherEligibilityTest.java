package danang_coffee_api;

import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.entity.MembershipRank;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.VoucherScope;
import danang_coffee_api.repository.MembershipRankRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.MembershipService;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.mock;

@ExtendWith(MockitoExtension.class)
class VoucherEligibilityTest {
    @Mock private VoucherRepository vouchers;
    @Mock private EntityManager entityManager;
    private final MembershipRankRepository ranks = mock(MembershipRankRepository.class);
    @Spy private MembershipService membership = new MembershipService(ranks);
    @InjectMocks private PublicOrderSupport support;

    @Test
    void listUsesCustomerTypeRankAndEligibleOrderTotal() {
        MembershipRank gold = new MembershipRank();
        gold.setId(1);
        gold.setRankName("GOLD");
        gold.setMinTotalSpent(BigDecimal.valueOf(50000));
        when(ranks.findAll()).thenReturn(List.of(gold));
        when(vouchers.findVisibleVouchers(any())).thenReturn(List.of(
                voucher("PUBLIC", "ALL", true, 20),
                voucher("GUEST", "GUEST", true, 20),
                voucher("GOLD", "GOLD", false, 40),
                voucher("GOLD_BIG", "GOLD", false, 100),
                voucher("SILVER", "SILVER", false, 40)));

        assertEquals(List.of("PUBLIC", "GOLD"), codes(customer("BRONZE", 50000), 50));
        assertEquals(List.of("PUBLIC", "GUEST"), codes(null, 50));
        assertEquals(List.of(), codes(customer("BRONZE", 50000), 0));
    }

    @Test
    void listsAndAppliesVouchersForAnySelectedRank() {
        MembershipRank bronze = new MembershipRank();
        bronze.setRankName("BRONZE");
        bronze.setMinTotalSpent(BigDecimal.ZERO);
        MembershipRank silver = new MembershipRank();
        silver.setRankName("SILVER");
        silver.setMinTotalSpent(BigDecimal.valueOf(50000));
        MembershipRank gold = new MembershipRank();
        gold.setRankName("GOLD");
        gold.setMinTotalSpent(BigDecimal.valueOf(100000));
        when(ranks.findAll()).thenReturn(List.of(bronze, silver, gold));

        Voucher selected = voucher("SELECTED", "GOLD", false, 0);
        selected.setRankAudience(Set.of("GOLD", "SILVER"));
        Voucher everyone = voucher("EVERYONE", "ALL", true, 0);
        when(vouchers.findVisibleVouchers(any())).thenReturn(List.of(selected, everyone));
        User silverCustomer = customer("BRONZE", 50000);
        User goldCustomer = customer("BRONZE", 100000);
        User bronzeCustomer = customer("BRONZE", 0);

        support.validateVoucherEligibilityForCustomer(selected, silverCustomer);
        support.validateVoucherEligibilityForCustomer(selected, goldCustomer);
        assertThrows(IllegalArgumentException.class, () -> support.validateVoucherEligibilityForCustomer(selected, bronzeCustomer));
        assertThrows(IllegalArgumentException.class, () -> support.validateVoucherEligibilityForCustomer(selected, null));
        support.validateVoucherEligibilityForCustomer(everyone, null);
        assertEquals(Set.of("GOLD", "SILVER"), support.getEligibleVouchers(silverCustomer, BigDecimal.TEN)
                .getFirst().getTargetRanks());
        assertEquals(List.of("SELECTED", "EVERYONE"), codes(goldCustomer, 40));
        assertEquals(List.of("EVERYONE"), codes(bronzeCustomer, 40));
        assertEquals(List.of("EVERYONE"), codes(null, 40));
    }

    @Test
    void applyValidationRejectsTheSameIneligibleCustomerTypes() {
        Voucher first = voucher("FIRST", "ALL", false, 0);
        first.setVoucherScope(VoucherScope.FIRST_REGISTER);
        assertThrows(IllegalArgumentException.class, () -> support.validateVoucherEligibilityForCustomer(first, null));
        support.validateVoucherEligibilityForCustomer(first, customer("BRONZE", 0));
        assertThrows(IllegalArgumentException.class,
                () -> support.validateVoucherEligibilityForCustomer(first, customer("BRONZE", 10)));
        assertThrows(IllegalArgumentException.class,
                () -> support.validateVoucherEligibilityForCustomer(voucher("GUEST", "GUEST", true, 0), customer("GOLD", 0)));
        assertThrows(IllegalArgumentException.class,
                () -> support.validateVoucherEligibilityForCustomer(voucher("GOLD", "GOLD", false, 0), customer("SILVER", 0)));
    }

    @Test
    void lastHeldUseStaysVisibleButCannotBeClaimedByAnotherOrder() {
        ReflectionTestUtils.setField(support, "entityManager", entityManager);
        Voucher voucher = voucher("LAST", "ALL", true, 0);
        voucher.setId(12);
        voucher.setUsageLimit(3);
        voucher.setUsedCount(2);
        VoucherRepository.HeldUse held = mock(VoucherRepository.HeldUse.class);
        when(held.getVoucherId()).thenReturn(12);
        when(held.getUses()).thenReturn(1L);
        when(vouchers.findHeldUses(List.of(12))).thenReturn(List.of(held));
        when(vouchers.findVisibleVouchers(any())).thenReturn(List.of(voucher));

        assertEquals(0, support.getEligibleVouchers(null, BigDecimal.TEN).getFirst().getRemainingUses());
        var error = assertThrows(IllegalArgumentException.class, () -> support.requireVoucherSlot(voucher, null));
        assertTrue(error.getMessage().contains("Hết ưu đãi"));
        support.requireVoucherSlot(voucher, voucher);
        when(vouchers.findHeldUses(List.of(12))).thenReturn(List.of());
        support.requireVoucherSlot(voucher, null);
        assertEquals(1, support.getEligibleVouchers(null, BigDecimal.TEN).getFirst().getRemainingUses());
        assertEquals(2, voucher.getUsedCount());
    }

    @Test
    void expiredVoucherIsListedWithItsOwnStatusAndCannotBeApplied() {
        ReflectionTestUtils.setField(support, "entityManager", entityManager);
        Voucher expired = voucher("OLD", "ALL", true, 0);
        expired.setIsActive(true);
        expired.setEndDate(LocalDateTime.now().minusDays(1));
        Voucher current = voucher("CURRENT", "ALL", true, 0);
        current.setEndDate(LocalDateTime.now().plusDays(1));
        when(vouchers.findVisibleVouchers(any())).thenReturn(List.of(current, expired));

        var options = support.getEligibleVouchers(null, BigDecimal.TEN);
        assertEquals(List.of("CURRENT", "OLD"), options.stream().map(AvailableVoucherResponse::getCode).toList());
        assertEquals(List.of(false, true), options.stream().map(AvailableVoucherResponse::isExpired).toList());
        assertTrue(assertThrows(IllegalArgumentException.class, () -> support.requireVoucherSlot(expired, null))
                .getMessage().contains("hết hạn"));
    }

    private List<String> codes(User user, long amount) {
        return support.getEligibleVouchers(user, BigDecimal.valueOf(amount)).stream()
                .map(AvailableVoucherResponse::getCode).toList();
    }

    private Voucher voucher(String code, String rank, boolean guest, long minimum) {
        Voucher voucher = new Voucher();
        voucher.setCode(code);
        voucher.setTargetRank(rank);
        voucher.setAllowGuest(guest);
        voucher.setMinOrderAmount(BigDecimal.valueOf(minimum));
        voucher.setVoucherScope(VoucherScope.ALL_BILL);
        return voucher;
    }

    private User customer(String rank, long spent) {
        Role role = new Role();
        role.setRoleName("CUSTOMER");
        User user = new User();
        user.setRole(role);
        user.setMembershipRank(rank);
        user.setTotalSpent(BigDecimal.valueOf(spent));
        return user;
    }
}
