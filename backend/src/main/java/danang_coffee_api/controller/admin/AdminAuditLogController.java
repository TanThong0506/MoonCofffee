package danang_coffee_api.controller.admin;

import danang_coffee_api.dto.response.AuditLogViewDTO;
import danang_coffee_api.entity.AuditLog;
import danang_coffee_api.dto.response.AuditHistoryPage;
import danang_coffee_api.service.AuditArchiveService;
import danang_coffee_api.service.AuditLogService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@CrossOrigin("*")
@Tag(name = "Nhật ký Hoạt động (Audit Log)", description = "Tra cứu lịch sử thao tác hệ thống và thông báo hoạt động cá nhân")
public class AdminAuditLogController {

    private final AuditLogService auditLogService;
    private final AuditArchiveService archive;

    @Operation(summary = "Lấy toàn bộ Audit Log hệ thống (Dành cho ADMIN & OWNER)")
    @GetMapping("/admin/audit-logs")
    @PreAuthorize("hasAnyRole('ADMIN', 'OWNER')")
    public ResponseEntity<AuditHistoryPage<AuditLog>> getAuditLogs(
            @RequestParam(required = false) String targetTable,
            @RequestParam(required = false) String action,
            @RequestParam(required = false) String keyword,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime fromDate,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime toDate,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return ResponseEntity.ok(auditLogService.searchHistory(targetTable, action, keyword, fromDate, toDate, page, size));
    }

    @Operation(summary = "Lấy thông báo hoạt động theo quyền của tài khoản")
    @GetMapping("/audit-logs/my")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<AuditHistoryPage<AuditLogViewDTO>> getMyActivities(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "15") int size
    ) {
        return ResponseEntity.ok(auditLogService.getMyActivities(page, size));
    }

    @Operation(summary = "Chuyển nhật ký cũ hơn X ngày sang kho JSON (mặc định 30 ngày)")
    @DeleteMapping("/admin/audit-logs/cleanup")
    @PreAuthorize("hasAnyRole('ADMIN', 'OWNER')")
    public ResponseEntity<?> manualCleanup(@RequestParam(defaultValue = "30") int days) {
        long archived = auditLogService.archiveLogsOlderThanDays(days);
        return ResponseEntity.ok(Map.of("message", "Đã lưu " + archived + " bản ghi nhật ký lên Cloudinary."));
    }

    @GetMapping("/admin/audit-logs/archives")
    @PreAuthorize("hasAnyRole('ADMIN', 'OWNER')")
    public List<String> listArchives() {
        return archive.listArchives();
    }

    @GetMapping("/admin/audit-logs/archives/{name}")
    @PreAuthorize("hasAnyRole('ADMIN', 'OWNER')")
    public ResponseEntity<byte[]> downloadArchive(@PathVariable String name) {
        byte[] file = archive.download(name);
        return ResponseEntity.ok().contentType(MediaType.APPLICATION_JSON).cacheControl(CacheControl.noStore())
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + name + "\"")
                .body(file);
    }
}
