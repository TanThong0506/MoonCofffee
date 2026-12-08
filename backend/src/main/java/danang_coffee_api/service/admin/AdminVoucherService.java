package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.VoucherCreateRequest;
import danang_coffee_api.dto.request.admin.VoucherUpdateRequest;
import danang_coffee_api.dto.response.admin.VoucherResponse;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.DiscountType;
import danang_coffee_api.enums.VoucherScope;
import danang_coffee_api.exception.VoucherFieldException;
import danang_coffee_api.repository.MembershipRankRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.BeanUtils;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminVoucherService {
    private static final ZoneId STORE_ZONE = ZoneId.of("Asia/Ho_Chi_Minh");

    private final VoucherRepository voucherRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final PublicOrderSupport orderSupport;
    private final EntityManager entityManager;
    private final MembershipRankRepository membershipRanks;
    private final ProductRepository products;

    @Transactional(readOnly = true)
    public List<VoucherProductOption> listProductOptions(Long requesterId) {
        checkAdminPermission(requesterId);
        return products.findByDeletedAtIsNullOrderByNameAsc().stream()
                .map(product -> new VoucherProductOption(product.getId(), product.getName())).toList();
    }

    public record VoucherProductOption(Integer id, String name) {}

    private VoucherScope resolveScope(String value, VoucherScope fallback) {
        if (value == null || value.isBlank()) return fallback;
        try {
            return VoucherScope.valueOf(value.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException error) {
            throw new VoucherFieldException("voucherScope", "Phạm vi áp dụng voucher không hợp lệ.");
        }
    }

    private void saveProducts(Voucher voucher, Set<Integer> ids) {
        if (voucher.getVoucherScope() != VoucherScope.SPECIFIC_PRODUCT) {
            voucher.getProductIds().clear();
            return;
        }
        if (ids == null || ids.isEmpty() || ids.stream().anyMatch(id -> id == null || id <= 0)) {
            throw new VoucherFieldException("productIds", "Chọn ít nhất một sản phẩm áp dụng voucher.");
        }
        long existing = products.findAllById(ids).stream().filter(product -> product.getDeletedAt() == null).count();
        if (existing != ids.size()) {
            throw new VoucherFieldException("productIds", "Có sản phẩm đã bị xóa. Vui lòng chọn lại.");
        }
        voucher.getProductIds().clear();
        voucher.getProductIds().addAll(ids);
    }

    private void validateDates(LocalDateTime start, LocalDateTime end, boolean startChanged, boolean endChanged) {
        LocalDate today = LocalDate.now(STORE_ZONE);
        if (startChanged && start != null && start.toLocalDate().isBefore(today)) {
            throw new VoucherFieldException("startDate", "Ngày bắt đầu phải từ hôm nay trở đi.");
        }
        if ((startChanged || endChanged) && start != null && end != null && end.isBefore(start)) {
            throw new VoucherFieldException("endDate", "Ngày và giờ kết thúc không được trước ngày và giờ bắt đầu.");
        }
        if (endChanged && end != null && end.toLocalDate().isBefore(today)) {
            throw new VoucherFieldException("endDate", "Ngày kết thúc phải từ hôm nay trở đi.");
        }
    }

    private void validateTargetRank(String targetRank) {
        if (!membershipRanks.existsByRankNameIgnoreCase(targetRank)) {
            throw new VoucherFieldException("targetRanks", "Hạng " + targetRank + " không còn tồn tại. Vui lòng chọn lại.");
        }
    }

    private void applyTargetRanks(Voucher voucher, Set<String> requestedRanks) {
        if (requestedRanks.stream().anyMatch(rank -> rank != null && "ALL".equalsIgnoreCase(rank.trim()))) {
            requestedRanks = Set.of();
        }
        var selected = new java.util.TreeSet<String>();
        for (String rank : requestedRanks) {
            if (rank == null || rank.isBlank() || "GUEST".equalsIgnoreCase(rank.trim())) {
                throw new VoucherFieldException("targetRanks", "Vui lòng chọn hạng thành viên hợp lệ hoặc Tất cả khách.");
            }
            selected.add(rank.trim().toUpperCase(Locale.ROOT));
        }
        selected.forEach(this::validateTargetRank);
        voucher.setRankAudience(selected);
        voucher.setAllowGuest(selected.isEmpty() && voucher.getVoucherScope() != VoucherScope.FIRST_REGISTER);
    }

    private VoucherResponse mapToResponse(Voucher voucher, long held) {
        if (voucher == null) return null;
        VoucherResponse response = new VoucherResponse();
        BeanUtils.copyProperties(voucher, response, "productIds", "targetRanks");
        response.setProductIds(Set.copyOf(voucher.getProductIds()));
        response.setTargetRanks(Set.copyOf(voucher.applicableRanks()));

        if (voucher.getDiscountType() != null) {
            response.setDiscountType(voucher.getDiscountType().name());
        }
        if (voucher.getVoucherScope() != null) {
            response.setVoucherScope(voucher.getVoucherScope().name());
        }
        response.setAllowGuest(Boolean.TRUE.equals(voucher.getAllowGuest()));
        response.setUsedCount(voucher.getUsedCount() != null ? voucher.getUsedCount() : 0);
        response.setRemainingUses(orderSupport.remainingVoucherUses(voucher, held));
        response.setExpired(voucher.getEndDate() != null && LocalDateTime.now().isAfter(voucher.getEndDate()));
        return response;
    }

    private User checkAdminPermission(Long requesterId) {
        if (requesterId == null) {
            throw new RuntimeException("Chưa truyền ID người thực hiện!");
        }

        User requester = userRepository.findById(requesterId)
                .orElseThrow(() -> new RuntimeException("Tài khoản người yêu cầu không tồn tại!"));

        if (requester.getRole() == null || requester.getRole().getRoleName() == null) {
            throw new RuntimeException("Tài khoản chưa được phân Quyền (Role) trong hệ thống!");
        }

        String roleName = requester.getRole().getRoleName().toUpperCase();
        if (!roleName.contains("ADMIN") && !roleName.contains("MANAGER") && !roleName.contains("OWNER")) {
            throw new RuntimeException("Truy cập bị từ chối: Chỉ Quản lý, Chủ quán hoặc Admin mới có quyền thực hiện!");
        }
        return requester;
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

    private String formatMoney(BigDecimal amount) {
        if (amount == null) return "0đ";
        return String.format(Locale.GERMAN, "%,.0fđ", amount);
    }

    private String formatVoucherDetail(Voucher voucher) {
        String discountText = "";
        if (voucher.getDiscountValue() != null) {
            if (voucher.getDiscountType() == DiscountType.PERCENTAGE) {
                discountText = "Giảm " + voucher.getDiscountValue().stripTrailingZeros().toPlainString() + "%";
                if (voucher.getMaxDiscountAmount() != null && voucher.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0) {
                    discountText += " (tối đa " + formatMoney(voucher.getMaxDiscountAmount()) + ")";
                }
            } else {
                discountText = "Giảm " + formatMoney(voucher.getDiscountValue());
            }
        }

        Set<String> ranks = voucher.applicableRanks();
        String rankLabel = !ranks.isEmpty() ? ranks.stream().sorted().collect(Collectors.joining(", "))
                : voucher.isGuestOnly() ? "Khách vãng lai"
                : Boolean.TRUE.equals(voucher.getAllowGuest()) ? "Tất cả khách" : "Khách có tài khoản";
        String statusLabel = Boolean.TRUE.equals(voucher.getIsActive()) ? "Đang hoạt động" : "Tạm khóa";

        if (!discountText.isEmpty()) {
            return " (" + discountText + ", đối tượng: " + rankLabel + ", " + statusLabel + ")";
        }
        return " (Đối tượng: " + rankLabel + ", " + statusLabel + ")";
    }

    /**
     * Quy tắc chuẩn hóa quyền dùng cho khách chưa đăng nhập:
     * - Nếu Voucher yêu cầu hạng thành viên cụ thể (BRONZE/SILVER/GOLD/DIAMOND) hoặc FIRST_REGISTER
     *   -> Bắt buộc allowGuest = false.
     * - Nếu targetRank = ALL hoặc GUEST -> Lấy theo lựa chọn của Admin (mặc định true nếu ALL/GUEST).
     */
    private boolean resolveAllowGuest(String targetRank, VoucherScope scope, Boolean requestedAllowGuest) {
        String normalizedRank = (targetRank == null || targetRank.isBlank()) ? "ALL" : targetRank.trim().toUpperCase();
        if (scope == VoucherScope.FIRST_REGISTER) {
            return false;
        }
        if (!"ALL".equals(normalizedRank) && !"GUEST".equals(normalizedRank)) {
            return false;
        }
        if ("GUEST".equals(normalizedRank)) {
            return true;
        }
        return requestedAllowGuest != null ? requestedAllowGuest : true;
    }

    // 1. Lấy danh sách Voucher (Không ghi log)
    @Transactional(readOnly = true)
    public List<VoucherResponse> getAllVouchers(Long requesterId) {
        checkAdminPermission(requesterId);
        var vouchers = voucherRepository.findAll();
        var held = orderSupport.heldVoucherUses(vouchers.stream()
                .filter(voucher -> voucher.getUsageLimit() != null).map(Voucher::getId).toList());
        return vouchers.stream()
                .map(voucher -> mapToResponse(voucher, held.getOrDefault(voucher.getId(), 0L)))
                .collect(Collectors.toList());
    }

    // 2. Thêm mới Voucher
    @Transactional
    public VoucherResponse createVoucher(Long requesterId, VoucherCreateRequest request) {
        User actor = checkAdminPermission(requesterId);
        if (request == null || request.getCode() == null || request.getCode().isBlank()) {
            throw new RuntimeException("Mã Voucher không được để trống!");
        }
        if (request.getUsageLimit() != null && request.getUsageLimit() < 0) {
            throw new IllegalArgumentException("Số lượt ưu đãi không được là số âm.");
        }

        validateDates(request.getStartDate(), request.getEndDate(), true, true);

        String cleanCode = request.getCode().trim().toUpperCase();
        if (voucherRepository.existsByCode(cleanCode)) {
            throw new RuntimeException("Mã Voucher '" + cleanCode + "' đã tồn tại!");
        }

        Voucher voucher = new Voucher();
        BeanUtils.copyProperties(request, voucher, "productIds", "targetRanks");
        voucher.setCode(cleanCode);
        voucher.setCreatedAt(LocalDateTime.now());
        voucher.setUsedCount(0);

        voucher.setVoucherScope(resolveScope(request.getVoucherScope(), VoucherScope.ALL_BILL));
        saveProducts(voucher, request.getProductIds());

        if (request.getDiscountType() != null && !request.getDiscountType().isBlank()) {
            try {
                voucher.setDiscountType(DiscountType.valueOf(request.getDiscountType().trim().toUpperCase()));
            } catch (Exception e) {
                voucher.setDiscountType(DiscountType.PERCENTAGE);
            }
        } else {
            voucher.setDiscountType(DiscountType.PERCENTAGE);
        }

        if (request.getTargetRanks() != null) {
            applyTargetRanks(voucher, request.getTargetRanks());
        } else {
            String legacyRank = request.getTargetRank();
            voucher.setTargetRank(legacyRank == null || legacyRank.isBlank()
                    ? "ALL" : legacyRank.trim().toUpperCase(Locale.ROOT));
            voucher.applicableRanks().forEach(this::validateTargetRank);
            voucher.setAllowGuest(resolveAllowGuest(voucher.getTargetRank(), voucher.getVoucherScope(), request.getAllowGuest()));
        }

        if (voucher.getIsActive() == null) {
            voucher.setIsActive(true);
        }

        Voucher savedVoucher = voucherRepository.save(voucher);

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String detail = formatVoucherDetail(savedVoucher);

        auditLogService.logTwoWay(
                "CREATE_VOUCHER",
                "vouchers",
                savedVoucher.getId(),
                null,
                roleLabel + " (" + actorName + ") đã tạo mới voucher \"" + savedVoucher.getCode() + "\"" + detail,
                "Bạn đã tạo mới voucher \"" + savedVoucher.getCode() + "\"" + detail,
                null
        );

        return mapToResponse(savedVoucher, 0L);
    }

    // 3. Cập nhật Voucher
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public VoucherResponse updateVoucher(Long requesterId, Integer voucherId, VoucherUpdateRequest request) {
        User actor = checkAdminPermission(requesterId);

        if (voucherId == null) {
            throw new RuntimeException("ID Voucher không hợp lệ!");
        }
        if (request.getUsageLimit() != null && request.getUsageLimit() < 0) {
            throw new IllegalArgumentException("Số lượt ưu đãi không được là số âm.");
        }

        Voucher existingVoucher = voucherRepository.findById(voucherId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Voucher có ID: " + voucherId));
        entityManager.refresh(existingVoucher, LockModeType.PESSIMISTIC_WRITE);
        boolean wasActive = Boolean.TRUE.equals(existingVoucher.getIsActive());
        LocalDateTime start = request.getStartDate() != null ? request.getStartDate() : existingVoucher.getStartDate();
        LocalDateTime end = request.getEndDate() != null ? request.getEndDate() : existingVoucher.getEndDate();
        boolean reactivating = Boolean.TRUE.equals(request.getIsActive()) && !Boolean.TRUE.equals(existingVoucher.getIsActive());
        validateDates(start, end, !Objects.equals(start, existingVoucher.getStartDate()),
                reactivating || !Objects.equals(end, existingVoucher.getEndDate()));
        long held = orderSupport.heldVoucherUses(List.of(voucherId)).getOrDefault(voucherId, 0L);
        int used = existingVoucher.getUsedCount() == null ? 0 : existingVoucher.getUsedCount();
        if (request.getUsageLimit() != null && request.getUsageLimit() < used + held
                && !request.getUsageLimit().equals(existingVoucher.getUsageLimit())) {
            throw new IllegalArgumentException("Số lượt tối đa phải đủ cho " + (used + held) + " lượt đã dùng hoặc đang giữ.");
        }

        String oldCode = existingVoucher.getCode();

        if (request.getCode() != null && !request.getCode().isBlank()) {
            String newCode = request.getCode().trim().toUpperCase();
            if (!existingVoucher.getCode().equalsIgnoreCase(newCode) && voucherRepository.existsByCode(newCode)) {
                throw new RuntimeException("Mã Voucher mới '" + newCode + "' đã bị trùng!");
            }
            existingVoucher.setCode(newCode);
        }

        if (request.getDescription() != null) existingVoucher.setDescription(request.getDescription());

        if (request.getDiscountType() != null && !request.getDiscountType().isBlank()) {
            try {
                existingVoucher.setDiscountType(DiscountType.valueOf(request.getDiscountType().trim().toUpperCase()));
            } catch (Exception ignored) {
            }
        }

        VoucherScope oldScope = existingVoucher.getVoucherScope();
        VoucherScope scope = resolveScope(request.getVoucherScope(), oldScope);
        existingVoucher.setVoucherScope(scope);
        if (scope != oldScope || (request.getProductIds() != null && !request.getProductIds().equals(existingVoucher.getProductIds()))) {
            saveProducts(existingVoucher, request.getProductIds());
        }

        if (request.getDiscountValue() != null) existingVoucher.setDiscountValue(request.getDiscountValue());
        if (request.getMaxDiscountAmount() != null) existingVoucher.setMaxDiscountAmount(request.getMaxDiscountAmount());
        if (request.getMinOrderAmount() != null) existingVoucher.setMinOrderAmount(request.getMinOrderAmount());
        if (request.getStartDate() != null) existingVoucher.setStartDate(request.getStartDate());
        if (request.getEndDate() != null) existingVoucher.setEndDate(request.getEndDate());
        if (request.getUsageLimit() != null) existingVoucher.setUsageLimit(request.getUsageLimit());

        if (request.getIsActive() != null) {
            existingVoucher.setIsActive(request.getIsActive());
        }

        if (request.getTargetRanks() != null) {
            applyTargetRanks(existingVoucher, request.getTargetRanks());
        } else {
            String legacyRank = request.getTargetRank();
            if (legacyRank != null && !legacyRank.isBlank()) {
                String normalized = legacyRank.trim().toUpperCase(Locale.ROOT);
                if (!normalized.equalsIgnoreCase(existingVoucher.getTargetRank())) {
                    existingVoucher.getTargetRanks().clear();
                    existingVoucher.setTargetRank(normalized);
                }
            }
            if (Boolean.TRUE.equals(existingVoucher.getIsActive())) {
                existingVoucher.applicableRanks().forEach(this::validateTargetRank);
            }
            Boolean candidateAllowGuest = request.getAllowGuest() != null
                    ? request.getAllowGuest() : existingVoucher.getAllowGuest();
            existingVoucher.setAllowGuest(existingVoucher.applicableRanks().isEmpty()
                    && resolveAllowGuest(existingVoucher.getTargetRank(), scope, candidateAllowGuest));
        }

        Voucher updatedVoucher = voucherRepository.save(existingVoucher);

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String renameNote = !oldCode.equals(updatedVoucher.getCode())
                ? " (đổi mã từ \"" + oldCode + "\")"
                : "";
        String detail = formatVoucherDetail(updatedVoucher);
        boolean isActive = Boolean.TRUE.equals(updatedVoucher.getIsActive());
        String activity = wasActive == isActive ? "đã cập nhật"
                : isActive ? "đã bật" : "đã tạm tắt";

        auditLogService.logTwoWay(
                "UPDATE_VOUCHER",
                "vouchers",
                updatedVoucher.getId(),
                null,
                roleLabel + " (" + actorName + ") " + activity + " voucher \"" + updatedVoucher.getCode() + "\"" + renameNote + detail,
                "Bạn " + activity + " voucher \"" + updatedVoucher.getCode() + "\"" + renameNote + detail,
                null
        );

        return mapToResponse(updatedVoucher, held);
    }

    // 4. Xóa Voucher
    @Transactional
    public void deleteVoucher(Long requesterId, Integer voucherId) {
        User actor = checkAdminPermission(requesterId);

        if (voucherId == null) {
            throw new RuntimeException("ID Voucher không hợp lệ!");
        }

        Voucher voucher = voucherRepository.findById(voucherId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Voucher có ID: " + voucherId));

        String voucherCode = voucher.getCode();
        String detail = formatVoucherDetail(voucher);

        voucherRepository.delete(voucher);

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);

        auditLogService.logTwoWay(
                "DELETE_VOUCHER",
                "vouchers",
                voucherId,
                null,
                roleLabel + " (" + actorName + ") đã xóa voucher \"" + voucherCode + "\"" + detail,
                "Bạn đã xóa voucher \"" + voucherCode + "\"" + detail,
                null
        );
    }
}
