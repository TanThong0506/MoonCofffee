package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.dto.response.staff.CashVoucherResponse;
import danang_coffee_api.entity.Attendance;
import danang_coffee_api.entity.CashVoucher;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.CashVoucherStatus;
import danang_coffee_api.enums.VoucherType;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.CashVoucherRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.OrderSocketNotifications;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class CashierCashVoucherServiceTest {
    private final CashVoucherRepository vouchers = mock(CashVoucherRepository.class);
    private final AttendanceRepository attendances = mock(AttendanceRepository.class);
    private final CashierService.CashierSupport support = mock(CashierService.CashierSupport.class);
    private final AuditLogService audit = mock(AuditLogService.class);
    private final CashierCashVoucherService service = new CashierCashVoucherService(vouchers, null,
            mock(OrderSocketNotifications.class), support, new CashierShiftService(attendances), audit);
    private final User cashier = User.builder().id(3L).role(new Role(4, "CASHIER")).build();

    @Test
    void cashierCanReadAndFilterAllVouchersCreatedDuringTheShift() {
        LocalDateTime opened = openShift();
        CashVoucher ownReceipt = voucher(16L, cashier, opened, VoucherType.RECEIPT, CashVoucherStatus.PENDING);
        User manager = User.builder().id(2L).fullName("Quản lý").build();
        CashVoucher managerPayment = voucher(17L, manager, opened.plusMinutes(1), VoucherType.PAYMENT, CashVoucherStatus.APPROVED);
        managerPayment.setNote("Mua nguyên liệu");
        when(vouchers.findByCreatedAtBetweenOrderByCreatedAtDesc(eq(opened),
                argThat(cutoff -> !cutoff.isBefore(managerPayment.getCreatedAt()))))
                .thenReturn(List.of(managerPayment, ownReceipt));
        when(vouchers.findByIdAndCreatedAtBetween(eq(17L), eq(opened),
                argThat(cutoff -> !cutoff.isBefore(managerPayment.getCreatedAt())))).thenReturn(Optional.of(managerPayment));

        assertThat(service.getAllCashVouchers(null, null)).extracting(CashVoucherResponse::getId)
                .containsExactly(17L, 16L);
        assertThat(service.getAllCashVouchers("approved", "payment")).extracting(CashVoucherResponse::getId)
                .containsExactly(17L);
        assertThat(service.getCashVoucher(17L).getNote()).isEqualTo("Mua nguyên liệu");
        assertThatThrownBy(() -> service.getCashVoucher(4L)).isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void cashierWithoutAnOpenShiftCannotReadTheListOrDetails() {
        when(support.resolveStaff(null)).thenReturn(cashier);

        assertThatThrownBy(() -> service.getAllCashVouchers(null, null)).isInstanceOf(AccessDeniedException.class);
        assertThatThrownBy(() -> service.getCashVoucher(17L)).isInstanceOf(AccessDeniedException.class);
        verifyNoInteractions(vouchers);
    }

    @Test
    void managementReadsTheExistingHistoryWithoutAnOpenCashierShift() {
        User manager = User.builder().id(2L).role(new Role(2, "MANAGER")).build();
        CashVoucher oldReceipt = voucher(14L, manager, LocalDateTime.now().minusDays(2),
                VoucherType.RECEIPT, CashVoucherStatus.APPROVED);
        when(support.resolveStaff(null)).thenReturn(manager);
        when(vouchers.findAll()).thenReturn(List.of(oldReceipt));
        when(vouchers.findById(14L)).thenReturn(Optional.of(oldReceipt));

        assertThat(service.getAllCashVouchers(null, null)).extracting(CashVoucherResponse::getId).containsExactly(14L);
        assertThat(service.getCashVoucher(14L).getId()).isEqualTo(14L);
        verifyNoInteractions(attendances);
    }

    @Test
    void cashierCreationIsAuditedAndAwaitsReview() {
        openShift();
        when(vouchers.save(any(CashVoucher.class))).thenAnswer(invocation -> {
            CashVoucher saved = invocation.getArgument(0);
            saved.setId(42L);
            return saved;
        });

        var voucher = service.createCashVoucher(VoucherType.RECEIPT, "Đặt cọc", BigDecimal.valueOf(50_000),
                null, null, null);

        assertThat(voucher.getStatus()).isEqualTo("PENDING");
        assertThat(voucher.getApprovedByUserId()).isNull();
        assertThat(voucher.getCreatedByUserId()).isEqualTo(3L);
        verify(audit).log(eq("CREATE_CASH_VOUCHER"), eq("cash_vouchers"), eq(42L),
                argThat(message -> message.contains("chờ duyệt")), eq(null), any());
    }

    private LocalDateTime openShift() {
        LocalDateTime opened = LocalDateTime.now().minusMinutes(30);
        Attendance shift = new Attendance();
        shift.setCheckIn(opened);
        shift.setShiftDate(LocalDate.now());
        when(support.resolveStaff(null)).thenReturn(cashier);
        when(attendances.findByUserIdAndCheckOutIsNullAndCheckInIsNotNullOrderByCheckInDesc(3L))
                .thenReturn(List.of(shift));
        return opened;
    }

    private static CashVoucher voucher(long id, User creator, LocalDateTime createdAt, VoucherType type, CashVoucherStatus status) {
        return CashVoucher.builder().id(id).creator(creator).createdAt(createdAt)
                .voucherType(type).status(status).amount(BigDecimal.valueOf(60_000)).build();
    }
}
