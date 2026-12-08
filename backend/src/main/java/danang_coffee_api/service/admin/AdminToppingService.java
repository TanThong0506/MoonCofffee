package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.ToppingAdminRequest;
import danang_coffee_api.dto.response.admin.ToppingAdminResponse;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.ToppingRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.public_api.CloudinaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminToppingService {

    private final ToppingRepository toppingRepository;
    private final ProductRepository productRepository;
    private final CloudinaryService cloudinaryService;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final CatalogOperationsGuard operationsGuard;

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

    private String formatPrice(BigDecimal price) {
        if (price == null) return "0đ";
        return String.format(Locale.GERMAN, "%,.0fđ", price);
    }

    private String formatToppingDetail(Topping topping) {
        String availLabel = Boolean.TRUE.equals(topping.getIsAvailable()) ? "Còn hàng" : "Hết hàng";
        String visibleLabel = Boolean.TRUE.equals(topping.getIsVisible()) ? "Đang hiển thị" : "Đang ẩn";
        return " (Giá: " + formatPrice(topping.getPrice()) + ", " + availLabel + ", " + visibleLabel + ")";
    }

    // Xem danh sách topping (Không ghi log)
    public List<ToppingAdminResponse> getAllToppings() {
        return toppingRepository.findByDeletedAtIsNullOrderByIdDesc()
                .stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    public List<ToppingAdminResponse> getDeletedToppings() {
        return toppingRepository.findByDeletedAtIsNotNullOrderByDeletedAtDesc()
                .stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public ToppingAdminResponse createTopping(ToppingAdminRequest request, MultipartFile imageFile) {
        validateToppingRequest(request);

        String trimmedName = request.getName().trim();
        if (toppingRepository.existsByNameIgnoreCaseAndDeletedAtIsNull(trimmedName)) {
            throw new IllegalArgumentException("Tên topping '" + trimmedName + "' đã tồn tại!");
        }

        String imageUrl = request.getImageUrl();
        if (imageFile != null && !imageFile.isEmpty()) {
            try {
                imageUrl = cloudinaryService.uploadImage(imageFile, "toppings");
            } catch (IOException e) {
                throw new RuntimeException("Lỗi khi tải ảnh topping lên Cloudinary: " + e.getMessage());
            }
        }

        Topping topping = Topping.builder()
                .name(trimmedName)
                .price(request.getPrice())
                .imageUrl(imageUrl)
                .isAvailable(request.getIsAvailable() != null ? request.getIsAvailable() : true)
                .isVisible(request.getIsVisible() != null ? request.getIsVisible() : true)
                .build();

        User currentUser = getCurrentLoggedInUser();
        Topping saved = toppingRepository.save(topping);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String detail = formatToppingDetail(saved);

        auditLogService.logTwoWay(
                "CREATE_TOPPING",
                "toppings",
                saved.getId(),
                null,
                roleLabel + " (" + actorName + ") đã thêm mới topping \"" + saved.getName() + "\"" + detail,
                "Bạn đã thêm mới topping \"" + saved.getName() + "\"" + detail,
                null
        );

        return mapToResponse(saved);
    }

    @Transactional
    public ToppingAdminResponse updateTopping(Integer id, ToppingAdminRequest request, MultipartFile imageFile) {
        validateToppingRequest(request);

        Topping topping = toppingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy topping với ID: " + id));

        operationsGuard.requireUnused(topping);
        String oldName = topping.getName();
        String trimmedName = request.getName().trim();
        if (toppingRepository.existsByNameIgnoreCaseAndIdNotAndDeletedAtIsNull(trimmedName, id)) {
            throw new IllegalArgumentException("Tên topping '" + trimmedName + "' đã được sử dụng bởi topping khác!");
        }

        topping.setName(trimmedName);
        topping.setPrice(request.getPrice());

        if (imageFile != null && !imageFile.isEmpty()) {
            try {
                String newImageUrl = cloudinaryService.uploadImage(imageFile, "toppings");
                topping.setImageUrl(newImageUrl);
            } catch (IOException e) {
                throw new RuntimeException("Lỗi khi tải ảnh topping lên Cloudinary: " + e.getMessage());
            }
        } else if (request.getImageUrl() != null && !request.getImageUrl().trim().isEmpty()) {
            topping.setImageUrl(request.getImageUrl().trim());
        }

        if (request.getIsAvailable() != null) {
            topping.setIsAvailable(request.getIsAvailable());
        }
        if (request.getIsVisible() != null) {
            topping.setIsVisible(request.getIsVisible());
        }

        User currentUser = getCurrentLoggedInUser();
        Topping saved = toppingRepository.save(topping);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String renameNote = !oldName.equals(saved.getName()) ? " (đổi tên từ \"" + oldName + "\")" : "";
        String detail = formatToppingDetail(saved);

        auditLogService.logTwoWay(
                "UPDATE_TOPPING",
                "toppings",
                saved.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật topping \"" + saved.getName() + "\"" + renameNote + detail,
                "Bạn đã cập nhật topping \"" + saved.getName() + "\"" + renameNote + detail,
                null
        );

        return mapToResponse(saved);
    }

    @Transactional
    public ToppingAdminResponse toggleAvailability(Integer id) {
        Topping topping = toppingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy topping với ID: " + id));
        if (topping.getDeletedAt() != null) {
            throw new IllegalStateException("Không thể đổi trạng thái topping đang nằm trong thùng rác!");
        }
        boolean current = Boolean.TRUE.equals(topping.getIsAvailable());
        boolean next = !current;
        if (!next) operationsGuard.requireUnused(topping);
        topping.setIsAvailable(next);

        User currentUser = getCurrentLoggedInUser();
        Topping saved = toppingRepository.save(topping);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String oldState = current ? "Còn hàng" : "Hết hàng";
        String newState = next ? "Còn hàng" : "Hết hàng";

        auditLogService.logTwoWay(
                "TOGGLE_TOPPING_AVAILABILITY",
                "toppings",
                saved.getId(),
                null,
                roleLabel + " (" + actorName + ") đã chuyển trạng thái topping \"" + saved.getName() + "\" từ \"" + oldState + "\" sang \"" + newState + "\"",
                "Bạn đã chuyển trạng thái topping \"" + saved.getName() + "\" từ \"" + oldState + "\" sang \"" + newState + "\"",
                null
        );

        return mapToResponse(saved);
    }

    @Transactional
    public void softDeleteTopping(Integer id) {
        Topping topping = toppingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy topping với ID: " + id));
        operationsGuard.requireUnused(topping);

        topping.setDeletedAt(LocalDateTime.now());
        topping.setIsAvailable(false);
        topping.setIsVisible(false);

        int unlinkedCount = 0;
        // Gỡ liên kết khỏi các sản phẩm đang gán topping này
        if (topping.getProducts() != null && !topping.getProducts().isEmpty()) {
            List<Product> linkedProducts = new ArrayList<>(topping.getProducts());
            unlinkedCount = linkedProducts.size();
            for (Product product : linkedProducts) {
                product.removeTopping(topping);
                productRepository.save(product);
            }
        }

        User currentUser = getCurrentLoggedInUser();
        toppingRepository.save(topping);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String unlinkNote = unlinkedCount > 0 ? " (đã gỡ khỏi " + unlinkedCount + " sản phẩm)" : "";

        auditLogService.logTwoWay(
                "SOFT_DELETE_TOPPING",
                "toppings",
                topping.getId(),
                null,
                roleLabel + " (" + actorName + ") đã chuyển topping \"" + topping.getName() + "\" vào thùng rác" + unlinkNote,
                "Bạn đã chuyển topping \"" + topping.getName() + "\" vào thùng rác" + unlinkNote,
                null
        );
    }

    @Transactional
    public void restoreTopping(Integer id) {
        Topping topping = toppingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy topping với ID: " + id));

        if (toppingRepository.existsByNameIgnoreCaseAndIdNotAndDeletedAtIsNull(topping.getName(), id)) {
            throw new IllegalStateException("Đã có topping khác trùng tên '" + topping.getName() + "', vui lòng đổi tên trước khi khôi phục!");
        }

        topping.setDeletedAt(null);
        topping.setIsAvailable(true);
        topping.setIsVisible(true);

        User currentUser = getCurrentLoggedInUser();
        toppingRepository.save(topping);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);

        auditLogService.logTwoWay(
                "RESTORE_TOPPING",
                "toppings",
                topping.getId(),
                null,
                roleLabel + " (" + actorName + ") đã khôi phục topping \"" + topping.getName() + "\" từ thùng rác",
                "Bạn đã khôi phục topping \"" + topping.getName() + "\" từ thùng rác",
                null
        );
    }

    @Transactional
    public void hardDeleteTopping(Integer id) {
        Topping topping = toppingRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy topping với ID: " + id));
        operationsGuard.requireUnused(topping);

        String toppingName = topping.getName();
        String priceStr = formatPrice(topping.getPrice());
        User currentUser = getCurrentLoggedInUser();

        if (topping.getProducts() != null && !topping.getProducts().isEmpty()) {
            List<Product> linkedProducts = new ArrayList<>(topping.getProducts());
            for (Product product : linkedProducts) {
                product.removeTopping(topping);
                productRepository.save(product);
            }
        }

        try {
            toppingRepository.delete(topping);
            toppingRepository.flush();
        } catch (DataIntegrityViolationException e) {
            throw new IllegalStateException("Topping này đã từng xuất hiện trong hóa đơn cũ của khách nên không thể xóa vĩnh viễn. Vui lòng dùng chức năng Xóa mềm!");
        }

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);

        auditLogService.logTwoWay(
                "HARD_DELETE_TOPPING",
                "toppings",
                id,
                null,
                roleLabel + " (" + actorName + ") đã xóa vĩnh viễn topping \"" + toppingName + "\" (Giá: " + priceStr + ")",
                "Bạn đã xóa vĩnh viễn topping \"" + toppingName + "\" (Giá: " + priceStr + ")",
                null
        );
    }

    private void validateToppingRequest(ToppingAdminRequest request) {
        if (request.getName() == null || request.getName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên topping không được để trống!");
        }
        if (request.getPrice() == null || request.getPrice().compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Giá topping phải lớn hơn hoặc bằng 0!");
        }
    }

    private ToppingAdminResponse mapToResponse(Topping topping) {
        int productCount = topping.getProducts() != null
                ? (int) topping.getProducts().stream().filter(p -> p.getDeletedAt() == null).count()
                : 0;

        return ToppingAdminResponse.builder()
                .id(topping.getId())
                .name(topping.getName())
                .price(topping.getPrice())
                .imageUrl(topping.getImageUrl())
                .isAvailable(topping.getIsAvailable())
                .isVisible(topping.getIsVisible())
                .createdAt(topping.getCreatedAt())
                .deletedAt(topping.getDeletedAt())
                .assignedProductCount(productCount)
                .build();
    }
}
