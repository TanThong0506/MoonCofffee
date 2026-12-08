package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.VoucherCreateRequest;
import danang_coffee_api.dto.request.admin.VoucherUpdateRequest;
import danang_coffee_api.dto.response.admin.VoucherResponse;
import danang_coffee_api.entity.User;
import danang_coffee_api.exception.VoucherFieldException;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.admin.AdminVoucherService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/vouchers")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Voucher", description = "Các API quản lý Voucher cho Admin/Manager")
public class AdminVoucherController {

    private final AdminVoucherService adminVoucherService;
    private final UserRepository userRepository;

    // HÀM TỰ ĐỘNG MÓC ID NGUỜI DÙNG TỪ JWT TOKEN
    private Long getRequesterId(Authentication authentication) {
        if (authentication == null 
                || !authentication.isAuthenticated() 
                || "anonymousUser".equalsIgnoreCase(authentication.getName())) {
            throw new SecurityException("Vui lòng đăng nhập tài khoản Admin/Manager!");
        }

        String email = authentication.getName();
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new RuntimeException("Tài khoản '" + email + "' không tồn tại trên hệ thống!"));

        return user.getId();
    }

    @Operation(summary = "Lấy danh sách tất cả Voucher")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('VOUCHER_VIEW')")
    public ResponseEntity<?> getAllVouchers(Authentication authentication) {
        try {
            Long requesterId = getRequesterId(authentication);
            List<VoucherResponse> vouchers = adminVoucherService.getAllVouchers(requesterId);
            return ResponseEntity.ok(vouchers);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            System.err.println("❌ LỖI GET ALL VOUCHERS: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @GetMapping("/products")
    @PreAuthorize("hasRole('ADMIN') or hasAnyAuthority('VOUCHER_VIEW','VOUCHER_CREATE','VOUCHER_UPDATE')")
    public List<AdminVoucherService.VoucherProductOption> listProducts(Authentication authentication) {
        return adminVoucherService.listProductOptions(getRequesterId(authentication));
    }

    @Operation(summary = "Tạo Voucher mới")
    @PostMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('VOUCHER_CREATE')")
    public ResponseEntity<?> createVoucher(
            Authentication authentication, 
            @RequestBody VoucherCreateRequest request) {
        try {
            Long requesterId = getRequesterId(authentication);
            VoucherResponse response = adminVoucherService.createVoucher(requesterId, request);
            return ResponseEntity.status(HttpStatus.CREATED).body(response);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (VoucherFieldException e) {
            return invalidField(e);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            System.err.println("❌ LỖI CREATE VOUCHER: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @Operation(summary = "Cập nhật Voucher theo ID")
    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('VOUCHER_UPDATE')")
    public ResponseEntity<?> updateVoucher(
            Authentication authentication,
            @PathVariable("id") Integer id,
            @RequestBody VoucherUpdateRequest request) {
        try {
            Long requesterId = getRequesterId(authentication);
            VoucherResponse response = adminVoucherService.updateVoucher(requesterId, id, request);
            return ResponseEntity.ok(response);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (VoucherFieldException e) {
            return invalidField(e);
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            System.err.println("❌ LỖI UPDATE VOUCHER: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    private ResponseEntity<?> invalidField(VoucherFieldException error) {
        return ResponseEntity.badRequest().body(Map.of("message", error.getMessage(),
                "fieldErrors", Map.of(error.getField(), error.getMessage())));
    }

    @Operation(summary = "Xóa Voucher theo ID")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('VOUCHER_DELETE')")
    public ResponseEntity<?> deleteVoucher(
            Authentication authentication,
            @PathVariable("id") Integer id) {
        try {
            Long requesterId = getRequesterId(authentication);
            adminVoucherService.deleteVoucher(requesterId, id);
            return ResponseEntity.ok(Map.of("message", "Xóa Voucher thành công!"));
        } catch (ResponseStatusException e) {
            throw e;
        } catch (SecurityException e) {
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED).body(Map.of("message", e.getMessage()));
        } catch (Exception e) {
            System.err.println("❌ LỖI DELETE VOUCHER: " + e.getMessage());
            e.printStackTrace();
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }
}
