package danang_coffee_api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.dto.response.AuditHistoryPage;
import danang_coffee_api.dto.response.AuditLogViewDTO;
import danang_coffee_api.entity.AuditLog;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AuditLogRepository;
import danang_coffee_api.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DataAccessException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Predicate;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuditLogService {
    private static final Set<String> SYSTEM_AUDIT_ROLES = Set.of("ROLE_OWNER", "ROLE_ADMIN");
    private static final Set<String> PROMOTION_TABLES = Set.of("vouchers", "combos", "membership_ranks");
    private static final List<String> STOCK_ACTIONS = List.of("CREATE_PRODUCT", "UPDATE_PRODUCT_STOCK",
            "CONSUME_PRODUCT_STOCK", "SOFT_DELETE_PRODUCT", "HARD_DELETE_PRODUCT", "RESTORE_PRODUCT");

    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;
    private final ObjectMapper objectMapper;
    private final OrderSocketNotifications socket;
    private final AuditArchiveService archive;

    /**
     * 1. Ghi log hệ thống 1 chiều (có lưu dữ liệu cũ/mới để đối soát)
     */
    @Transactional
    public void log(String action, String targetTable, Object targetId, String activity, Object oldData, Object newData) {
        User actor = getCurrentUserOrNull();
        saveAuditLog(newEntry(actor, action, targetTable, targetId)
                .description(actorName(actor) + " " + activity)
                .actorMessage("Bạn " + activity)
                .oldValue(toJson(oldData))
                .newValue(toJson(newData))
                .build());
    }

    // Lưu cùng giao dịch tồn kho. Nếu không ghi được nhật ký thì thao tác cũng không được commit.
    public void logProductStock(String action, Product product, String activity, Integer before, Integer after) {
        User actor = getCurrentUserOrNull();
        String detail = activity + ". Tồn kho: "
                + (before == null ? "chưa có" : before + " phần") + " → "
                + (after == null ? "đã xóa" : after + " phần") + ".";

        AuditLog entry = newEntry(actor, action, "products", product.getId())
                .description(actorName(actor) + " " + detail)
                .actorMessage("Bạn " + detail)
                .oldValue(before == null ? null : toJson(Map.of("stockQuantity", before)))
                .newValue(after == null ? null : toJson(Map.of("stockQuantity", after)))
                .build();
        saveAuditLog(entry);
    }

    /**
     * 2. Ghi 1 dòng log duy nhất cho cả Người thực hiện (Actor) và Người nhận (Recipient)
     */
    @Transactional
    public void logTwoWay(
            String action,
            String targetTable,
            Object targetId,
            Long recipientId,
            String systemDescription,
            String actorMessage,
            String recipientMessage
    ) {
        saveAuditLog(newEntry(getCurrentUserOrNull(), action, targetTable, targetId)
                .recipientId(recipientId)
                .description(systemDescription)
                .actorMessage(actorMessage)
                .recipientMessage(recipientMessage)
                .build());
    }

    private AuditLog.AuditLogBuilder newEntry(User actor, String action, String targetTable, Object targetId) {
        return AuditLog.builder()
                .actorId(actor != null ? actor.getId() : null)
                .actorEmail(actor != null ? actor.getEmail() : "SYSTEM")
                .actorRole(actor != null && actor.getRole() != null ? actor.getRole().getRoleName() : "SYSTEM")
                .action(action)
                .targetTable(targetTable)
                .targetId(targetId != null ? String.valueOf(targetId) : null)
                .ipAddress(extractClientIp());
    }

    private String actorName(User actor) {
        if (actor == null) return "Hệ thống";
        if (actor.getFullName() != null && !actor.getFullName().isBlank()) return actor.getFullName();
        return actor.getEmail();
    }

    private void saveAuditLog(AuditLog entry) {
        entry.setDescription(limitMessage(entry.getDescription()));
        entry.setActorMessage(limitMessage(entry.getActorMessage()));
        entry.setRecipientMessage(limitMessage(entry.getRecipientMessage()));
        try {
            pushRealtimeNotifications(auditLogRepository.save(entry));
        } catch (DataAccessException error) {
            log.error("Không thể lưu nhật ký [{}]", entry.getAction(), error);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Chưa lưu được nhật ký hoạt động. Vui lòng thử lại.", error);
        }
    }

    private String limitMessage(String message) {
        if (message == null || message.codePointCount(0, message.length()) <= 500) return message;
        return message.substring(0, message.offsetByCodePoints(0, 499)) + "…";
    }

    /**
     * Đẩy thông báo WebSocket sau khi giao dịch lưu nhật ký commit.
     */
    private void pushRealtimeNotifications(AuditLog savedLog) {
        if (savedLog == null) return;
        try {
            if (savedLog.getCreatedAt() == null) {
                savedLog.setCreatedAt(LocalDateTime.now());
            }

            // 1. Gửi cho người trực tiếp thao tác (Actor -> "Bạn đã...")
            if (savedLog.getActorId() != null) {
                AuditLogViewDTO actorDto = AuditLogViewDTO.fromEntity(savedLog, savedLog.getActorId());
                socket.convertAndSend("/topic/notifications/" + savedLog.getActorId(), actorDto);
            }

            // 2. Gửi cho người nhận liên quan (Recipient -> Khách hàng / Nhân viên)
            if (savedLog.getRecipientId() != null && !savedLog.getRecipientId().equals(savedLog.getActorId())) {
                AuditLogViewDTO recipientDto = AuditLogViewDTO.fromEntity(savedLog, savedLog.getRecipientId());
                socket.convertAndSend("/topic/notifications/" + savedLog.getRecipientId(), recipientDto);
            }

            // 3. Chuyển nhật ký tổng quát đến kênh phù hợp với quyền xem.
            AuditLogViewDTO adminDto = AuditLogViewDTO.fromEntity(savedLog, null);
            String destination = "cash_vouchers".equals(savedLog.getTargetTable())
                    ? "/topic/notifications/cash-vouchers" : "/topic/notifications/admin";
            socket.convertAndSend(destination, adminDto);
        } catch (Exception e) {
            log.warn("Không thể đẩy thông báo WebSocket cho AuditLog [{}]: {}", savedLog.getId(), e.getMessage());
        }
    }

    public AuditHistoryPage<AuditLog> searchHistory(String targetTable, String action, String keyword,
                                                    LocalDateTime fromDate, LocalDateTime toDate, int page, int size) {
        PageRequest recent = historyWindow(page, size);
        var pending = auditLogRepository.searchLogs(targetTable, action, keyword, fromDate, toDate, recent).getContent();
        String phrase = keyword == null ? "" : searchable(keyword);
        return archive.readHistory(pending, entry ->
                (targetTable == null || targetTable.isEmpty() || targetTable.equalsIgnoreCase(entry.getTargetTable()))
                && (action == null || action.isEmpty() || action.equalsIgnoreCase(entry.getAction()))
                && (fromDate == null || !entry.getCreatedAt().isBefore(fromDate))
                && (toDate == null || !entry.getCreatedAt().isAfter(toDate))
                && (phrase.isEmpty() || searchable(entry.getActorEmail()).contains(phrase)
                        || searchable(entry.getDescription()).contains(phrase)
                        || searchable(entry.getTargetId()).contains(phrase)), page, size);
    }

    public AuditHistoryPage<AuditLogViewDTO> getMyActivities(int page, int size) {
        User currentUser = getCurrentUserOrNull();
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Không xác định được người dùng đang đăng nhập.");
        }

        var roles = SecurityContextHolder.getContext().getAuthentication().getAuthorities();
        PageRequest recent = historyWindow(page, size);
        Long userId = currentUser.getId();
        Predicate<AuditLog> visible = entry -> Objects.equals(userId, entry.getActorId())
                || Objects.equals(userId, entry.getRecipientId());
        List<AuditLog> pending;
        if (roles.stream().anyMatch(authority -> SYSTEM_AUDIT_ROLES.contains(authority.getAuthority()))) {
            pending = auditLogRepository.findAll(recent.withSort(Sort.by(Sort.Direction.DESC, "id"))).getContent();
            visible = entry -> true;
        } else if (roles.stream().anyMatch(authority -> "ROLE_MANAGER".equals(authority.getAuthority()))) {
            var trackedTables = new HashSet<>(PROMOTION_TABLES);
            if (roles.stream().anyMatch(authority -> "CASH_VOUCHER_VIEW".equals(authority.getAuthority()))) {
                trackedTables.add("cash_vouchers");
            }
            pending = auditLogRepository.findManagementBellActivities(userId, STOCK_ACTIONS, trackedTables, recent).getContent();
            visible = visible.or(entry -> trackedTables.contains(entry.getTargetTable())
                    || ("products".equals(entry.getTargetTable()) && STOCK_ACTIONS.contains(entry.getAction())));
        } else {
            pending = auditLogRepository.findPersonalActivities(userId, recent).getContent();
        }
        return archive.readHistory(pending, visible, page, size)
                .map(entry -> AuditLogViewDTO.fromEntity(entry, userId));
    }

    private PageRequest historyWindow(int page, int size) {
        if (page < 0 || size < 1 || size > 100 || (long) page * size + size >= Integer.MAX_VALUE) {
            throw new IllegalArgumentException("Trang nhật ký không hợp lệ. Mỗi trang có thể lấy từ 1 đến 100 bản ghi.");
        }
        return PageRequest.of(0, page * size + size + 1);
    }

    private String searchable(String value) {
        if (value == null) return "";
        return java.text.Normalizer.normalize(value.toLowerCase(Locale.ROOT), java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "").replace('đ', 'd');
    }

    @Scheduled(fixedDelayString = "${audit.outbox.flush-interval-ms:60000}", initialDelayString = "${audit.outbox.flush-interval-ms:60000}")
    public void flushAuditOutbox() {
        try {
            archive.archiveOlderThan(LocalDateTime.now().minusMinutes(1), 10);
        } catch (RuntimeException error) {
            log.warn("Chưa chuyển được hết nhật ký lên Cloudinary. Hàng đợi sẽ được thử lại ({})",
                    error.getClass().getSimpleName());
        }
    }

    public long archiveLogsOlderThanDays(int days) {
        if (days < 1) throw new IllegalArgumentException("Số ngày giữ lại tối thiểu phải từ 1 ngày trở lên.");
        return archive.archiveOlderThan(LocalDateTime.now().minusDays(days));
    }

    private User getCurrentUserOrNull() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        if (auth.getPrincipal() instanceof User user) return user;
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }

    private String toJson(Object data) {
        if (data == null) return null;
        if (data instanceof String str) return str;
        try {
            return objectMapper.writeValueAsString(data);
        } catch (Exception e) {
            return String.valueOf(data);
        }
    }

    private String extractClientIp() {
        try {
            ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            if (attrs == null) return null;
            HttpServletRequest request = attrs.getRequest();
            String xForwardedFor = request.getHeader("X-Forwarded-For");
            if (xForwardedFor != null && !xForwardedFor.isBlank()) {
                return xForwardedFor.split(",")[0].trim();
            }
            return request.getRemoteAddr();
        } catch (Exception e) {
            return null;
        }
    }
}
