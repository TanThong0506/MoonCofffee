package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.ProductAdminRequest;
import danang_coffee_api.dto.request.admin.ProductSizeDTO;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.ProductSize;
import danang_coffee_api.repository.CategoryRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.ToppingRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.ProductStockService;
import danang_coffee_api.service.public_api.CloudinaryService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.stream.IntStream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AdminProductSizesTest {
    private final ProductRepository products = mock(ProductRepository.class);
    private final CloudinaryService cloudinary = mock(CloudinaryService.class);
    private final ProductStockService stock = mock(ProductStockService.class);
    private final AuditLogService audit = mock(AuditLogService.class);
    private final AdminProductService service = new AdminProductService(products, mock(CategoryRepository.class),
            mock(ToppingRepository.class), mock(UserRepository.class), cloudinary, audit,
            mock(CatalogOperationsGuard.class), stock);

    @Test
    void savesMoreThanTenSizesWithSparseImagesAndKeepsExistingIds() throws Exception {
        Product product = Product.builder().id(11).name("Cà phê").stockQuantity(6).build();
        ProductSize retained = ProductSize.builder().id(21).sizeName("Cỡ 1").price(BigDecimal.valueOf(30000))
                .imageUrl("https://example.test/old.png").build();
        product.addSize(retained);
        product.addSize(ProductSize.builder().id(22).sizeName("Cỡ cũ").price(BigDecimal.TEN).build());
        when(stock.lockProduct(11)).thenReturn(product);
        when(products.findById(11)).thenReturn(Optional.of(product));
        var sizes = IntStream.rangeClosed(1, 12).mapToObj(i -> size("Cỡ " + i)).toList();
        sizes.getFirst().setId(21);
        sizes.get(11).setImageUploadIndex(0);
        var file = new MockMultipartFile("sizeImageFiles", "large.png", "image/png", new byte[]{1});
        when(cloudinary.uploadImage(file, "products/sizes")).thenReturn("https://example.test/new.png");

        var saved = service.updateProduct(11, request(sizes), null, List.of(file));

        assertEquals(12, saved.getSizes().size());
        assertSame(retained, product.getSizes().getFirst());
        assertEquals("https://example.test/old.png", saved.getSizes().getFirst().getImageUrl());
        assertEquals("https://example.test/new.png", saved.getSizes().getLast().getImageUrl());
        assertEquals(6, saved.getStockQuantity());
    }

    @Test
    void rejectsDuplicatedSizeNamesBeforeMutation() {
        var error = assertThrows(IllegalArgumentException.class,
                () -> service.updateProduct(11, request(List.of(size("Size M"), size(" size m "))), null, null));
        assertTrue(error.getMessage().contains("trùng"));
        verifyNoInteractions(stock, products, cloudinary);
    }

    @Test
    void staleInlineStockEditDoesNotOverwriteTheNewQuantity() {
        Product product = Product.builder().id(11).name("Cà phê").stockQuantity(3).build();
        when(stock.lockProduct(11)).thenReturn(product);

        var error = assertThrows(IllegalStateException.class, () -> service.updateStock(11, 10, 4));

        assertTrue(error.getMessage().contains("3"));
        assertEquals(3, product.getStockQuantity());
        verifyNoInteractions(audit);
    }

    private ProductAdminRequest request(List<ProductSizeDTO> sizes) {
        return ProductAdminRequest.builder().name("Cà phê").categoryIds(List.of(1))
                .price(BigDecimal.valueOf(35000)).sizes(sizes).build();
    }

    private ProductSizeDTO size(String name) {
        ProductSizeDTO dto = new ProductSizeDTO();
        dto.setSizeName(name);
        dto.setPrice(BigDecimal.valueOf(35000));
        return dto;
    }
}
