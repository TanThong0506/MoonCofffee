package danang_coffee_api.service.staff.CashierOrderService;

import danang_coffee_api.dto.response.staff.CashVoucherResponse;
import danang_coffee_api.entity.CashVoucher;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.CashVoucherStatus;
import danang_coffee_api.enums.VoucherType;
import danang_coffee_api.repository.CashVoucherRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.OrderSocketNotifications;
import danang_coffee_api.service.public_api.CloudinaryService;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import danang_coffee_api.service.staff.CashierOrderService.CashierService.CashierSupport;

@Service
@RequiredArgsConstructor
public class CashierCashVoucherService {

    private final CashVoucherRepository cashVoucherRepository;
    private final CloudinaryService cloudinaryService;
    private final OrderSocketNotifications socket;
    private final CashierSupport support;
    private final CashierShiftService shifts;
    private final AuditLogService auditLog;
    @Transactional
    public CashVoucherResponse createCashVoucher(
            VoucherType voucherType,
            String title,
            BigDecimal amount,
            String note,
            MultipartFile receiptImage,
            Long staffId
    ) {
        User creator = support.resolveStaff(staffId);
        shifts.requireOpenShiftIfCashier(creator);

        if (voucherType == null) {
            throw new IllegalArgumentException("Vui lòng chọn loại phiếu thu hoặc phiếu chi.");
        }
        if (title == null || title.trim().isEmpty()) {
            throw new IllegalArgumentException("Vui lòng nhập tiêu đề hoặc lý do lập phiếu.");
        }
        if (amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Số tiền lập phiếu phải lớn hơn 0.");
        }
        if (voucherType == VoucherType.PAYMENT && (receiptImage == null || receiptImage.isEmpty())) {
            throw new IllegalArgumentException("Phiếu chi phải có ảnh hóa đơn hoặc chứng từ.");
        }

        String uploadedUrl = null;
        if (receiptImage != null && !receiptImage.isEmpty()) {
            try {
                uploadedUrl = cloudinaryService.uploadImage(receiptImage, "smartcoffee_receipts");
            } catch (Exception e) {
                throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Chưa tải được ảnh chứng từ lên. Vui lòng thử lại.", e);
            }
        }

        String finalNote = note != null ? note.trim() : "";
        if (uploadedUrl != null) {
            finalNote = finalNote.isEmpty()
                    ? ("Minh chứng Cloudinary: " + uploadedUrl)
                    : (finalNote + " | Minh chứng Cloudinary: " + uploadedUrl);
        }

        CashVoucher saved = cashVoucherRepository.save(CashVoucher.builder()
                .title(title.trim())
                .note(finalNote)
                .amount(amount)
                .voucherType(voucherType)
                .status(CashVoucherStatus.PENDING)
                .receiptImageUrl(uploadedUrl)
                .creator(creator)
                .build());

        String typeLabel = voucherType == VoucherType.RECEIPT ? "phiếu thu" : "phiếu chi";
        auditLog.log("CREATE_CASH_VOUCHER", "cash_vouchers", saved.getId(),
                "đã gửi " + typeLabel + " #" + saved.getId() + " “" + saved.getTitle() + "” chờ duyệt",
                null, Map.of("status", saved.getStatus(), "amount", saved.getAmount(), "voucherType", voucherType));
        socket.convertAndSend("/topic/cashiers", Map.of("type", "CASH_VOUCHER_CREATED"));

        return mapToCashVoucherResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<CashVoucherResponse> getAllCashVouchers(String status, String voucherType) {
        User staff = support.resolveStaff(null);
        LocalDateTime cutoff = LocalDateTime.now();
        List<CashVoucher> vouchers = shifts.isCashier(staff)
                ? cashVoucherRepository.findByCreatedAtBetweenOrderByCreatedAtDesc(shifts.requireOpenShift(staff).getCheckIn(), cutoff)
                : cashVoucherRepository.findAll();
        return vouchers.stream()
                .filter(v -> status == null || status.isBlank()
                        || (v.getStatus() != null && v.getStatus().name().equalsIgnoreCase(status.trim())))
                .filter(v -> voucherType == null || voucherType.isBlank()
                        || (v.getVoucherType() != null && v.getVoucherType().name().equalsIgnoreCase(voucherType.trim())))
                .sorted(Comparator.comparing(CashVoucher::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::mapToCashVoucherResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public CashVoucherResponse getCashVoucher(Long voucherId) {
        User staff = support.resolveStaff(null);
        LocalDateTime cutoff = LocalDateTime.now();
        CashVoucher voucher = shifts.isCashier(staff)
                ? cashVoucherRepository.findByIdAndCreatedAtBetween(voucherId, shifts.requireOpenShift(staff).getCheckIn(), cutoff)
                        .orElseThrow(() -> new AccessDeniedException("Phiếu thu / chi không nằm trong khung giờ ca đang mở."))
                : cashVoucherRepository.findById(voucherId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy phiếu thu / chi."));
        return mapToCashVoucherResponse(voucher);
    }

    private CashVoucherResponse mapToCashVoucherResponse(CashVoucher v) {
        return CashVoucherResponse.builder()
                .id(v.getId())
                .title(v.getTitle())
                .note(v.getNote())
                .amount(v.getAmount())
                .voucherType(v.getVoucherType() != null ? v.getVoucherType().name() : null)
                .status(v.getStatus() != null ? v.getStatus().name() : CashVoucherStatus.PENDING.name())
                .receiptImageUrl(v.getReceiptImageUrl())
                .rejectReason(v.getRejectReason())
                .createdByUserId(v.getCreator() != null ? v.getCreator().getId() : null)
                .createdByName(v.getCreator() != null ? v.getCreator().getFullName() : null)
                .createdAt(v.getCreatedAt())
                .approvedByUserId(v.getApprovedBy() != null ? v.getApprovedBy().getId() : null)
                .approvedByName(v.getApprovedBy() != null ? v.getApprovedBy().getFullName() : null)
                .approvedAt(v.getApprovedAt())
                .build();
    }
}
