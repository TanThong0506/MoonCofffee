package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.CashVoucherRequest;
import danang_coffee_api.entity.CashVoucher;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.CashVoucherStatus;
import danang_coffee_api.enums.VoucherType;
import danang_coffee_api.repository.CashVoucherRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.public_api.CloudinaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class AdminCashVoucherService {

    private final CashVoucherRepository cashVoucherRepository;
    private final UserRepository userRepository;
    private final OrderSocketNotifications socket;
    private final AuditLogService auditLogService;
    private final CloudinaryService cloudinaryService;

    private User getCurrentLoggedInUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }

    private String getUserDisplayName(User user) {
        if (user == null) return "Quản trị viên";
        if (user.getFullName() != null && !user.getFullName().trim().isEmpty()) {
            return user.getFullName().trim();
        }
        if (user.getUsername() != null && !user.getUsername().trim().isEmpty()) {
            return user.getUsername().trim();
        }
        return user.getEmail() != null ? user.getEmail() : "Quản trị viên";
    }

    private String getRoleDisplayLabel(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) {
            return "Quản trị viên";
        }
        return switch (user.getRole().getRoleName().trim().toUpperCase()) {
            case "ADMIN" -> "Admin";
            case "OWNER" -> "Chủ quán";
            case "MANAGER" -> "Quản lý";
            case "CASHIER" -> "Thu ngân";
            case "BARISTA" -> "Pha chế";
            case "WAITER" -> "Phục vụ";
            default -> "Nhân viên";
        };
    }

    private String getVoucherTypeLabel(VoucherType type) {
        return type == VoucherType.RECEIPT ? "phiếu thu" : "phiếu chi";
    }

    private String formatCurrency(BigDecimal amount) {
        if (amount == null) return "0đ";
        NumberFormat nf = NumberFormat.getInstance(Locale.of("vi", "VN"));
        return nf.format(amount) + "đ";
    }

    // 1. Lấy toàn bộ phiếu thu/chi & yêu cầu của nhân viên (ưu tiên PENDING lên đầu - Không ghi log)
    @Transactional(readOnly = true)
    public List<CashVoucher> getVouchers(LocalDate startDate, LocalDate endDate, String type, String status) {
        List<CashVoucher> list;

        if (startDate != null && endDate != null) {
            LocalDateTime start = startDate.atStartOfDay();
            LocalDateTime end = endDate.atTime(LocalTime.MAX);
            if (type != null && !type.isBlank() && !type.equalsIgnoreCase("ALL")) {
                VoucherType voucherType = VoucherType.valueOf(type.toUpperCase());
                list = cashVoucherRepository.findByVoucherTypeAndCreatedAtBetweenOrderByCreatedAtDesc(voucherType, start, end);
            } else {
                list = cashVoucherRepository.findByCreatedAtBetweenOrderByCreatedAtDesc(start, end);
            }
        } else {
            list = cashVoucherRepository.findAllByOrderByCreatedAtDesc();
            if (type != null && !type.isBlank() && !type.equalsIgnoreCase("ALL")) {
                VoucherType voucherType = VoucherType.valueOf(type.toUpperCase());
                list = list.stream()
                        .filter(v -> v.getVoucherType() == voucherType)
                        .toList();
            }
        }

        if (status != null && !status.isBlank() && !status.equalsIgnoreCase("ALL")) {
            CashVoucherStatus voucherStatus = CashVoucherStatus.valueOf(status.toUpperCase());
            list = list.stream()
                    .filter(v -> v.getStatus() == voucherStatus)
                    .toList();
        }

        return list.stream()
                .sorted(Comparator
                        .comparingInt((CashVoucher v) -> v.getStatus() == CashVoucherStatus.PENDING ? 0 : 1)
                        .thenComparing(CashVoucher::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .toList();
    }

    private User requireCurrentUser() {
        User actor = getCurrentLoggedInUser();
        if (actor == null) throw new AccessDeniedException("Không xác định được tài khoản đang thao tác.");
        return actor;
    }

    @Transactional
    public CashVoucher createVoucher(CashVoucherRequest request, MultipartFile receiptImage) {
        User admin = requireCurrentUser();
        if (request.getVoucherType() == null || request.getVoucherType().isBlank()) {
            throw new RuntimeException("Vui lòng chọn loại phiếu (RECEIPT hoặc PAYMENT)");
        }
        if (request.getTitle() == null || request.getTitle().isBlank()) {
            throw new RuntimeException("Vui lòng nhập tiêu đề / nội dung phiếu");
        }
        if (request.getAmount() == null || request.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
            throw new RuntimeException("Số tiền phiếu thu/chi phải lớn hơn 0");
        }

        boolean approveAtCreation = SecurityContextHolder.getContext().getAuthentication().getAuthorities().stream()
                .anyMatch(authority -> "ROLE_ADMIN".equals(authority.getAuthority())
                        || "CASH_VOUCHER_APPROVE".equals(authority.getAuthority()));

        CashVoucher voucher = CashVoucher.builder()
                .voucherType(VoucherType.valueOf(request.getVoucherType().toUpperCase()))
                .title(request.getTitle().trim())
                .amount(request.getAmount())
                .note(request.getNote())
                .receiptImageUrl(resolveReceiptImage(request.getReceiptImageUrl(), receiptImage))
                .status(approveAtCreation ? CashVoucherStatus.APPROVED : CashVoucherStatus.PENDING)
                .creator(admin)
                .approvedBy(approveAtCreation ? admin : null)
                .approvedAt(approveAtCreation ? LocalDateTime.now() : null)
                .build();

        CashVoucher saved = cashVoucherRepository.save(voucher);
        String typeLabel = getVoucherTypeLabel(saved.getVoucherType());
        String amountStr = formatCurrency(saved.getAmount());
        String actorName = getUserDisplayName(admin);
        String roleLabel = getRoleDisplayLabel(admin);
        String statusNote = approveAtCreation ? " và duyệt ngay khi lập" : " và gửi chờ duyệt";

        notifyCashiers("CASH_VOUCHER_CREATED");

        auditLogService.logTwoWay(
                "CREATE_CASH_VOUCHER",
                "cash_vouchers",
                saved.getId(),
                null,
                roleLabel + " (" + actorName + ") đã tạo " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ")" + statusNote,
                "Bạn đã tạo " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ")" + statusNote,
                null
        );

        return saved;
    }

    // 3. Admin chỉnh sửa bất kỳ phiếu thu/chi nào (mọi trạng thái)
    @Transactional
    public CashVoucher updateVoucher(Long id, CashVoucherRequest request) {
        return updateVoucher(id, request, null);
    }

    @Transactional
    public CashVoucher updateVoucher(Long id, CashVoucherRequest request, MultipartFile receiptImage) {
        User currentUser = getCurrentLoggedInUser();
        CashVoucher voucher = cashVoucherRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy phiếu thu/chi ID: " + id));

        if (request.getVoucherType() != null && !request.getVoucherType().isBlank()) {
            voucher.setVoucherType(VoucherType.valueOf(request.getVoucherType().toUpperCase()));
        }
        if (request.getTitle() != null && !request.getTitle().isBlank()) {
            voucher.setTitle(request.getTitle().trim());
        }
        if (request.getAmount() != null) {
            if (request.getAmount().compareTo(BigDecimal.ZERO) <= 0) {
                throw new RuntimeException("Số tiền phiếu thu/chi phải lớn hơn 0");
            }
            voucher.setAmount(request.getAmount());
        }
        if (request.getNote() != null) {
            voucher.setNote(request.getNote());
        }
        if (request.getReceiptImageUrl() != null || (receiptImage != null && !receiptImage.isEmpty())) {
            voucher.setReceiptImageUrl(resolveReceiptImage(request.getReceiptImageUrl(), receiptImage));
        }

        CashVoucher saved = cashVoucherRepository.save(voucher);

        User creator = saved.getCreator();
        boolean isSelf = (creator == null || (currentUser != null && creator.getId().equals(currentUser.getId())));
        Long recipientId = isSelf ? null : creator.getId();

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String targetCreatorName = creator != null ? getUserDisplayName(creator) : "nhân viên";
        String typeLabel = getVoucherTypeLabel(saved.getVoucherType());
        String amountStr = formatCurrency(saved.getAmount());

        notifyCashiers("CASH_VOUCHER_UPDATED");

        String actorMessage = isSelf
                ? "Bạn đã chỉnh sửa " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ")"
                : "Bạn đã chỉnh sửa " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của " + targetCreatorName;

        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + actorName + ") đã chỉnh sửa " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của bạn";

        String systemDescription = isSelf
                ? roleLabel + " (" + actorName + ") đã chỉnh sửa " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ")"
                : roleLabel + " (" + actorName + ") đã chỉnh sửa " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của " + targetCreatorName;

        auditLogService.logTwoWay(
                "UPDATE_CASH_VOUCHER",
                "cash_vouchers",
                saved.getId(),
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );

        return saved;
    }

    // 4. Duyệt phiếu do Thu ngân gửi lên (PENDING -> APPROVED -> cộng/trừ thẳng vào doanh thu)
    @Transactional
    public CashVoucher approveVoucher(Long id) {
        CashVoucher voucher = requirePendingVoucher(id);
        User admin = requireCurrentUser();

        voucher.setStatus(CashVoucherStatus.APPROVED);
        voucher.setApprovedBy(admin);
        voucher.setApprovedAt(LocalDateTime.now());
        voucher.setRejectReason(null);

        CashVoucher saved = cashVoucherRepository.save(voucher);

        User creator = saved.getCreator();
        boolean isSelf = (creator == null || (admin != null && creator.getId().equals(admin.getId())));
        Long recipientId = isSelf ? null : creator.getId();

        String approverName = getUserDisplayName(admin);
        String roleLabel = getRoleDisplayLabel(admin);
        String targetCreatorName = creator != null ? getUserDisplayName(creator) : "nhân viên";
        String typeLabel = getVoucherTypeLabel(saved.getVoucherType());
        String amountStr = formatCurrency(saved.getAmount());

        notifyCashiers("CASH_VOUCHER_APPROVED");

        String actorMessage = isSelf
                ? "Bạn đã duyệt " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ")"
                : "Bạn đã duyệt " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của " + targetCreatorName;

        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + approverName + ") đã duyệt " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của bạn";

        String systemDescription = isSelf
                ? roleLabel + " (" + approverName + ") đã duyệt " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ")"
                : roleLabel + " (" + approverName + ") đã duyệt " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của " + targetCreatorName;

        auditLogService.logTwoWay(
                "APPROVE_CASH_VOUCHER",
                "cash_vouchers",
                saved.getId(),
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );

        return saved;
    }

    // 5. Từ chối phiếu do Thu ngân gửi lên (PENDING -> REJECTED -> không cộng/trừ vào doanh thu)
    @Transactional
    public CashVoucher rejectVoucher(Long id, String reason) {
        CashVoucher voucher = requirePendingVoucher(id);
        User admin = requireCurrentUser();

        String resolvedReason = (reason != null && !reason.isBlank()) ? reason.trim() : "Chứng từ không hợp lệ";

        voucher.setStatus(CashVoucherStatus.REJECTED);
        voucher.setApprovedBy(admin);
        voucher.setApprovedAt(LocalDateTime.now());
        voucher.setRejectReason(resolvedReason);

        CashVoucher saved = cashVoucherRepository.save(voucher);

        User creator = saved.getCreator();
        boolean isSelf = (creator == null || (admin != null && creator.getId().equals(admin.getId())));
        Long recipientId = isSelf ? null : creator.getId();

        String approverName = getUserDisplayName(admin);
        String roleLabel = getRoleDisplayLabel(admin);
        String targetCreatorName = creator != null ? getUserDisplayName(creator) : "nhân viên";
        String typeLabel = getVoucherTypeLabel(saved.getVoucherType());
        String amountStr = formatCurrency(saved.getAmount());

        notifyCashiers("CASH_VOUCHER_REJECTED");

        String actorMessage = isSelf
                ? "Bạn đã từ chối " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") - Lý do: " + resolvedReason
                : "Bạn đã từ chối " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của " + targetCreatorName + " (Lý do: " + resolvedReason + ")";

        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + approverName + ") đã từ chối " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của bạn (Lý do: " + resolvedReason + ")";

        String systemDescription = isSelf
                ? roleLabel + " (" + approverName + ") đã từ chối " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ")"
                : roleLabel + " (" + approverName + ") đã từ chối " + typeLabel + " \"" + saved.getTitle() + "\" (" + amountStr + ") của " + targetCreatorName + " (Lý do: " + resolvedReason + ")";

        auditLogService.logTwoWay(
                "REJECT_CASH_VOUCHER",
                "cash_vouchers",
                saved.getId(),
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );

        return saved;
    }

    private CashVoucher requirePendingVoucher(Long id) {
        CashVoucher voucher = cashVoucherRepository.findByIdForReview(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy phiếu thu/chi #" + id));
        if (voucher.getStatus() != CashVoucherStatus.PENDING) {
            throw new IllegalStateException("Phiếu này đã được xử lý trước đó.");
        }
        return voucher;
    }

    // 6. Xóa bất kỳ phiếu thu/chi nào
    @Transactional
    public void deleteVoucher(Long id) {
        User currentUser = getCurrentLoggedInUser();
        CashVoucher voucher = cashVoucherRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy phiếu thu/chi ID: " + id));

        User creator = voucher.getCreator();
        String title = voucher.getTitle();
        String typeLabel = getVoucherTypeLabel(voucher.getVoucherType());
        String amountStr = formatCurrency(voucher.getAmount());

        cashVoucherRepository.delete(voucher);

        boolean isSelf = (creator == null || (currentUser != null && creator.getId().equals(currentUser.getId())));
        Long recipientId = isSelf ? null : creator.getId();

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String targetCreatorName = creator != null ? getUserDisplayName(creator) : "nhân viên";

        notifyCashiers("CASH_VOUCHER_DELETED");

        String actorMessage = isSelf
                ? "Bạn đã xóa " + typeLabel + " \"" + title + "\" (" + amountStr + ")"
                : "Bạn đã xóa " + typeLabel + " \"" + title + "\" (" + amountStr + ") của " + targetCreatorName;

        String recipientMessage = isSelf
                ? null
                : roleLabel + " (" + actorName + ") đã xóa " + typeLabel + " \"" + title + "\" (" + amountStr + ") của bạn";

        String systemDescription = isSelf
                ? roleLabel + " (" + actorName + ") đã xóa " + typeLabel + " \"" + title + "\" (" + amountStr + ")"
                : roleLabel + " (" + actorName + ") đã xóa " + typeLabel + " \"" + title + "\" (" + amountStr + ") của " + targetCreatorName;

        auditLogService.logTwoWay(
                "DELETE_CASH_VOUCHER",
                "cash_vouchers",
                id,
                recipientId,
                systemDescription,
                actorMessage,
                recipientMessage
        );
    }

    private void notifyCashiers(String type) {
        socket.convertAndSend("/topic/cashiers", Map.of("type", type));
    }

    private String resolveReceiptImage(String existing, MultipartFile receiptImage) {
        if (receiptImage == null || receiptImage.isEmpty()) return existing;
        try {
            return cloudinaryService.uploadImage(receiptImage, "smartcoffee_receipts");
        } catch (IOException e) {
            throw new IllegalStateException("Không thể tải ảnh chứng từ. Vui lòng thử lại.", e);
        }
    }

}
