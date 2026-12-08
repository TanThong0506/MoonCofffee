package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.response.admin.*;
import danang_coffee_api.service.admin.AdminInvoiceStatisticService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin/dashboard")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Admin - Thống kê & Hóa đơn", description = "Các API doanh thu, biểu đồ đồ uống/topping, danh sách, chi tiết, sửa và xóa hóa đơn")
public class AdminInvoiceStatisticController {

    private static final String FULL_REVENUE_ACCESS = "hasRole('ADMIN') or (hasRole('OWNER') and hasAuthority('REVENUE_VIEW'))";
    private static final String MANAGER_SALES_ACCESS = "hasAnyRole('MANAGER','ADMIN')";
    private static final String INVOICE_VIEW = "hasRole('ADMIN') or (hasAnyRole('OWNER','MANAGER') and hasAuthority('INVOICE_VIEW'))";
    private static final String INVOICE_UPDATE = "hasRole('ADMIN') or (hasAnyRole('OWNER','MANAGER') and hasAuthority('INVOICE_VIEW') and hasAuthority('INVOICE_UPDATE'))";
    private static final String INVOICE_DELETE = "hasRole('ADMIN') or (hasAnyRole('OWNER','MANAGER') and hasAuthority('INVOICE_VIEW') and hasAuthority('INVOICE_DELETE'))";
    private final AdminInvoiceStatisticService dashboardService;

    @Operation(summary = "1. Lấy dữ liệu Tổng quan")
    @GetMapping("/summary")
    @PreAuthorize(FULL_REVENUE_ACCESS)
    public ResponseEntity<DashboardSummaryResponse> getSummary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        if (startDate == null) startDate = LocalDate.now().withDayOfMonth(1);
        if (endDate == null) endDate = LocalDate.now();
        return ResponseEntity.ok(dashboardService.getDashboardSummary(startDate, endDate));
    }

    @Operation(summary = "Xem số lượng bán theo ngày và danh sách hóa đơn trong khoảng ngày đã chọn")
    @GetMapping("/manager-sales")
    @PreAuthorize(MANAGER_SALES_ACCESS)
    public ResponseEntity<ManagerSalesResponse> getManagerSales(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        validateRange(startDate, endDate);
        boolean includeInvoices = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority()) || "INVOICE_VIEW".equals(authority.getAuthority()));
        return ResponseEntity.ok(dashboardService.getManagerSales(startDate, endDate, includeInvoices));
    }

    @Operation(summary = "Xem món và thông tin thanh toán của hóa đơn trong khoảng ngày đã chọn")
    @GetMapping("/manager-sales/invoices/{id}")
    @PreAuthorize(INVOICE_VIEW)
    public ResponseEntity<ManagerSalesResponse.InvoiceDetail> getManagerInvoice(
            @PathVariable Integer id,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        validateRange(startDate, endDate);
        return ResponseEntity.ok(dashboardService.findManagerInvoice(id, startDate, endDate)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Không tìm thấy hóa đơn đã thanh toán trong khoảng ngày đã chọn.")));
    }

    private static void validateRange(LocalDate startDate, LocalDate endDate) {
        if (startDate.isAfter(endDate)) {
            throw new IllegalArgumentException("Ngày kết thúc phải từ ngày bắt đầu trở đi.");
        }
    }

    @Operation(summary = "2. Lấy danh sách Hóa đơn đã thanh toán theo khoảng thời gian")
    @GetMapping("/invoices-by-date")
    @PreAuthorize(INVOICE_VIEW)
    public ResponseEntity<List<InvoiceResponse>> getInvoicesByDate(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        validateRange(startDate, endDate);
        return ResponseEntity.ok(dashboardService.getInvoicesByDateRange(startDate, endDate));
    }

    @Operation(summary = "3. Xem chi tiết 1 Hóa đơn (kèm món, topping & pha chế)")
    @GetMapping("/invoices/{id}")
    @PreAuthorize(INVOICE_VIEW)
    public ResponseEntity<?> getInvoiceDetail(@PathVariable Integer id) {
        try {
            return ResponseEntity.ok(dashboardService.getInvoiceDetailById(id));
        } catch (RuntimeException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @Operation(summary = "3.1 Sửa phương thức thanh toán, ghi chú hóa đơn và ghi Audit Log")
    @PutMapping("/invoices/{id}")
    @PreAuthorize(INVOICE_UPDATE)
    public ResponseEntity<?> updateInvoice(@PathVariable Integer id, @RequestBody Map<String, Object> payload) {
        try {
            return ResponseEntity.ok(dashboardService.updateInvoice(id, payload));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @Operation(summary = "3.2 Xóa Hóa đơn (bắt buộc kèm lý do ghi Audit Log)")
    @DeleteMapping("/invoices/{id}")
    @PreAuthorize(INVOICE_DELETE)
    public ResponseEntity<?> deleteInvoice(
            @PathVariable Integer id,
            @RequestParam(required = false) String reason,
            @RequestBody(required = false) Map<String, Object> body) {
        try {
            String finalReason = reason;
            if ((finalReason == null || finalReason.trim().isEmpty()) && body != null) {
                Object bodyReason = body.get("reason") != null ? body.get("reason") : body.get("auditNote");
                if (bodyReason != null) {
                    finalReason = String.valueOf(bodyReason);
                }
            }
            dashboardService.deleteInvoice(id, finalReason);
            return ResponseEntity.ok(Map.of("message", "Đã xóa hóa đơn #" + id + " và ghi nhận nhật ký hệ thống!"));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @Operation(summary = "4. Lấy danh sách Sản phẩm bán chạy")
    @GetMapping("/top-products")
    @PreAuthorize(FULL_REVENUE_ACCESS)
    public ResponseEntity<List<ProductSalesResponse>> getTopProducts(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        return ResponseEntity.ok(dashboardService.getTopSellingProductsByDate(startDate, endDate));
    }

    @Operation(summary = "5. Biểu đồ doanh thu & đồ uống theo ngày")
    @GetMapping("/revenue-chart")
    @PreAuthorize(FULL_REVENUE_ACCESS)
    public ResponseEntity<List<RevenueDayResponse>> getRevenueChart(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        return ResponseEntity.ok(dashboardService.getRevenueChartData(startDate, endDate));
    }

    @Operation(summary = "6. Lấy danh sách Topping bán chạy")
    @GetMapping("/top-toppings")
    @PreAuthorize(FULL_REVENUE_ACCESS)
    public ResponseEntity<List<ToppingSalesResponse>> getTopToppings(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate) {
        return ResponseEntity.ok(dashboardService.getTopSellingToppingsByDate(startDate, endDate));
    }

}
