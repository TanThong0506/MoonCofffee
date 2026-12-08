package danang_coffee_api.service.public_api;

import danang_coffee_api.dto.request.public_api.ProductSizeDTO;
import danang_coffee_api.dto.response.public_api.PublicProductResponseDTO;
import danang_coffee_api.entity.Category;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.Feedback;
import danang_coffee_api.entity.Product;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.ComboRepository;
import danang_coffee_api.repository.CategoryRepository;
import danang_coffee_api.repository.FeedbackRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.service.ProductStockService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class ProductService {

    private final ProductRepository productRepository;
    private final ComboRepository comboRepository;
    private final FeedbackRepository feedbackRepository;
    private final PublicOrderSupport orderSupport;
    private final CategoryRepository categoryRepository;
    private final ProductStockService stock;

    public record MenuCategory(Integer id, String name, String imageUrl, String description) {}

    public List<MenuCategory> getMenuCategories() {
        return categoryRepository.findAll(Sort.by("id")).stream()
                .map(category -> new MenuCategory(category.getId(), category.getName(),
                        category.getImageUrl(), category.getDescription()))
                .toList();
    }

    public List<PublicProductResponseDTO> getAllVisibleProducts() {
        return getAllVisibleProducts(false);
    }

    public List<PublicProductResponseDTO> getAllVisibleProducts(boolean includeCombos) {
        List<PublicProductResponseDTO> combined = new ArrayList<>();
        if (includeCombos) {
            combined.addAll(getActiveCombos());
        }
        List<Product> products = productRepository.findByDeletedAtIsNullAndIsAvailableTrue();
        combined.addAll(buildProductResponseList(products));
        return combined;
    }

    // Lấy toàn bộ Combo đang mở bán & hiển thị trên trang web
    public List<PublicProductResponseDTO> getActiveCombos() {
        LocalDateTime now = LocalDateTime.now();
        List<Combo> combos = comboRepository.findAllActiveWithItems().stream()
                .filter(c -> stock.isComboDisplayed(c, now))
                .toList();
        var available = stock.availableComboProducts(combos);
        return combos.stream().map(combo -> mapComboToClientResponse(combo, available)).toList();
    }

    public List<PublicProductResponseDTO> getLatestProducts() {
        List<Product> latestProducts = productRepository.findPublicProducts(
                PageRequest.of(0, 5, Sort.by(Sort.Direction.DESC, "createdAt", "id"))
        );
        return buildProductResponseList(latestProducts);
    }

    public List<PublicProductResponseDTO> getTopSellingProducts(int limit) {
        List<Product> topProducts = productRepository.findTopBestSellers(PaymentStatus.FULLY_PAID, PageRequest.of(0, limit));
        return buildProductResponseList(topProducts);
    }

    // Lấy Top N sản phẩm có điểm đánh giá trung bình cao nhất (mặc định 5)
    public List<PublicProductResponseDTO> getTopRatedProducts(int limit) {
        int safeLimit = limit > 0 ? limit : 5;
        List<Product> topRatedProducts = productRepository.findTopRatedProducts(PageRequest.of(0, safeLimit));
        return buildProductResponseList(topRatedProducts);
    }

    public PublicProductResponseDTO getProductDetailByReference(String reference) {
        if (reference.matches("[0-9]+")) {
            try {
                return getProductDetail(Integer.valueOf(reference));
            } catch (NumberFormatException e) {
                throw new IllegalArgumentException("Sản phẩm không tồn tại!");
            }
        }

        int separator = reference.lastIndexOf("--");
        if (separator < 1) throw new IllegalArgumentException("Sản phẩm không tồn tại!");
        String routeKey = reference.substring(separator + 2);
        if (!routeKey.matches("[a-z0-9]{1,13}")) throw new IllegalArgumentException("Sản phẩm không tồn tại!");
        List<Integer> matches = productRepository.findPublicProductIds().stream()
                .filter(id -> productRouteKey(id).equals(routeKey))
                .limit(2)
                .toList();
        if (matches.size() != 1) throw new IllegalArgumentException("Sản phẩm không tồn tại!");
        return getProductDetail(matches.getFirst());
    }

    private static String productRouteKey(Integer id) {
        UUID key = UUID.nameUUIDFromBytes(("smartcoffee-catalog:" + id).getBytes(StandardCharsets.UTF_8));
        return Long.toUnsignedString(key.getLeastSignificantBits(), 36);
    }

    private static String productSlug(String name, Integer id) {
        String title = Normalizer.normalize(name, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replace('đ', 'd')
                .replaceAll("[^\\p{L}\\p{N}]+", "-")
                .replaceAll("^-|-$", "");
        return (title.isEmpty() ? "mon" : title) + "--" + productRouteKey(id);
    }

    // Chi tiết sản phẩm + giá theo từng size + thống kê sao + danh sách feedback khách hàng
    public PublicProductResponseDTO getProductDetail(Integer productId) {
        Product product = productRepository.findById(productId)
                .orElseThrow(() -> new RuntimeException("Sản phẩm không tồn tại!"));

        if (product.getDeletedAt() != null || !Boolean.TRUE.equals(product.getIsAvailable())
                || Boolean.FALSE.equals(product.getIsVisible())) {
            throw new RuntimeException("Sản phẩm này đã ngừng bán hoặc không khả dụng!");
        }

        List<PublicProductResponseDTO> result = buildProductResponseList(Collections.singletonList(product));
        PublicProductResponseDTO detailDTO = result.get(0);
        detailDTO.setToppings(orderSupport.getAvailableToppingsFor(product).stream()
                .map(topping -> new PublicProductResponseDTO.ToppingDTO(topping.id(), topping.name(),
                        topping.price(), topping.imageUrl(), topping.isAvailable()))
                .toList());

        List<Feedback> feedbacks = feedbackRepository.findFeedbacksByProductId(productId);

        Map<Integer, Long> ratingCounts = new LinkedHashMap<>();
        for (int star = 5; star >= 1; star--) {
            final int targetStar = star;
            long count = feedbacks.stream()
                    .filter(f -> f.getRating() != null && f.getRating().intValue() == targetStar)
                    .count();
            ratingCounts.put(targetStar, count);
        }
        detailDTO.setRatingCounts(ratingCounts);

        List<PublicProductResponseDTO.FeedbackDTO> feedbackDTOs = feedbacks.stream().map(f ->
                PublicProductResponseDTO.FeedbackDTO.builder()
                        .id(f.getId())
                        .customerName(resolveCustomerDisplayName(f))
                        .rating(f.getRating() != null ? f.getRating().intValue() : 0)
                        .content(f.getContent())
                        .imageUrl(f.getImageUrl())
                        .sizeName(resolveOrderedSizeName(f, productId))
                        .createdAt(f.getCreatedAt())
                        .build()
        ).collect(Collectors.toList());

        detailDTO.setFeedbacks(feedbackDTOs);
        return detailDTO;
    }

    private BigDecimal resolveComboItemUnitPrice(Product p, String sizeName) {
        if (p == null) return BigDecimal.ZERO;
        if (sizeName != null && !sizeName.trim().isEmpty() && p.getSizes() != null) {
            for (var sz : p.getSizes()) {
                if (sz.getSizeName() != null
                        && sz.getSizeName().equalsIgnoreCase(sizeName.trim())
                        && sz.getPrice() != null) {
                    return sz.getPrice();
                }
            }
        }
        return p.getPrice() != null ? p.getPrice() : BigDecimal.ZERO;
    }

    private PublicProductResponseDTO mapComboToClientResponse(Combo combo, Map<Integer, Integer> available) {
        BigDecimal liveOriginalPrice = BigDecimal.ZERO;
        if (combo.getItems() != null) {
            for (var ci : combo.getItems()) {
                BigDecimal unitPrice = resolveComboItemUnitPrice(ci.getProduct(), ci.getSizeName());
                int qty = ci.getQuantity() != null ? ci.getQuantity() : 1;
                liveOriginalPrice = liveOriginalPrice.add(unitPrice.multiply(BigDecimal.valueOf(qty)));
            }
        }

        BigDecimal orig = liveOriginalPrice.compareTo(BigDecimal.ZERO) > 0
                ? liveOriginalPrice
                : (combo.getOriginalPrice() != null ? combo.getOriginalPrice() : BigDecimal.ZERO);
        BigDecimal sale = combo.getComboPrice() != null ? combo.getComboPrice() : BigDecimal.ZERO;
        BigDecimal saved = orig.subtract(sale).max(BigDecimal.ZERO);
        int percent = (orig.compareTo(BigDecimal.ZERO) > 0 && saved.compareTo(BigDecimal.ZERO) > 0)
                ? saved.multiply(BigDecimal.valueOf(100)).divide(orig, 0, RoundingMode.HALF_UP).intValue()
                : 0;

        List<PublicProductResponseDTO.ComboItemDTO> comboItemDTOs = Optional.ofNullable(combo.getItems())
                .orElse(Collections.emptyList())
                .stream()
                .map(ci -> {
                    Product p = ci.getProduct();
                    return PublicProductResponseDTO.ComboItemDTO.builder()
                            .id(ci.getId())
                            .productId(p != null ? p.getId() : null)
                            .productName(p != null ? p.getName() : "Sản phẩm")
                            .imageUrl(p != null ? p.getImageUrl() : null)
                            .sizeName(ci.getSizeName())
                            .quantity(ci.getQuantity() != null ? ci.getQuantity() : 1)
                            .availableQuantity(p == null ? 0 : available.getOrDefault(p.getId(), 0))
                            .build();
                })
                .collect(Collectors.toList());

        // Lấy ảnh của món đầu tiên trong combo làm ảnh dự phòng nếu Combo chưa gắn ảnh riêng
        String fallbackImage = combo.getImageUrl();
        if ((fallbackImage == null || fallbackImage.trim().isEmpty()) && !comboItemDTOs.isEmpty()) {
            fallbackImage = comboItemDTOs.get(0).getImageUrl();
        }

        int availableQuantity = stock.availableCombos(combo, available);
        return PublicProductResponseDTO.builder()
                .id(combo.getId())
                .productId(null)
                .comboId(combo.getId())
                .isCombo(true)
                .name(combo.getName())
                .slug(productSlug(combo.getName(), combo.getId()))
                .categories(Collections.emptyList())
                .description(combo.getDescription())
                .price(sale)
                .originalPrice(orig)
                .savedAmount(saved)
                .discountPercent(percent)
                .allowVoucher(Boolean.TRUE.equals(combo.getAllowVoucher()))
                .imageUrl(fallbackImage)
                .isAvailable(availableQuantity > 0)
                .availableQuantity(availableQuantity)
                .sizes(Collections.emptyList())
                .toppings(Collections.emptyList())
                .comboItems(comboItemDTOs)
                .averageRating(5.0)
                .totalReviews(0L)
                .build();
    }

    private String resolveCustomerDisplayName(Feedback f) {
        if (f.getOrderDetail() != null
                && f.getOrderDetail().getCustomer() != null
                && f.getOrderDetail().getCustomer().getFullName() != null
                && !f.getOrderDetail().getCustomer().getFullName().trim().isEmpty()) {
            return f.getOrderDetail().getCustomer().getFullName().trim();
        }
        if (f.getEmail() != null && !f.getEmail().trim().isEmpty()) {
            String email = f.getEmail().trim();
            int atIdx = email.indexOf('@');
            if (atIdx > 2) {
                return email.substring(0, 2) + "***" + email.substring(atIdx);
            }
            return email;
        }
        return "Khách hàng ẩn danh";
    }

    private String resolveOrderedSizeName(Feedback f, Integer productId) {
        if (f.getOrderDetail() == null || f.getOrderDetail().getItems() == null) {
            return null;
        }
        return f.getOrderDetail().getItems().stream()
                .filter(item -> item.getProduct() != null
                        && productId.equals(item.getProduct().getId())
                        && !"CANCELLED".equalsIgnoreCase(String.valueOf(item.getStatus())))
                .map(item -> item.getSizeName())
                .filter(s -> s != null && !s.trim().isEmpty())
                .findFirst()
                .orElse(null);
    }

    private List<PublicProductResponseDTO> buildProductResponseList(List<Product> products) {
        products = products.stream().filter(product -> !Boolean.FALSE.equals(product.getIsVisible())).toList();
        if (products.isEmpty()) return Collections.emptyList();

        List<Integer> productIds = products.stream().map(Product::getId).collect(Collectors.toList());

        Map<Integer, ProductRepository.ProductReviewStat> statMap = productRepository.getReviewStatsByProductIds(productIds)
                .stream().collect(Collectors.toMap(ProductRepository.ProductReviewStat::getProductId, stat -> stat));

        var available = stock.availableProducts(products);
        return products.stream()
                .map(product -> mapToClientResponse(product, statMap.get(product.getId()), available.getOrDefault(product.getId(), 0)))
                .collect(Collectors.toList());
    }

    private PublicProductResponseDTO mapToClientResponse(Product product, ProductRepository.ProductReviewStat stat, int availableQuantity) {
        List<ProductSizeDTO> sizeDTOs = Optional.ofNullable(product.getSizes())
                .orElse(Collections.emptyList())
                .stream()
                .map(size -> {
                    ProductSizeDTO dto = new ProductSizeDTO();
                    dto.setId(size.getId());
                    dto.setSizeName(size.getSizeName());
                    dto.setPrice(size.getPrice());
                    dto.setIsAvailable(size.getIsAvailable());
                    dto.setImageUrl(size.getImageUrl());
                    return dto;
                })
                .collect(Collectors.toList());

        if (!sizeDTOs.isEmpty()) {
            sizeDTOs.sort(Comparator.comparing(ProductSizeDTO::getPrice));
        }

        double avgRating = (stat != null && stat.getAverageRating() != null) ? stat.getAverageRating() : 0.0;
        long totalReviews = (stat != null && stat.getTotalReviews() != null) ? stat.getTotalReviews() : 0L;

        List<Category> categoryList = product.getCategories() != null ? new ArrayList<>(product.getCategories()) : new ArrayList<>();
        BigDecimal displayPrice = !sizeDTOs.isEmpty() ? sizeDTOs.get(0).getPrice() : product.getPrice();

        PublicProductResponseDTO response = new PublicProductResponseDTO();
        response.setId(product.getId());
        response.setProductId(product.getId());
        response.setComboId(null);
        response.setIsCombo(false);
        response.setName(product.getName());
        response.setSlug(productSlug(product.getName(), product.getId()));
        response.setCategories(categoryList);
        response.setDescription(product.getDescription());
        response.setPrice(displayPrice);
        response.setOriginalPrice(displayPrice);
        response.setSavedAmount(BigDecimal.ZERO);
        response.setDiscountPercent(0);
        response.setAllowVoucher(true);
        response.setImageUrl(product.getImageUrl());
        response.setIsAvailable(product.getIsAvailable());
        response.setAvailableQuantity(availableQuantity);
        response.setSizes(sizeDTOs);
        response.setComboItems(Collections.emptyList());
        response.setAverageRating(Math.round(avgRating * 10.0) / 10.0);
        response.setTotalReviews(totalReviews);

        return response;
    }
}
