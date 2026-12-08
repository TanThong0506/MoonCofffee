package danang_coffee_api.service.admin;

import danang_coffee_api.service.public_api.CloudinaryService;
import danang_coffee_api.dto.request.admin.ComboItemRequest;
import danang_coffee_api.dto.request.admin.ComboRequest;
import danang_coffee_api.dto.response.admin.ComboItemResponse;
import danang_coffee_api.dto.response.admin.ComboResponse;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.ComboItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.ComboRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminComboService {

    private final ComboRepository comboRepository;
    private final ProductRepository productRepository;
    private final UserRepository userRepository;
    private final EntityManager entityManager;
    private final CloudinaryService cloudinaryService;
    private final SimpMessagingTemplate messagingTemplate;
    private final AuditLogService auditLogService;
    private final CatalogOperationsGuard operationsGuard;
    private final danang_coffee_api.service.ProductStockService stock;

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

    private String formatCurrency(BigDecimal amount) {
        if (amount == null) return "0đ";
        NumberFormat nf = NumberFormat.getInstance(Locale.of("vi", "VN"));
        return nf.format(amount) + "đ";
    }

    private String uploadToCloudinary(MultipartFile imageFile) {
        try {
            return cloudinaryService.uploadImage(imageFile, "danang_coffee/combos");
        } catch (IOException e) {
            throw new IllegalStateException("Không thể tải ảnh combo. Vui lòng thử lại.", e);
        }
    }

    private BigDecimal resolveUnitPrice(Product product, String sizeName) {
        if (sizeName != null && !sizeName.isBlank()) {
            List<BigDecimal> prices = entityManager.createQuery(
                    "SELECT ps.price FROM ProductSize ps WHERE ps.product.id = :pid AND UPPER(ps.sizeName) = UPPER(:sizeName)",
                    BigDecimal.class
            )
                    .setParameter("pid", product.getId())
                    .setParameter("sizeName", sizeName.trim())
                    .setMaxResults(1)
                    .getResultList();
            if (!prices.isEmpty() && prices.get(0) != null) {
                return prices.get(0);
            }
        }
        return product.getPrice() != null ? product.getPrice() : BigDecimal.ZERO;
    }

    private ComboResponse mapToResponse(Combo combo) {
        return mapToResponse(combo, stock.availableComboProducts(List.of(combo)));
    }

    private ComboResponse mapToResponse(Combo combo, java.util.Map<Integer, Integer> available) {
        List<ComboItemResponse> itemResponses = combo.getItems().stream().map(item -> {
            Product p = item.getProduct();
            BigDecimal unitPrice = resolveUnitPrice(p, item.getSizeName());
            int qty = item.getQuantity() != null ? item.getQuantity() : 1;
            BigDecimal subTotal = unitPrice.multiply(BigDecimal.valueOf(qty));

            return ComboItemResponse.builder()
                    .id(item.getId())
                    .productId(p.getId())
                    .productName(p.getName())
                    .imageUrl(p.getImageUrl())
                    .sizeName(item.getSizeName())
                    .quantity(qty)
                    .unitPrice(unitPrice)
                    .subtotalOriginalPrice(subTotal)
                    .build();
        }).collect(Collectors.toList());

        BigDecimal originalPrice = combo.getOriginalPrice() != null ? combo.getOriginalPrice() : BigDecimal.ZERO;
        BigDecimal comboPrice = combo.getComboPrice() != null ? combo.getComboPrice() : BigDecimal.ZERO;
        BigDecimal savedAmount = originalPrice.subtract(comboPrice).max(BigDecimal.ZERO);

        int discountPercent = 0;
        if (originalPrice.compareTo(BigDecimal.ZERO) > 0 && savedAmount.compareTo(BigDecimal.ZERO) > 0) {
            discountPercent = savedAmount
                    .multiply(BigDecimal.valueOf(100))
                    .divide(originalPrice, 0, RoundingMode.HALF_UP)
                    .intValue();
        }

        return ComboResponse.builder()
                .id(combo.getId())
                .name(combo.getName())
                .description(combo.getDescription())
                .imageUrl(combo.getImageUrl())
                .originalPrice(originalPrice)
                .comboPrice(comboPrice)
                .savedAmount(savedAmount)
                .discountPercent(discountPercent)
                .allowVoucher(Boolean.TRUE.equals(combo.getAllowVoucher()))
                .isAvailable(Boolean.TRUE.equals(combo.getIsAvailable()))
                .isVisible(Boolean.TRUE.equals(combo.getIsVisible()))
                .availableQuantity(stock.availableCombos(combo, available))
                .startDate(combo.getStartDate())
                .endDate(combo.getEndDate())
                .createdAt(combo.getCreatedAt())
                .items(itemResponses)
                .build();
    }

    private BigDecimal buildItemsAndCalcOriginalPrice(Combo combo, List<ComboItemRequest> itemRequests) {
        if (itemRequests == null || itemRequests.isEmpty()) {
            throw new RuntimeException("Combo phải gồm ít nhất 1 sản phẩm!");
        }

        combo.getItems().clear();
        BigDecimal totalOriginal = BigDecimal.ZERO;
        int totalProductCount = 0;

        for (ComboItemRequest req : itemRequests) {
            if (req.getProductId() == null) {
                throw new RuntimeException("Thiếu ID sản phẩm trong danh sách món của Combo!");
            }
            int qty = (req.getQuantity() != null && req.getQuantity() > 0) ? req.getQuantity() : 1;
            Product product = productRepository.findById(req.getProductId())
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy sản phẩm ID: " + req.getProductId()));

            if (product.getDeletedAt() != null) {
                throw new RuntimeException("Sản phẩm '" + product.getName() + "' đã ngừng kinh doanh!");
            }

            String cleanSize = (req.getSizeName() != null && !req.getSizeName().isBlank())
                    ? req.getSizeName().trim()
                    : null;

            BigDecimal unitPrice = resolveUnitPrice(product, cleanSize);
            totalOriginal = totalOriginal.add(unitPrice.multiply(BigDecimal.valueOf(qty)));
            totalProductCount += qty;

            ComboItem comboItem = ComboItem.builder()
                    .combo(combo)
                    .product(product)
                    .sizeName(cleanSize)
                    .quantity(qty)
                    .build();
            combo.getItems().add(comboItem);
        }

        if (totalProductCount < 2) {
            throw new RuntimeException("Một Combo sale phải có tổng số lượng từ 2 sản phẩm trở lên!");
        }

        return totalOriginal;
    }

    private void broadcastMenuSync(Integer comboId, String name, boolean isAvailable) {
        try {
            Map<String, Object> payload = Map.of(
                    "type", "MENU_AVAILABILITY_CHANGED",
                    "itemType", "COMBO",
                    "id", comboId,
                    "name", name != null ? name : "Combo",
                    "isAvailable", isAvailable
            );
            messagingTemplate.convertAndSend("/topic/menu-updates", payload);
            messagingTemplate.convertAndSend("/topic/bartender", payload);
        } catch (Exception ignored) {
        }
    }

    @Transactional(readOnly = true)
    public List<ComboResponse> getAllCombos(Long requesterId) {
        checkAdminPermission(requesterId);
        var combos = comboRepository.findAllActiveWithItems();
        var available = stock.availableComboProducts(combos);
        return combos.stream()
                .map(combo -> mapToResponse(combo, available))
                .collect(Collectors.toList());
    }

    @Transactional
    public ComboResponse createCombo(Long requesterId, ComboRequest request) {
        return createCombo(requesterId, request, null);
    }

    @Transactional
    public ComboResponse createCombo(Long requesterId, ComboRequest request, MultipartFile imageFile) {
        User requester = checkAdminPermission(requesterId);

        if (request == null || request.getName() == null || request.getName().isBlank()) {
            throw new RuntimeException("Tên Combo không được để trống!");
        }
        if (request.getComboPrice() == null || request.getComboPrice().compareTo(BigDecimal.ZERO) <= 0) {
            throw new RuntimeException("Giá bán Combo phải lớn hơn 0!");
        }

        String cleanName = request.getName().trim();
        if (comboRepository.existsByNameIgnoreCaseAndDeletedAtIsNull(cleanName)) {
            throw new RuntimeException("Tên Combo '" + cleanName + "' đã tồn tại!");
        }

        String finalImageUrl = request.getImageUrl();
        if (imageFile != null && !imageFile.isEmpty()) {
            finalImageUrl = uploadToCloudinary(imageFile);
        }

        Combo combo = new Combo();
        combo.setName(cleanName);
        combo.setDescription(request.getDescription());
        combo.setImageUrl(finalImageUrl);
        combo.setComboPrice(request.getComboPrice());
        combo.setAllowVoucher(request.getAllowVoucher() != null ? request.getAllowVoucher() : true);
        combo.setIsAvailable(request.getIsAvailable() != null ? request.getIsAvailable() : true);
        combo.setIsVisible(request.getIsVisible() != null ? request.getIsVisible() : true);
        combo.setStartDate(request.getStartDate());
        combo.setEndDate(request.getEndDate());
        combo.setItems(new ArrayList<>());

        BigDecimal originalPrice = buildItemsAndCalcOriginalPrice(combo, request.getItems());
        if (request.getComboPrice().compareTo(originalPrice) >= 0) {
            throw new RuntimeException("Giá Combo (" + request.getComboPrice() + "đ) phải rẻ hơn tổng giá gốc (" + originalPrice + "đ)!");
        }
        combo.setOriginalPrice(originalPrice);

        Combo saved = comboRepository.save(combo);
        broadcastMenuSync(saved.getId(), saved.getName(), Boolean.TRUE.equals(saved.getIsAvailable()));

        String actorName = getUserDisplayName(requester);
        String roleLabel = getRoleDisplayLabel(requester);
        String priceStr = formatCurrency(saved.getComboPrice());
        auditLogService.logTwoWay(
                "CREATE_COMBO",
                "combos",
                saved.getId(),
                null,
                roleLabel + " (" + actorName + ") đã thêm mới combo \"" + saved.getName() + "\" (Giá: " + priceStr + ")",
                "Bạn đã thêm mới combo \"" + saved.getName() + "\" (Giá: " + priceStr + ")",
                null
        );

        return mapToResponse(saved);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComboResponse updateCombo(Long requesterId, Integer comboId, ComboRequest request) {
        return updateCombo(requesterId, comboId, request, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ComboResponse updateCombo(Long requesterId, Integer comboId, ComboRequest request, MultipartFile imageFile) {
        User requester = checkAdminPermission(requesterId);

        Combo combo = comboRepository.findByIdActiveWithItems(comboId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Combo ID: " + comboId));
        entityManager.refresh(combo, jakarta.persistence.LockModeType.PESSIMISTIC_WRITE);
        if (request.getItems() != null && !request.getItems().isEmpty()) operationsGuard.requireUnusedCombo(comboId);

        if (request.getName() != null && !request.getName().isBlank()) {
            String newName = request.getName().trim();
            if (!combo.getName().equalsIgnoreCase(newName)
                    && comboRepository.existsByNameIgnoreCaseAndDeletedAtIsNull(newName)) {
                throw new RuntimeException("Tên Combo '" + newName + "' đã bị trùng!");
            }
            combo.setName(newName);
        }

        if (request.getDescription() != null) combo.setDescription(request.getDescription());

        if (imageFile != null && !imageFile.isEmpty()) {
            combo.setImageUrl(uploadToCloudinary(imageFile));
        } else if (request.getImageUrl() != null) {
            combo.setImageUrl(request.getImageUrl());
        }

        if (request.getAllowVoucher() != null) combo.setAllowVoucher(request.getAllowVoucher());
        if (request.getIsAvailable() != null) combo.setIsAvailable(request.getIsAvailable());
        if (request.getIsVisible() != null) combo.setIsVisible(request.getIsVisible());
        if (request.getStartDate() != null) combo.setStartDate(request.getStartDate());
        if (request.getEndDate() != null) combo.setEndDate(request.getEndDate());

        BigDecimal originalPrice = combo.getOriginalPrice();
        if (request.getItems() != null && !request.getItems().isEmpty()) {
            originalPrice = buildItemsAndCalcOriginalPrice(combo, request.getItems());
            combo.setOriginalPrice(originalPrice);
        }

        BigDecimal newComboPrice = request.getComboPrice() != null ? request.getComboPrice() : combo.getComboPrice();
        if (newComboPrice.compareTo(BigDecimal.ZERO) <= 0 || newComboPrice.compareTo(originalPrice) >= 0) {
            throw new RuntimeException("Giá Combo phải lớn hơn 0 và nhỏ hơn tổng giá gốc (" + originalPrice + "đ)!");
        }
        combo.setComboPrice(newComboPrice);

        Combo updated = comboRepository.save(combo);
        broadcastMenuSync(updated.getId(), updated.getName(), Boolean.TRUE.equals(updated.getIsAvailable()));

        String actorName = getUserDisplayName(requester);
        String roleLabel = getRoleDisplayLabel(requester);
        String priceStr = formatCurrency(updated.getComboPrice());
        auditLogService.logTwoWay(
                "UPDATE_COMBO",
                "combos",
                updated.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật combo \"" + updated.getName() + "\" (Giá: " + priceStr + ")",
                "Bạn đã cập nhật combo \"" + updated.getName() + "\" (Giá: " + priceStr + ")",
                null
        );

        return mapToResponse(updated);
    }

    @Transactional
    public ComboResponse toggleAllowVoucher(Long requesterId, Integer comboId) {
        User requester = checkAdminPermission(requesterId);
        Combo combo = comboRepository.findByIdActiveWithItems(comboId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Combo ID: " + comboId));
        boolean nextAllowVoucher = !Boolean.TRUE.equals(combo.getAllowVoucher());
        combo.setAllowVoucher(nextAllowVoucher);
        Combo saved = comboRepository.save(combo);

        String actorName = getUserDisplayName(requester);
        String roleLabel = getRoleDisplayLabel(requester);
        String stateText = nextAllowVoucher ? "Bật áp dụng voucher" : "Tắt áp dụng voucher";
        auditLogService.logTwoWay(
                "UPDATE_COMBO",
                "combos",
                saved.getId(),
                null,
                roleLabel + " (" + actorName + ") đã " + stateText.toLowerCase() + " cho combo \"" + saved.getName() + "\"",
                "Bạn đã " + stateText.toLowerCase() + " cho combo \"" + saved.getName() + "\"",
                null
        );

        return mapToResponse(saved);
    }

    @Transactional
    public void deleteCombo(Long requesterId, Integer comboId) {
        User requester = checkAdminPermission(requesterId);
        Combo combo = comboRepository.findByIdActiveWithItems(comboId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy Combo ID: " + comboId));
        String comboName = combo.getName();

        combo.setDeletedAt(LocalDateTime.now());
        combo.setIsAvailable(false);
        combo.setIsVisible(false);
        comboRepository.save(combo);
        broadcastMenuSync(combo.getId(), comboName, false);

        String actorName = getUserDisplayName(requester);
        String roleLabel = getRoleDisplayLabel(requester);
        auditLogService.logTwoWay(
                "DELETE_COMBO",
                "combos",
                comboId,
                null,
                roleLabel + " (" + actorName + ") đã xóa combo \"" + comboName + "\"",
                "Bạn đã xóa combo \"" + comboName + "\"",
                null
        );
    }
}
