package danang_coffee_api.controller.customer;

import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.entity.User;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/customer/vouchers")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Customer - Voucher", description = "Lấy danh sách Voucher khả dụng cho khách hàng")
public class CustomerVoucherController {

    private final PublicOrderSupport orderSupport;

    @Operation(summary = "Lấy danh sách Voucher tôi có thể dùng")
    @GetMapping("/my-vouchers")
    public List<AvailableVoucherResponse> getMyAvailableVouchers(@AuthenticationPrincipal User user) {
        if (user == null) throw new AccessDeniedException("Vui lòng đăng nhập để xem voucher.");
        return orderSupport.getEligibleVouchers(user, null);
    }
}
