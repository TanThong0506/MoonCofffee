package danang_coffee_api.controller.staff.cashier;

import danang_coffee_api.enums.VoucherType;
import danang_coffee_api.service.staff.CashierOrderService.CashierService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.CrossOrigin;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.multipart.MultipartFile;
import java.math.BigDecimal;

@RestController
@RequestMapping("/api/v1/staff/cashier")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Nhân viên - Thu ngân - Phiếu thu chi")
public class CashierCashVoucherController {

    private final CashierService cashierService;

    @PostMapping(value = "/cash-vouchers", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_CREATE')")
    @Operation(summary = "7.1 Tạo Phiếu Thu (RECEIPT) hoặc Phiếu Chi (PAYMENT) ở trạng thái chờ duyệt")
    public ResponseEntity<?> createCashVoucher(
            @Parameter(description = "Loại phiếu: RECEIPT (Phiếu thu) hoặc PAYMENT (Phiếu chi)")
            @RequestParam VoucherType voucherType,
            @RequestParam String title,
            @RequestParam BigDecimal amount,
            @RequestParam(required = false) String note,
            @RequestPart(value = "receiptImage", required = false) MultipartFile receiptImage,
            @RequestParam(required = false) Long cashierId) {
        return ResponseEntity.ok(cashierService.createCashVoucher(voucherType, title, amount, note, receiptImage, cashierId));
    }

    @GetMapping("/cash-vouchers")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_VIEW')")
    @Operation(summary = "Xem phiếu thu / chi, giới hạn theo giờ lập phiếu trong ca đang mở của thu ngân")
    public ResponseEntity<?> getAllCashVouchers(
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String voucherType) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(cashierService.getAllCashVouchers(status, voucherType));
    }

    @GetMapping("/cash-vouchers/{voucherId}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_VIEW')")
    @Operation(summary = "Xem chi tiết phiếu thu / chi trong phạm vi được phép")
    public ResponseEntity<?> getCashVoucher(@PathVariable Long voucherId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(cashierService.getCashVoucher(voucherId));
    }

}
