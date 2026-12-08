package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.request.admin.CashVoucherRequest;
import danang_coffee_api.entity.CashVoucher;
import danang_coffee_api.service.admin.AdminCashVoucherService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/v1/admin/cash-vouchers")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Quản lý Thu Chi (Vouchers)", description = "Các API quản lý phiếu thu, chi, duyệt và thống kê dòng tiền")
public class AdminCashVoucherController {

    private final AdminCashVoucherService cashVoucherService;

    private Map<String, Object> mapToResponse(CashVoucher v) {
        Map<String, Object> map = new HashMap<>();
        map.put("id", v.getId());
        map.put("voucherType", v.getVoucherType() != null ? v.getVoucherType().name() : null);
        map.put("title", v.getTitle());
        map.put("amount", v.getAmount());
        map.put("note", v.getNote());
        map.put("status", v.getStatus() != null ? v.getStatus().name() : "APPROVED");
        map.put("receiptImageUrl", v.getReceiptImageUrl());
        map.put("rejectReason", v.getRejectReason());
        map.put("createdAt", v.getCreatedAt());

        if (v.getCreator() != null) {
            map.put("creatorName", v.getCreator().getFullName());
            map.put("createdByUserId", v.getCreator().getId());
        } else {
            map.put("creatorName", "Hệ thống");
        }

        if (v.getApprovedBy() != null) {
            map.put("approvedByName", v.getApprovedBy().getFullName());
            map.put("approvedAt", v.getApprovedAt());
        }

        return map;
    }

    @Operation(summary = "Lấy danh sách Phiếu Thu/Chi (Không truyền ngày sẽ lấy toàn bộ)")
    @GetMapping
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_VIEW')")
    public ResponseEntity<?> getVouchers(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String status) {
        try {
            List<CashVoucher> list = cashVoucherService.getVouchers(startDate, endDate, type, status);
            List<Map<String, Object>> responseList = list.stream()
                    .map(this::mapToResponse)
                    .collect(Collectors.toList());
            return ResponseEntity.ok(responseList);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("error", "Lỗi máy chủ khi lấy danh sách: " + e.getMessage()));
        }
    }

    @Operation(summary = "Lập phiếu thu hoặc chi. Phiếu được duyệt ngay nếu người lập có quyền duyệt.")
    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_CREATE')")
    public ResponseEntity<?> createVoucher(
            @RequestBody CashVoucherRequest request) {
        return saveVoucher(request, null);
    }

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_CREATE')")
    public ResponseEntity<?> createVoucherWithReceipt(@RequestPart("request") CashVoucherRequest request,
            @RequestPart("receiptImage") MultipartFile receiptImage) {
        return saveVoucher(request, receiptImage);
    }

    private ResponseEntity<?> saveVoucher(CashVoucherRequest request, MultipartFile receiptImage) {
        try {
            CashVoucher voucher = cashVoucherService.createVoucher(request, receiptImage);
            return ResponseEntity.status(HttpStatus.CREATED).body(mapToResponse(voucher));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Lỗi khi tạo phiếu: " + e.getMessage()));
        }
    }

    @Operation(summary = "Admin chỉnh sửa thông tin Phiếu Thu/Chi")
    @PutMapping(value = "/{id}", consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_UPDATE')")
    public ResponseEntity<?> updateVoucher(@PathVariable Long id, @RequestBody CashVoucherRequest request) {
        return saveVoucherUpdate(id, request, null);
    }

    @PutMapping(value = "/{id}", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_UPDATE')")
    public ResponseEntity<?> updateVoucherWithReceipt(@PathVariable Long id, @RequestPart("request") CashVoucherRequest request,
            @RequestPart("receiptImage") MultipartFile receiptImage) {
        return saveVoucherUpdate(id, request, receiptImage);
    }

    private ResponseEntity<?> saveVoucherUpdate(Long id, CashVoucherRequest request, MultipartFile receiptImage) {
        try {
            CashVoucher voucher = cashVoucherService.updateVoucher(id, request, receiptImage);
            return ResponseEntity.ok(mapToResponse(voucher));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", "Lỗi khi cập nhật phiếu: " + e.getMessage()));
        }
    }

    @Operation(summary = "Admin duyệt phiếu thu/chi của Thu ngân")
    @PutMapping("/{id}/approve")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_APPROVE')")
    public ResponseEntity<?> approveVoucher(@PathVariable Long id) {
        try {
            CashVoucher voucher = cashVoucherService.approveVoucher(id);
            return ResponseEntity.ok(mapToResponse(voucher));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Admin từ chối phiếu thu/chi của Thu ngân")
    @PutMapping("/{id}/reject")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_APPROVE')")
    public ResponseEntity<?> rejectVoucher(
            @PathVariable Long id,
            @RequestParam(required = false) String reason) {
        try {
            CashVoucher voucher = cashVoucherService.rejectVoucher(id, reason);
            return ResponseEntity.ok(mapToResponse(voucher));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    @Operation(summary = "Admin xóa Phiếu Thu/Chi")
    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN') or hasAuthority('CASH_VOUCHER_DELETE')")
    public ResponseEntity<?> deleteVoucher(@PathVariable Long id) {
        try {
            cashVoucherService.deleteVoucher(id);
            return ResponseEntity.ok(Map.of("message", "Đã xóa phiếu thành công!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

}
