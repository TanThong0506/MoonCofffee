package danang_coffee_api.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.InvoicePricingSnapshot;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderDetailItemTopping;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.User;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.VoucherScope;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class InvoicePricingSnapshotTest {
    @Test
    void recordsComboSavingsAndAllocatesTheExactProductVoucherDiscount() throws Exception {
        Voucher voucher = Voucher.builder().code("GOLD-MENU").voucherScope(VoucherScope.SPECIFIC_PRODUCT)
                .productIds(Set.of(101, 102)).targetRanks(Set.of("GOLD", "VIP")).build();
        OrderDetail order = OrderDetail.builder().voucher(voucher).totalAmount(money("215000")).finalAmount(money("181666.67")).build();
        OrderDetailItem first = OrderDetailItem.builder().id(1).product(product(101)).quantity(2).price(money("40000"))
                .toppings(List.of(OrderDetailItemTopping.builder().price(money("5000")).quantity(2).build())).build();
        OrderDetailItem second = OrderDetailItem.builder().id(2).product(product(102)).quantity(1).price(money("50000")).build();
        Combo combo = new Combo();
        combo.setOriginalPrice(money("100000"));
        OrderDetailItem comboItem = OrderDetailItem.builder().id(3).combo(combo).quantity(1).price(money("65000")).build();
        OrderDetailItem cancelled = OrderDetailItem.builder().id(4).product(product(101)).quantity(1).price(money("50000"))
                .status(OrderItemStatus.CANCELLED).build();

        var snapshot = InvoicePricingSnapshot.capture(order, List.of(cancelled, comboItem, second, first),
                User.builder().fullName("Người tạo QR").build());
        voucher.setCode("NEW-CODE");
        combo.setOriginalPrice(money("190000"));

        assertThat(snapshot.voucherCode()).isEqualTo("GOLD-MENU");
        assertThat(snapshot.voucherRanks()).containsExactly("GOLD", "VIP");
        assertThat(snapshot.paypalRequestedBy()).isEqualTo("Người tạo QR");
        assertThat(snapshot.comboSavings()).isEqualByComparingTo("35000");
        assertThat(snapshot.lines()).extracting(InvoicePricingSnapshot.Line::itemId).containsExactly(1, 2, 3);
        assertThat(snapshot.lines().getFirst().voucherDiscount()).isEqualByComparingTo("22222.22");
        assertThat(snapshot.lines().get(1).voucherDiscount()).isEqualByComparingTo("11111.11");
        assertThat(snapshot.lines().getLast().originalUnitPrice()).isEqualByComparingTo("100000");
        assertThat(snapshot.lines().stream().map(InvoicePricingSnapshot.Line::voucherDiscount).reduce(BigDecimal.ZERO, BigDecimal::add))
                .isEqualByComparingTo("33333.33");

        var mapper = new ObjectMapper();
        assertThat(mapper.readValue(mapper.writeValueAsBytes(snapshot), InvoicePricingSnapshot.class)).isEqualTo(snapshot);
    }

    @Test
    void billVoucherIsNotRepeatedOnIndividualItemsAndUnreconciledTotalsAreNotAllocated() {
        var voucher = Voucher.builder().code("BILL").voucherScope(VoucherScope.ALL_BILL).build();
        var item = OrderDetailItem.builder().id(1).product(product(101)).quantity(1).price(money("60000")).build();
        var order = OrderDetail.builder().voucher(voucher).totalAmount(money("60000")).finalAmount(money("50000")).build();
        assertThat(InvoicePricingSnapshot.capture(order, List.of(item), null).lines()).isEmpty();

        voucher.setVoucherScope(VoucherScope.SPECIFIC_PRODUCT);
        voucher.setProductIds(Set.of(101));
        order.setTotalAmount(money("65000"));
        var snapshot = InvoicePricingSnapshot.capture(order, List.of(item), null);
        assertThat(snapshot.voucherScope()).isEqualTo(VoucherScope.SPECIFIC_PRODUCT);
        assertThat(snapshot.lines()).isEmpty();
    }

    private static Product product(int id) {
        Product product = new Product();
        product.setId(id);
        return product;
    }

    private static BigDecimal money(String value) {
        return new BigDecimal(value);
    }
}
