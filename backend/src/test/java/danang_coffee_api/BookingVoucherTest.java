package danang_coffee_api;

import danang_coffee_api.dto.request.public_api.CreateBookingRequest;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.DiscountType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.ProductSizeRepository;
import danang_coffee_api.repository.ToppingRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.customer.BookingService;
import danang_coffee_api.service.customer.BookingSupport;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BookingVoucherTest {

    @Mock private BookingRepository bookings;
    @Mock private CoffeeTableRepository tables;
    @Mock private UserRepository users;
    @Mock private ProductRepository products;
    @Mock private ProductSizeRepository sizes;
    @Mock private ToppingRepository toppings;
    @Mock private VoucherRepository vouchers;
    @Mock private OrderDetailRepository orders;
    @Mock private OrderDetailItemRepository items;
    @Mock private EntityManager entityManager;
    @Mock private BookingSupport bookingSupport;
    @Mock private PublicOrderSupport orderSupport;
    @Mock private danang_coffee_api.service.ProductStockService stock;
    @InjectMocks private BookingService service;

    @BeforeEach
    void prepareBooking() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        when(tables.findById(1)).thenReturn(Optional.of(CoffeeTable.builder().id(1).capacity(4).build()));
        when(users.findById(8L)).thenReturn(Optional.of(User.builder().id(8L).build()));
        when(orders.save(any(OrderDetail.class))).thenAnswer(call -> call.getArgument(0));
        when(entityManager.find(Combo.class, 4)).thenReturn(Combo.builder()
                .id(4).comboPrice(BigDecimal.valueOf(70_000)).allowVoucher(false).build());
    }

    @ParameterizedTest
    @CsvSource({"PERCENTAGE,10,3000,97000", "FIXED_AMOUNT,50000,30000,70000"})
    void discountCannotReduceThePriceOfAnExcludedCombo(DiscountType type, long value, String discount, String total) {
        stubDrink();
        when(bookings.save(any(Booking.class))).thenAnswer(call -> call.getArgument(0));
        Voucher voucher = voucher(type, value, 30_000);
        when(vouchers.findByCodeIgnoreCase("BOOK")).thenReturn(Optional.of(voucher));

        service.createBooking(8L, request(List.of(combo(), drink())));

        ArgumentCaptor<Booking> saved = ArgumentCaptor.forClass(Booking.class);
        verify(bookings).save(saved.capture());
        Booking booking = saved.getValue();
        assertThat(booking.getVoucher()).isSameAs(voucher);
        assertThat(booking.getTotalAmount()).isEqualByComparingTo("100000");
        assertThat(booking.getDiscountAmount()).isEqualByComparingTo(discount);
        assertThat(booking.getFinalAmount()).isEqualByComparingTo(total);
        assertThat(booking.getOrderDetail().getFinalAmount()).isEqualByComparingTo(total);
    }

    @Test
    void excludedComboDoesNotCountTowardVoucherMinimum() {
        stubDrink();
        when(vouchers.findByCodeIgnoreCase("BOOK"))
                .thenReturn(Optional.of(voucher(DiscountType.PERCENTAGE, 10, 40_000)));

        assertThatThrownBy(() -> service.createBooking(8L, request(List.of(combo(), drink()))))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("chưa đạt mức tối thiểu");
        verify(bookings, never()).save(any());
    }

    @Test
    void rejectsVoucherWhenCartContainsOnlyAnExcludedCombo() {
        assertThatThrownBy(() -> service.createBooking(8L, request(List.of(combo()))))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Không có món");
        verify(bookings, never()).save(any());
    }

    @Test
    void discountsBothSelectedProductsAndLeavesOtherLinesAtFullPrice() {
        stubDrink();
        when(products.findById(6)).thenReturn(Optional.of(Product.builder().id(6).price(BigDecimal.valueOf(40_000)).build()));
        when(products.findById(7)).thenReturn(Optional.of(Product.builder().id(7).price(BigDecimal.valueOf(60_000)).build()));
        when(bookings.save(any(Booking.class))).thenAnswer(call -> call.getArgument(0));
        Voucher scoped = voucher(DiscountType.PERCENTAGE, 10, 50_000);
        scoped.setVoucherScope(danang_coffee_api.enums.VoucherScope.SPECIFIC_PRODUCT);
        scoped.setProductIds(java.util.Set.of(5, 6));
        when(vouchers.findByCodeIgnoreCase("BOOK")).thenReturn(Optional.of(scoped));
        var secondProduct = drink();
        secondProduct.setProductId(6);
        var fullPriceProduct = drink();
        fullPriceProduct.setProductId(7);

        service.createBooking(8L, request(List.of(combo(), drink(), secondProduct, fullPriceProduct)));

        ArgumentCaptor<Booking> saved = ArgumentCaptor.forClass(Booking.class);
        verify(bookings).save(saved.capture());
        assertThat(saved.getValue().getDiscountAmount()).isEqualByComparingTo("7000");
        assertThat(saved.getValue().getFinalAmount()).isEqualByComparingTo("193000");
    }

    @ParameterizedTest
    @CsvSource({"false,true,true", "true,false,true", "true,true,false"})
    void rejectsToppingThatTheCatalogWouldNotOffer(boolean assigned, boolean visible, boolean available) {
        Topping topping = Topping.builder().id(9).name("Trân châu").price(BigDecimal.valueOf(5_000))
                .isVisible(visible).isAvailable(available).build();
        Product product = Product.builder().id(5).name("Cà phê").price(BigDecimal.valueOf(30_000)).build();
        if (assigned) product.addTopping(topping);
        when(products.findById(5)).thenReturn(Optional.of(product));
        when(toppings.findById(9)).thenReturn(Optional.of(topping));
        CreateBookingRequest.BookingToppingRequest extra = new CreateBookingRequest.BookingToppingRequest();
        extra.setToppingId(9);
        extra.setQuantity(1);
        var item = drink();
        item.setToppings(List.of(extra));

        assertThatThrownBy(() -> service.createBooking(8L, request(List.of(combo(), item))))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("Trân châu", "không còn khả dụng");
        verify(bookings, never()).save(any());
    }

    private void stubDrink() {
        when(products.findById(5)).thenReturn(Optional.of(Product.builder()
                .id(5).price(BigDecimal.valueOf(30_000)).build()));
        when(sizes.findByProduct_IdAndSizeNameIgnoreCase(5, "Tiêu chuẩn")).thenReturn(Optional.empty());
    }

    private Voucher voucher(DiscountType type, long value, long minimum) {
        return Voucher.builder().code("BOOK").discountType(type).discountValue(BigDecimal.valueOf(value))
                .minOrderAmount(BigDecimal.valueOf(minimum)).build();
    }

    private CreateBookingRequest request(List<CreateBookingRequest.BookingItemRequest> items) {
        CreateBookingRequest request = new CreateBookingRequest();
        request.setTableId(1);
        request.setBookingTime(LocalDateTime.now().plusDays(1));
        request.setPaymentMethod(PaymentMethod.PAYPAL);
        request.setVoucherCode("BOOK");
        request.setItems(items);
        return request;
    }

    private CreateBookingRequest.BookingItemRequest combo() {
        CreateBookingRequest.BookingItemRequest item = new CreateBookingRequest.BookingItemRequest();
        item.setComboId(4);
        return item;
    }

    private CreateBookingRequest.BookingItemRequest drink() {
        CreateBookingRequest.BookingItemRequest item = new CreateBookingRequest.BookingItemRequest();
        item.setProductId(5);
        return item;
    }
}
