package danang_coffee_api.service;

import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.VoucherScope;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Map;
import java.util.Set;

public final class VoucherLineTotals {
    private BigDecimal total = BigDecimal.ZERO;
    private BigDecimal generalEligible = BigDecimal.ZERO;
    private final Map<Integer, BigDecimal> products = new HashMap<>();

    public void add(Product product, Combo combo, BigDecimal amount) {
        total = total.add(amount);
        if (Voucher.appliesTo(null, product, combo)) generalEligible = generalEligible.add(amount);
        if (combo == null && product != null) products.merge(product.getId(), amount, BigDecimal::add);
    }

    public BigDecimal total() {
        return total;
    }

    public BigDecimal eligible(Voucher voucher) {
        return voucher != null && voucher.getVoucherScope() == VoucherScope.SPECIFIC_PRODUCT
                ? eligibleProducts(voucher.getProductIds()) : generalEligible;
    }

    public BigDecimal eligibleProducts(Set<Integer> productIds) {
        return productIds == null ? BigDecimal.ZERO : productIds.stream()
                .map(id -> products.getOrDefault(id, BigDecimal.ZERO)).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
