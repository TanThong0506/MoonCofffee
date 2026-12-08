package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.VoucherCreateRequest;
import danang_coffee_api.dto.request.admin.VoucherUpdateRequest;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.VoucherScope;
import danang_coffee_api.exception.VoucherFieldException;
import danang_coffee_api.repository.MembershipRankRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.VoucherLineTotals;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AdminProductVoucherTest {
    private final VoucherRepository vouchers = mock(VoucherRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final ProductRepository products = mock(ProductRepository.class);
    private final MembershipRankRepository ranks = mock(MembershipRankRepository.class);
    private final PublicOrderSupport orderSupport = mock(PublicOrderSupport.class);
    private final AdminVoucherService service = new AdminVoucherService(vouchers, users, mock(AuditLogService.class),
            orderSupport, mock(EntityManager.class), ranks, products);
    private final LocalDate today = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));

    @BeforeEach
    void adminUser() {
        when(users.findById(7L)).thenReturn(Optional.of(User.builder().id(7L).role(new Role(1, "ADMIN")).build()));
    }

    @Test
    void rejectsPastStartAndAnEndBeforeTheStart() {
        var request = VoucherCreateRequest.builder().code("MOON").startDate(today.minusDays(1).atStartOfDay()).build();
        assertThatExceptionOfType(VoucherFieldException.class).isThrownBy(() -> service.createVoucher(7L, request))
                .satisfies(error -> assertThat(error.getField()).isEqualTo("startDate"));
        request.setStartDate(today.atTime(10, 0));
        request.setEndDate(today.atTime(9, 0));
        assertThatExceptionOfType(VoucherFieldException.class).isThrownBy(() -> service.createVoucher(7L, request))
                .satisfies(error -> assertThat(error.getField()).isEqualTo("endDate"));
        verify(vouchers, never()).save(any());
    }

    @Test
    void savesMultipleProductsAndOnlyTheirStandaloneLinesQualify() {
        Product first = Product.builder().id(2).build();
        Product second = Product.builder().id(5).build();
        when(products.findAllById(Set.of(2, 5))).thenReturn(List.of(first, second));
        when(vouchers.save(any())).thenAnswer(invocation -> invocation.getArgument(0));
        var request = VoucherCreateRequest.builder().code("MOON").voucherScope("SPECIFIC_PRODUCT")
                .productIds(Set.of(2, 5)).startDate(today.atStartOfDay()).endDate(today.plusDays(1).atStartOfDay()).build();
        assertThat(service.createVoucher(7L, request).getProductIds()).containsExactlyInAnyOrder(2, 5);

        var totals = new VoucherLineTotals();
        totals.add(first, null, BigDecimal.valueOf(35000));
        totals.add(second, null, BigDecimal.valueOf(45000));
        totals.add(Product.builder().id(9).build(), null, BigDecimal.valueOf(60000));
        totals.add(first, danang_coffee_api.entity.Combo.builder().allowVoucher(true).build(), BigDecimal.valueOf(70000));
        Voucher scoped = Voucher.builder().voucherScope(VoucherScope.SPECIFIC_PRODUCT).productIds(Set.of(2, 5)).build();
        assertThat(totals.total()).isEqualByComparingTo("210000");
        assertThat(totals.eligible(scoped)).isEqualByComparingTo("80000");
    }

    @Test
    void editsVoucherAudienceFromMultipleRanksToEveryone() {
        when(ranks.existsByRankNameIgnoreCase("SILVER")).thenReturn(true);
        when(ranks.existsByRankNameIgnoreCase("GOLD")).thenReturn(true);
        when(vouchers.save(any())).thenAnswer(invocation -> {
            Voucher voucher = invocation.getArgument(0);
            voucher.setId(4);
            return voucher;
        });
        when(orderSupport.heldVoucherUses(List.of(4))).thenReturn(Map.of());
        var request = VoucherCreateRequest.builder().code("MOON").targetRanks(Set.of(" silver ", "GOLD")).build();
        var created = service.createVoucher(7L, request);
        assertThat(created.getTargetRanks()).containsExactlyInAnyOrder("SILVER", "GOLD");
        assertThat(created.getAllowGuest()).isFalse();

        Voucher saved = Voucher.builder().id(4).code("MOON").voucherScope(VoucherScope.ALL_BILL).build();
        saved.setRankAudience(created.getTargetRanks());
        saved.setAllowGuest(false);
        when(vouchers.findById(4)).thenReturn(Optional.of(saved));
        var disabled = service.updateVoucher(7L, 4, VoucherUpdateRequest.builder().isActive(false).build());
        assertThat(disabled.getTargetRanks()).containsExactlyInAnyOrder("SILVER", "GOLD");
        assertThat(disabled.getAllowGuest()).isFalse();

        var everyone = service.updateVoucher(7L, 4, VoucherUpdateRequest.builder()
                .targetRanks(Set.of("ALL", "GOLD")).build());
        assertThat(everyone.getTargetRanks()).isEmpty();
        assertThat(everyone.getTargetRank()).isEqualTo("ALL");
        assertThat(everyone.getAllowGuest()).isTrue();

        var firstOrder = service.updateVoucher(7L, 4, VoucherUpdateRequest.builder()
                .targetRanks(Set.of()).voucherScope("FIRST_REGISTER").build());
        assertThat(firstOrder.getAllowGuest()).isFalse();
    }

    @Test
    void rejectsAnUnconfiguredRankWithAFieldError() {
        var request = VoucherCreateRequest.builder().code("MOON").targetRanks(Set.of("UNKNOWN")).build();
        assertThatExceptionOfType(VoucherFieldException.class).isThrownBy(() -> service.createVoucher(7L, request))
                .satisfies(error -> assertThat(error.getField()).isEqualTo("targetRanks"));
        verify(vouchers, never()).save(any());
    }

    @Test
    void retainsExistingStartDateWhenEditingAnActiveVoucher() {
        Voucher saved = Voucher.builder().id(4).code("MOON").voucherScope(VoucherScope.ALL_BILL)
                .startDate(today.minusDays(3).atStartOfDay()).endDate(today.plusDays(1).atStartOfDay()).build();
        when(vouchers.findById(4)).thenReturn(Optional.of(saved));
        when(vouchers.save(saved)).thenReturn(saved);
        when(orderSupport.heldVoucherUses(List.of(4))).thenReturn(Map.of());
        service.updateVoucher(7L, 4, VoucherUpdateRequest.builder().description("Sửa mô tả").build());
        assertThat(saved.getStartDate()).isEqualTo(today.minusDays(3).atStartOfDay());
        assertThat(saved.getDescription()).isEqualTo("Sửa mô tả");
    }
}
