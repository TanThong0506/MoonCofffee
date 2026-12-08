package danang_coffee_api.service;

import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.ComboItem;
import danang_coffee_api.entity.Product;
import danang_coffee_api.repository.ProductRepository;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ProductStockServiceTest {
    private final ProductRepository repository = mock(ProductRepository.class);
    private final EntityManager em = mock(EntityManager.class);
    private final AuditLogService auditLog = mock(AuditLogService.class);
    private final ProductStockService stock = new ProductStockService(repository, em, auditLog);
    private final Product coffee = Product.builder().id(7).name("Cà phê").stockQuantity(5).build();

    @Test
    void combinesQuantitiesFromSeparateSizesAndCombosBeforeCheckingReservations() {
        when(em.find(Product.class, 7)).thenReturn(coffee);
        var combo = new Combo();
        combo.setId(12);
        var component = new ComboItem();
        component.setProduct(coffee);
        component.setQuantity(2);
        combo.setItems(List.of(component));
        when(em.find(Combo.class, 12)).thenReturn(combo);
        var held = mock(ProductRepository.ReservedStock.class);
        when(held.getProductId()).thenReturn(7);
        when(held.getUnits()).thenReturn(2L);
        when(repository.findReservedStock(java.util.Set.of(7), -1)).thenReturn(List.of(held));
        when(repository.findReservedStock(List.of(7), -1)).thenReturn(List.of(held));

        var menu = stock.availableProducts(List.of(coffee));
        assertEquals(1, stock.availableCombos(combo, menu));
        var error = assertThrows(IllegalStateException.class, () -> stock.requireAvailable(List.of(
                new ProductStockService.Line(7, null, 1),
                new ProductStockService.Line(7, null, 1),
                new ProductStockService.Line(null, 12, 1)), null));
        assertTrue(error.getMessage().contains("chỉ còn 3"));
        assertEquals(5, coffee.getStockQuantity());
    }

    @Test
    void consumingExactlyTheRemainingStockReachesZeroAndCannotUnderflow() {
        when(em.find(Product.class, 7)).thenReturn(coffee);
        var completed = List.of(new ProductStockService.Line(7, null, 5));
        stock.consume(completed, 24);
        assertEquals(0, coffee.getStockQuantity());
        assertThrows(IllegalStateException.class, () -> stock.consume(completed, 24));
        verify(auditLog).logProductStock("CONSUME_PRODUCT_STOCK", coffee,
                "đã trừ tồn kho “Cà phê” khi hoàn thành món của đơn #24", 5, 0);
        assertThrows(IllegalArgumentException.class,
                () -> stock.requireAvailable(List.of(new ProductStockService.Line(7, null, -1)), null));
        assertEquals(0, coffee.getStockQuantity());
    }

    @Test
    void settingStockCannotInvalidateExistingReservations() {
        var held = mock(ProductRepository.ReservedStock.class);
        when(held.getProductId()).thenReturn(7);
        when(held.getUnits()).thenReturn(2L);
        when(repository.findReservedStock(List.of(7), -1)).thenReturn(List.of(held));
        assertThrows(IllegalArgumentException.class, () -> stock.setStock(coffee, -1));
        assertThrows(IllegalStateException.class, () -> stock.setStock(coffee, 1));
        stock.setStock(coffee, 2);
        assertEquals(0, stock.availableProducts(List.of(coffee)).get(7));
    }

    @Test
    void eachComboReflectsChangesToItsSharedProductAndSelectedSize() {
        var size = danang_coffee_api.entity.ProductSize.builder().sizeName("M").isAvailable(true).build();
        coffee.setSizes(List.of(size));
        var first = Combo.builder().id(12).name("Combo đôi")
                .items(List.of(ComboItem.builder().product(coffee).sizeName("M").quantity(2).build())).build();
        var second = Combo.builder().id(13).name("Combo đơn")
                .items(List.of(ComboItem.builder().product(coffee).quantity(1).build())).build();
        when(em.find(Product.class, 7)).thenReturn(coffee);
        when(em.find(Combo.class, 12)).thenReturn(first);
        var combos = List.of(first, second);

        assertEquals(2, stock.availableCombos(first, stock.availableComboProducts(combos)));
        size.setIsAvailable(false);
        assertEquals(0, stock.availableCombos(first, stock.availableComboProducts(combos)));
        assertThrows(IllegalStateException.class, () -> stock.requireAvailable(
                List.of(new ProductStockService.Line(null, 12, 1)), null));

        size.setIsAvailable(true);
        stock.consume(List.of(new ProductStockService.Line(7, null, 3)), 24);
        assertEquals(1, stock.availableCombos(first, stock.availableComboProducts(combos)));
        stock.consume(List.of(new ProductStockService.Line(null, 12, 1)), 25);
        verify(auditLog).logProductStock("CONSUME_PRODUCT_STOCK", coffee,
                "đã trừ tồn kho “Cà phê” khi hoàn thành món của đơn #25", 2, 0);
        var available = stock.availableComboProducts(combos);
        assertEquals(0, stock.availableCombos(first, available));
        assertEquals(0, stock.availableCombos(second, available));
        assertEquals(0, coffee.getStockQuantity());
    }
}
