package danang_coffee_api.service.admin;

import danang_coffee_api.service.ProductStockService;
import org.springframework.transaction.annotation.Isolation;

import danang_coffee_api.dto.request.admin.ProductAdminRequest;
import danang_coffee_api.dto.request.admin.ProductSizeDTO;
import danang_coffee_api.dto.response.admin.ProductAdminDetailResponse;
import danang_coffee_api.dto.response.admin.ProductRankingEntry;
import danang_coffee_api.entity.Category;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.ProductSize;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.CategoryRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.ToppingRepository;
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
import java.math.BigDecimal;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminProductService {

    private final ProductRepository productRepository;
    private final CategoryRepository categoryRepository;
    private final ToppingRepository toppingRepository;
    private final UserRepository userRepository;
    private final CloudinaryService cloudinaryService;
    private final AuditLogService auditLogService;
    private final CatalogOperationsGuard operationsGuard;
    private final ProductStockService stock;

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

    private String formatCurrency(BigDecimal amount) {
        if (amount == null) return "0đ";
        NumberFormat nf = NumberFormat.getInstance(Locale.of("vi", "VN"));
        return nf.format(amount) + "đ";
    }

    // Các hàm xem danh sách / chi tiết (Không ghi log)
    public List<ProductAdminDetailResponse> getAllProducts() {
        return buildAdminProductResponseList(productRepository.findAllWithDetails());
    }

    public List<ProductRankingEntry> getRankingCatalog() {
        return productRepository.findRankingCatalog();
    }

    public ProductAdminDetailResponse getProductDetailForAdmin(Integer id) {
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sản phẩm với ID: " + id));
        return buildAdminProductResponseList(Collections.singletonList(product)).get(0);
    }

    public List<ProductAdminDetailResponse> getDeletedProducts() {
        return buildAdminProductResponseList(productRepository.findSoftDeletedProducts());
    }

    @Transactional
    public ProductAdminDetailResponse createProduct(ProductAdminRequest request, MultipartFile imageFile, List<MultipartFile> sizeImageFiles) {
        validateProductRequest(request);
        getCurrentLoggedInUser();

        List<Category> categories = new ArrayList<>();
        if (request.getCategoryIds() != null && !request.getCategoryIds().isEmpty()) {
            categories = categoryRepository.findAllById(request.getCategoryIds());
        }

        Set<Topping> validToppings = resolveValidToppings(request.getToppingIds());

        String imageUrl = request.getImageUrl();
        if (imageFile != null && !imageFile.isEmpty()) {
            try {
                imageUrl = cloudinaryService.uploadImage(imageFile, "products");
            } catch (IOException e) {
                throw new RuntimeException("Lỗi khi tải ảnh sản phẩm lên Cloudinary: " + e.getMessage());
            }
        }

        Product product = Product.builder()
                .categories(new HashSet<>(categories))
                .toppings(validToppings)
                .name(request.getName().trim())
                .description(request.getDescription())
                .price(request.getPrice())
                .imageUrl(imageUrl)
                .stockQuantity(request.getStockQuantity() != null ? request.getStockQuantity() : 0)
                .isAvailable(request.getIsAvailable() != null ? request.getIsAvailable() : true)
                .build();

        if (request.getSizes() != null && !request.getSizes().isEmpty()) {
            for (int i = 0; i < request.getSizes().size(); i++) {
                ProductSizeDTO dto = request.getSizes().get(i);
                ProductSize size = ProductSize.builder()
                        .sizeName(dto.getSizeName().trim())
                        .price(dto.getPrice())
                        .isAvailable(dto.getIsAvailable() != null ? dto.getIsAvailable() : true)
                        .imageUrl(resolveSizeImage(request.getSizes(), sizeImageFiles, i))
                        .product(product)
                        .build();
                product.addSize(size);
            }
        }

        Product savedProduct = productRepository.save(product);

        auditLogService.logProductStock("CREATE_PRODUCT", savedProduct,
                "đã thêm sản phẩm “" + savedProduct.getName() + "” (giá " + formatCurrency(savedProduct.getPrice()) + ")",
                null, savedProduct.getStockQuantity());

        return getProductDetailForAdmin(savedProduct.getId());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public ProductAdminDetailResponse updateProduct(Integer id, ProductAdminRequest request, MultipartFile imageFile, List<MultipartFile> sizeImageFiles) {
        validateProductRequest(request);
        User currentUser = getCurrentLoggedInUser();

        Product product = stock.lockProduct(id);
        if (product.getDeletedAt() != null) throw new IllegalStateException("Sản phẩm đã được chuyển vào thùng rác.");
        Integer previousStock = product.getStockQuantity();

        operationsGuard.requireUnused(product);
        if (request.getCategoryIds() != null && !request.getCategoryIds().isEmpty()) {
            List<Category> categories = categoryRepository.findAllById(request.getCategoryIds());
            product.setCategories(new HashSet<>(categories));
        } else {
            product.getCategories().clear();
        }

        // Cập nhật danh sách topping hợp lệ của sản phẩm
        Set<Topping> validToppings = resolveValidToppings(request.getToppingIds());
        product.setToppings(validToppings);

        product.setName(request.getName().trim());
        product.setDescription(request.getDescription());
        product.setPrice(request.getPrice());

        if (imageFile != null && !imageFile.isEmpty()) {
            try {
                String newImageUrl = cloudinaryService.uploadImage(imageFile, "products");
                product.setImageUrl(newImageUrl);
            } catch (IOException e) {
                throw new RuntimeException("Lỗi khi tải ảnh lên Cloudinary: " + e.getMessage());
            }
        } else if (request.getImageUrl() != null && !request.getImageUrl().isEmpty()) {
            product.setImageUrl(request.getImageUrl());
        }

        if (request.getStockQuantity() != null) stock.setStock(product, request.getStockQuantity());
        if (request.getIsAvailable() != null) product.setIsAvailable(request.getIsAvailable());

        updateProductSizes(product, request.getSizes(), sizeImageFiles);

        productRepository.save(product);

        if (!Objects.equals(previousStock, product.getStockQuantity())) {
            auditLogService.logProductStock("UPDATE_PRODUCT_STOCK", product,
                    "đã cập nhật sản phẩm và tồn kho của “" + product.getName() + "”",
                    previousStock, product.getStockQuantity());
            return getProductDetailForAdmin(product.getId());
        }
        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String priceStr = formatCurrency(product.getPrice());
        auditLogService.logTwoWay(
                "UPDATE_PRODUCT",
                "products",
                product.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật sản phẩm \"" + product.getName() + "\" (Giá: " + priceStr + ")",
                "Bạn đã cập nhật sản phẩm \"" + product.getName() + "\" (Giá: " + priceStr + ")",
                null
        );

        return getProductDetailForAdmin(product.getId());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void softDeleteProduct(Integer id) {
        getCurrentLoggedInUser();
        Product product = stock.lockProduct(id);
        operationsGuard.requireUnused(product);
        product.setDeletedAt(LocalDateTime.now());
        product.setIsAvailable(false);
        productRepository.save(product);

        auditLogService.logProductStock("SOFT_DELETE_PRODUCT", product,
                "đã chuyển sản phẩm “" + product.getName() + "” vào thùng rác",
                product.getStockQuantity(), product.getStockQuantity());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void restoreProduct(Integer id) {
        getCurrentLoggedInUser();
        Product product = stock.lockProduct(id);
        product.setDeletedAt(null);
        product.setIsAvailable(true);
        productRepository.save(product);

        auditLogService.logProductStock("RESTORE_PRODUCT", product,
                "đã khôi phục sản phẩm “" + product.getName() + "”",
                product.getStockQuantity(), product.getStockQuantity());
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public void hardDeleteProduct(Integer id) {
        getCurrentLoggedInUser();
        Product product = stock.lockProduct(id);
        operationsGuard.requireUnused(product);
        String productName = product.getName();

        product.getCategories().clear();
        product.getToppings().clear();
        try {
            productRepository.delete(product);
            productRepository.flush();
        } catch (org.springframework.dao.DataIntegrityViolationException error) {
            throw new IllegalStateException("Món “" + productName + "” còn được tham chiếu trong hóa đơn hoặc combo. Bạn có thể chuyển món vào thùng rác.", error);
        }

        auditLogService.logProductStock("HARD_DELETE_PRODUCT", product,
                "đã xóa vĩnh viễn sản phẩm “" + productName + "”", product.getStockQuantity(), null);
    }

    @Transactional
    public ProductAdminDetailResponse updateProductToppings(Integer id, List<Integer> toppingIds) {
        User currentUser = getCurrentLoggedInUser();
        Product product = productRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy sản phẩm với ID: " + id));
        operationsGuard.requireUnused(product);
        Set<Topping> validToppings = resolveValidToppings(toppingIds);
        product.setToppings(validToppings);
        productRepository.save(product);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        auditLogService.logTwoWay(
                "UPDATE_PRODUCT",
                "products",
                product.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật danh sách topping cho sản phẩm \"" + product.getName() + "\"",
                "Bạn đã cập nhật danh sách topping cho sản phẩm \"" + product.getName() + "\"",
                null
        );

        return getProductDetailForAdmin(product.getId());
    }

    private Set<Topping> resolveValidToppings(List<Integer> toppingIds) {
        if (toppingIds == null || toppingIds.isEmpty()) {
            return new HashSet<>();
        }
        return toppingRepository.findAllById(toppingIds).stream()
                .filter(t -> t.getDeletedAt() == null)
                .collect(Collectors.toSet());
    }

    private void validateProductRequest(ProductAdminRequest request) {
        if (request.getStockQuantity() != null && request.getStockQuantity() < 0) {
            throw new IllegalArgumentException("Số lượng tồn kho không được là số âm.");
        }
        if (request.getName() == null || request.getName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên sản phẩm không được để trống!");
        }
        if (request.getPrice() == null || request.getPrice().compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("Giá sản phẩm phải lớn hơn 0!");
        }
        if (request.getCategoryIds() == null || request.getCategoryIds().isEmpty()) {
            throw new IllegalArgumentException("Vui lòng chọn ít nhất 1 danh mục cho sản phẩm!");
        }
        if (request.getSizes() == null) return;
        Set<String> names = new HashSet<>();
        Set<Integer> ids = new HashSet<>();
        for (ProductSizeDTO size : request.getSizes()) {
            if (size == null || size.getSizeName() == null || size.getSizeName().isBlank()
                    || size.getSizeName().trim().length() > 50) {
                throw new IllegalArgumentException("Mỗi kích cỡ cần tên từ 1 đến 50 ký tự.");
            }
            if (!names.add(size.getSizeName().trim().toLowerCase(Locale.ROOT))) {
                throw new IllegalArgumentException("Tên các kích cỡ không được trùng nhau.");
            }
            if (size.getPrice() == null || size.getPrice().signum() <= 0) {
                throw new IllegalArgumentException("Giá của từng kích cỡ phải lớn hơn 0.");
            }
            if (size.getId() != null && !ids.add(size.getId())) {
                throw new IllegalArgumentException("Danh sách chứa kích cỡ trùng lặp.");
            }
        }
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public int updateStock(Integer id, int quantity) {
        return updateStock(id, quantity, null);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public int updateStock(Integer id, int quantity, Integer expectedQuantity) {
        getCurrentLoggedInUser();
        Product product = stock.lockProduct(id);
        if (product.getDeletedAt() != null) throw new IllegalStateException("Sản phẩm đã được chuyển vào thùng rác.");
        operationsGuard.requireUnused(product);
        Integer previous = product.getStockQuantity();
        if (expectedQuantity != null && expectedQuantity != (previous == null ? 0 : previous)) {
            throw new IllegalStateException("Tồn kho vừa thay đổi. Số lượng hiện tại là " + previous + ". Vui lòng kiểm tra rồi lưu lại.");
        }
        stock.setStock(product, quantity);
        if (!Objects.equals(previous, quantity)) {
            auditLogService.logProductStock("UPDATE_PRODUCT_STOCK", product,
                    "đã chỉnh tồn kho của “" + product.getName() + "”", previous, quantity);
        }
        return quantity;
    }

    private void updateProductSizes(Product product, List<ProductSizeDTO> sizeDTOs, List<MultipartFile> sizeImageFiles) {
        if (sizeDTOs == null || sizeDTOs.isEmpty()) {
            product.getSizes().clear();
            return;
        }

        Map<Integer, ProductSize> existingSizesMap = product.getSizes().stream()
                .filter(s -> s.getId() != null)
                .collect(Collectors.toMap(ProductSize::getId, Function.identity()));

        Set<ProductSize> retainedSizes = new HashSet<>();

        for (int i = 0; i < sizeDTOs.size(); i++) {
            ProductSizeDTO dto = sizeDTOs.get(i);
            ProductSize existingSize = existingSizesMap.get(dto.getId());
            if (dto.getId() != null && existingSize == null) {
                throw new IllegalArgumentException("Một kích cỡ không còn thuộc sản phẩm này. Vui lòng tải lại.");
            }
            String sizeImageUrl = resolveSizeImage(sizeDTOs, sizeImageFiles, i);

            if (existingSize != null) {
                existingSize.setSizeName(dto.getSizeName().trim());
                existingSize.setPrice(dto.getPrice());
                if (dto.getIsAvailable() != null) existingSize.setIsAvailable(dto.getIsAvailable());
                if (sizeImageUrl != null && !sizeImageUrl.trim().isEmpty()) {
                    existingSize.setImageUrl(sizeImageUrl);
                }
                retainedSizes.add(existingSize);
            } else {
                ProductSize newSize = ProductSize.builder()
                        .sizeName(dto.getSizeName().trim())
                        .price(dto.getPrice())
                        .isAvailable(dto.getIsAvailable() != null ? dto.getIsAvailable() : true)
                        .imageUrl(sizeImageUrl)
                        .product(product)
                        .build();
                product.addSize(newSize);
                retainedSizes.add(newSize);
            }
        }
        product.getSizes().removeIf(size -> !retainedSizes.contains(size));
    }

    private String resolveSizeImage(List<ProductSizeDTO> sizes, List<MultipartFile> files, int sizeIndex) {
        ProductSizeDTO size = sizes.get(sizeIndex);
        Integer uploadIndex = size.getImageUploadIndex();
        if (uploadIndex == null && files != null && files.size() == sizes.size()
                && sizes.stream().noneMatch(it -> it.getImageUploadIndex() != null)) {
            uploadIndex = sizeIndex;
        }
        if (uploadIndex == null) return size.getImageUrl();
        if (files == null || uploadIndex < 0 || uploadIndex >= files.size()) {
            throw new IllegalArgumentException("Thiếu ảnh tương ứng với kích cỡ “" + size.getSizeName() + "”.");
        }
        MultipartFile file = files.get(uploadIndex);
        if (file == null || file.isEmpty()) return size.getImageUrl();
        try {
            return cloudinaryService.uploadImage(file, "products/sizes");
        } catch (IOException error) {
            throw new IllegalStateException("Không tải được ảnh của kích cỡ “" + size.getSizeName() + "”. Vui lòng thử lại.", error);
        }
    }

    private List<ProductAdminDetailResponse> buildAdminProductResponseList(List<Product> products) {
        if (products.isEmpty()) return Collections.emptyList();

        List<Integer> productIds = products.stream().map(Product::getId).collect(Collectors.toList());

        Map<Integer, ProductRepository.ProductReviewStat> reviewMap = productRepository.getReviewStatsByProductIds(productIds)
                .stream().collect(Collectors.toMap(ProductRepository.ProductReviewStat::getProductId, stat -> stat));

        Map<Integer, ProductRepository.ProductSalesStat> salesMap = productRepository.getSalesStatsByProductIds(productIds)
                .stream().collect(Collectors.toMap(ProductRepository.ProductSalesStat::getProductId, stat -> stat));

        return products.stream()
                .map(p -> mapToAdminDetailResponse(p, reviewMap.get(p.getId()), salesMap.get(p.getId())))
                .collect(Collectors.toList());
    }

    private ProductAdminDetailResponse mapToAdminDetailResponse(Product product,
                                                                ProductRepository.ProductReviewStat reviewStat,
                                                                ProductRepository.ProductSalesStat salesStat) {
        List<ProductSizeDTO> sizeDTOs = product.getSizes().stream()
                .map(size -> {
                    ProductSizeDTO dto = new ProductSizeDTO();
                    dto.setId(size.getId());
                    dto.setSizeName(size.getSizeName());
                    dto.setPrice(size.getPrice());
                    dto.setIsAvailable(size.getIsAvailable());
                    dto.setImageUrl(size.getImageUrl());
                    return dto;
                }).collect(Collectors.toList());

        long totalSold = (salesStat != null && salesStat.getTotalSold() != null) ? salesStat.getTotalSold() : 0L;
        double avgRating = (reviewStat != null && reviewStat.getAverageRating() != null) ? reviewStat.getAverageRating() : 0.0;
        long totalReviews = (reviewStat != null && reviewStat.getTotalReviews() != null) ? reviewStat.getTotalReviews() : 0L;

        List<Category> categoryList = product.getCategories() != null
                ? new ArrayList<>(product.getCategories())
                : new ArrayList<>();

        List<Topping> toppingList = product.getToppings() != null
                ? product.getToppings().stream()
                    .filter(t -> t.getDeletedAt() == null)
                    .sorted(Comparator.comparing(Topping::getId))
                    .collect(Collectors.toList())
                : new ArrayList<>();

        return ProductAdminDetailResponse.builder()
                .id(product.getId())
                .name(product.getName())
                .categories(categoryList)
                .toppings(toppingList)
                .description(product.getDescription())
                .price(product.getPrice())
                .imageUrl(product.getImageUrl())
                .stockQuantity(product.getStockQuantity())
                .isAvailable(product.getIsAvailable())
                .createdAt(product.getCreatedAt())
                .deletedAt(product.getDeletedAt())
                .sizes(sizeDTOs)
                .totalSold(totalSold)
                .averageRating(Math.round(avgRating * 10.0) / 10.0)
                .totalReviews(totalReviews)
                .build();
    }
}
