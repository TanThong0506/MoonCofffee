package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.CashVoucherRequest;
import danang_coffee_api.entity.CashVoucher;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.CashVoucherStatus;
import danang_coffee_api.enums.VoucherType;
import danang_coffee_api.repository.CashVoucherRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.OrderSocketNotifications;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AdminCashVoucherReviewTest {
    private final CashVoucherRepository vouchers = mock(CashVoucherRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final OrderSocketNotifications socket = mock(OrderSocketNotifications.class);
    private final AuditLogService audit = mock(AuditLogService.class);
    private final AdminCashVoucherService service = new AdminCashVoucherService(vouchers, users, socket, audit, null);

    @AfterEach
    void clearAuthentication() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void managerApprovesEmployeeVoucherUnderTheirOwnAccount() {
        User manager = User.builder().id(2L).email("manager@example.test").fullName("Quản lý")
                .role(new Role(2, "MANAGER")).build();
        User employee = User.builder().id(3L).fullName("Thu ngân").build();
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(manager.getEmail(), null,
                "ROLE_MANAGER", "CASH_VOUCHER_APPROVE"));
        var pending = CashVoucher.builder().id(42L).creator(employee).voucherType(VoucherType.PAYMENT)
                .title("Mua nguyên liệu").amount(BigDecimal.valueOf(50_000)).status(CashVoucherStatus.PENDING).build();
        when(users.findByEmail(manager.getEmail())).thenReturn(Optional.of(manager));
        when(vouchers.findByIdForReview(42L)).thenReturn(Optional.of(pending));
        when(vouchers.save(pending)).thenReturn(pending);

        CashVoucher approved = service.approveVoucher(42L);

        assertThat(approved.getStatus()).isEqualTo(CashVoucherStatus.APPROVED);
        assertThat(approved.getApprovedBy()).isSameAs(manager);
        verify(audit).logTwoWay(eq("APPROVE_CASH_VOUCHER"), eq("cash_vouchers"), eq(42L), eq(3L),
                anyString(), anyString(), anyString());
    }

    @Test
    void previouslyDecidedVoucherCannotBeOverwritten() {
        var voucher = CashVoucher.builder().id(42L).status(CashVoucherStatus.REJECTED).build();
        when(vouchers.findByIdForReview(42L)).thenReturn(Optional.of(voucher));

        assertThatThrownBy(() -> service.approveVoucher(42L)).isInstanceOf(IllegalStateException.class);
        voucher.setStatus(CashVoucherStatus.APPROVED);
        assertThatThrownBy(() -> service.rejectVoucher(42L, "Đã hết nhu cầu")).isInstanceOf(IllegalStateException.class);

        assertThat(voucher.getStatus()).isEqualTo(CashVoucherStatus.APPROVED);
        verify(vouchers, never()).save(any(CashVoucher.class));
        verifyNoInteractions(audit, socket);
    }

    @Test
    void createPermissionAloneSubmitsVoucherForReview() {
        assertCreation(false, CashVoucherStatus.PENDING);
    }

    @Test
    void ownerWithApprovalPermissionCanCreateAnApprovedVoucher() {
        assertCreation(true, CashVoucherStatus.APPROVED);
    }

    private void assertCreation(boolean canApprove, CashVoucherStatus expected) {
        User owner = User.builder().id(9L).email("owner@example.test").role(new Role(7, "OWNER")).build();
        String[] authorities = canApprove
                ? new String[]{"ROLE_OWNER", "CASH_VOUCHER_CREATE", "CASH_VOUCHER_APPROVE"}
                : new String[]{"ROLE_OWNER", "CASH_VOUCHER_CREATE"};
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(owner.getEmail(), null, authorities));
        when(users.findByEmail(owner.getEmail())).thenReturn(Optional.of(owner));
        when(vouchers.save(any(CashVoucher.class))).thenAnswer(invocation -> {
            CashVoucher saved = invocation.getArgument(0);
            saved.setId(43L);
            return saved;
        });
        var request = new CashVoucherRequest();
        request.setVoucherType("RECEIPT");
        request.setTitle("Đặt cọc");
        request.setAmount(BigDecimal.valueOf(50_000));

        CashVoucher saved = service.createVoucher(request, null);

        assertThat(saved.getCreator()).isSameAs(owner);
        assertThat(saved.getApprovedBy()).isSameAs(canApprove ? owner : null);
        assertThat(saved.getStatus()).isEqualTo(expected);
        verify(audit).logTwoWay(eq("CREATE_CASH_VOUCHER"), eq("cash_vouchers"), eq(43L), eq(null),
                anyString(), anyString(), eq(null));
    }
}
