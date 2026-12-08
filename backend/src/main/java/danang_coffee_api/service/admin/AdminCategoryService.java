package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.CategoryAdminRequest;
import danang_coffee_api.dto.response.admin.CategoryAdminResponse;
import danang_coffee_api.entity.Category;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.CategoryRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.public_api.CloudinaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminCategoryService {

    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final CloudinaryService cloudinaryService;
    private final AuditLogService auditLogService;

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

    // Xem danh sách danh mục (Không ghi log)
    public List<CategoryAdminResponse> getAllCategories() {
        return categoryRepository.findAll().stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    @Transactional
    public CategoryAdminResponse createCategory(CategoryAdminRequest request, MultipartFile imageFile) {
        validateCategoryRequest(request);
        User currentUser = getCurrentLoggedInUser();

        String imageUrl = request.getImageUrl();
        // Upload ảnh lên folder "categories" trên Cloudinary
        if (imageFile != null && !imageFile.isEmpty()) {
            try {
                imageUrl = cloudinaryService.uploadImage(imageFile, "categories");
            } catch (IOException e) {
                throw new RuntimeException("Lỗi khi tải ảnh danh mục lên Cloudinary: " + e.getMessage());
            }
        }

        Category category = Category.builder()
                .name(request.getName().trim())
                .description(request.getDescription())
                .imageUrl(imageUrl)
                .build();

        Category savedCategory = categoryRepository.save(category);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String catName = savedCategory.getName();

        auditLogService.logTwoWay(
                "CREATE_CATEGORY",
                "categories",
                savedCategory.getId(),
                null,
                roleLabel + " (" + actorName + ") đã thêm mới danh mục \"" + catName + "\"",
                "Bạn đã thêm mới danh mục \"" + catName + "\"",
                null
        );

        return mapToResponse(savedCategory);
    }

    @Transactional
    public CategoryAdminResponse updateCategory(Integer id, CategoryAdminRequest request, MultipartFile imageFile) {
        validateCategoryRequest(request);
        User currentUser = getCurrentLoggedInUser();

        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy danh mục với ID: " + id));

        String oldName = category.getName();
        String newName = request.getName().trim();

        category.setName(newName);
        category.setDescription(request.getDescription());

        if (imageFile != null && !imageFile.isEmpty()) {
            try {
                String newImageUrl = cloudinaryService.uploadImage(imageFile, "categories");
                category.setImageUrl(newImageUrl);
            } catch (IOException e) {
                throw new RuntimeException("Lỗi khi tải ảnh danh mục lên Cloudinary: " + e.getMessage());
            }
        } else if (request.getImageUrl() != null && !request.getImageUrl().isEmpty()) {
            category.setImageUrl(request.getImageUrl());
        }

        Category updatedCategory = categoryRepository.save(category);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String renameNote = (oldName != null && !oldName.equals(newName))
                ? " (đổi tên từ \"" + oldName + "\")"
                : "";

        auditLogService.logTwoWay(
                "UPDATE_CATEGORY",
                "categories",
                updatedCategory.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật danh mục \"" + newName + "\"" + renameNote,
                "Bạn đã cập nhật danh mục \"" + newName + "\"" + renameNote,
                null
        );

        return mapToResponse(updatedCategory);
    }

    @Transactional
    public void deleteCategory(Integer id) {
        User currentUser = getCurrentLoggedInUser();
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy danh mục với ID: " + id));

        String categoryName = category.getName();
        categoryRepository.delete(category);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);

        auditLogService.logTwoWay(
                "DELETE_CATEGORY",
                "categories",
                id,
                null,
                roleLabel + " (" + actorName + ") đã xóa danh mục \"" + categoryName + "\"",
                "Bạn đã xóa danh mục \"" + categoryName + "\"",
                null
        );
    }

    private void validateCategoryRequest(CategoryAdminRequest request) {
        if (request.getName() == null || request.getName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên danh mục không được để trống!");
        }
    }

    private CategoryAdminResponse mapToResponse(Category category) {
        return CategoryAdminResponse.builder()
                .id(category.getId())
                .name(category.getName())
                .description(category.getDescription())
                .imageUrl(category.getImageUrl())
                .build();
    }
}