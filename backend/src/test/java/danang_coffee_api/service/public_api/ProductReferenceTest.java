package danang_coffee_api.service.public_api;

import danang_coffee_api.controller.public_api.ProductController;
import danang_coffee_api.entity.Product;
import danang_coffee_api.repository.ProductRepository;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ProductReferenceTest {
    private static final String PRODUCTS = "/api/v1/public/products/{reference}";
    private final ProductRepository repository = mock(ProductRepository.class);
    private final ProductService service = new ProductService(repository, null,
            mock(danang_coffee_api.repository.FeedbackRepository.class), mock(PublicOrderSupport.class), null,
            new danang_coffee_api.service.ProductStockService(repository, null, null));
    private final MockMvc mvc = MockMvcBuilders.standaloneSetup(new ProductController(service)).build();

    @Test
    void friendlyLinksOpenTheCorrectProductEvenWithTheSameNameOrAfterRenaming() throws Exception {
        Product first = product(12);
        Product second = product(13);
        when(repository.findByDeletedAtIsNullAndIsAvailableTrue()).thenReturn(List.of(first, second));
        when(repository.findPublicProductIds()).thenReturn(List.of(first.getId(), second.getId()));
        when(repository.findById(first.getId())).thenReturn(Optional.of(first));
        when(repository.findById(second.getId())).thenReturn(Optional.of(second));
        var menu = service.getAllVisibleProducts();
        String firstSlug = menu.get(0).getSlug();
        String secondSlug = menu.get(1).getSlug();
        assertTrue(firstSlug.startsWith("ca-phe-sua--"));
        assertNotEquals(firstSlug, secondSlug);

        mvc.perform(get(PRODUCTS, firstSlug)).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(12)).andExpect(jsonPath("$.availableQuantity").value(0));
        mvc.perform(get(PRODUCTS, secondSlug)).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(13));

        first.setName("Bạc xỉu");
        mvc.perform(get(PRODUCTS, firstSlug)).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Bạc xỉu"));
        mvc.perform(get(PRODUCTS, "12")).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Bạc xỉu"));
    }

    @Test
    void hidingAProductRemovesItFromTheMenuAndBothDetailLinks() throws Exception {
        Product product = product(12);
        when(repository.findByDeletedAtIsNullAndIsAvailableTrue()).thenReturn(List.of(product));
        String slug = service.getAllVisibleProducts().getFirst().getSlug();
        product.setIsVisible(false);
        when(repository.findById(product.getId())).thenReturn(Optional.of(product));
        when(repository.findPublicProductIds()).thenReturn(List.of());
        assertTrue(service.getAllVisibleProducts().isEmpty());

        mvc.perform(get(PRODUCTS, slug)).andExpect(status().isBadRequest());
        mvc.perform(get(PRODUCTS, "12")).andExpect(status().isBadRequest());
    }

    private static Product product(int id) {
        return Product.builder().id(id).name("Cà phê sữa").price(BigDecimal.valueOf(35000))
                .isAvailable(true).isVisible(true).build();
    }
}
