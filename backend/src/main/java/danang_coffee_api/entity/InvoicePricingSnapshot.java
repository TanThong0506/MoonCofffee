package danang_coffee_api.entity;

import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.VoucherScope;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;

public record InvoicePricingSnapshot(
        String voucherCode,
        VoucherScope voucherScope,
        List<String> voucherRanks,
        String paypalRequestedBy,
        BigDecimal comboSavings,
        List<Line> lines
) {
    public record Line(Integer itemId, BigDecimal originalUnitPrice, BigDecimal comboSaving, BigDecimal voucherDiscount) {}

    public static InvoicePricingSnapshot capture(OrderDetail order, List<OrderDetailItem> items, User paypalRequester) {
        Voucher voucher = order.getVoucher();
        boolean productVoucher = voucher != null && voucher.getVoucherScope() == VoucherScope.SPECIFIC_PRODUCT;
        List<OrderDetailItem> billed = items.stream()
                .filter(item -> item.getStatus() != OrderItemStatus.CANCELLED && item.getStatus() != OrderItemStatus.IN_CART)
                .sorted(Comparator.comparing(OrderDetailItem::getId, Comparator.nullsLast(Comparator.naturalOrder())))
                .toList();
        BigDecimal orderSubtotal = amount(order.getTotalAmount());
        BigDecimal orderDiscount = orderSubtotal.subtract(amount(order.getFinalAmount())).max(BigDecimal.ZERO);
        BigDecimal eligibleTotal = BigDecimal.ZERO;

        if (productVoucher && orderDiscount.signum() > 0) {
            BigDecimal restoredSubtotal = billed.stream().map(InvoicePricingSnapshot::lineSubtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (restoredSubtotal.compareTo(orderSubtotal) == 0) {
                eligibleTotal = billed.stream().filter(item -> Voucher.appliesTo(voucher, item.getProduct(), item.getCombo()))
                        .map(InvoicePricingSnapshot::lineSubtotal).reduce(BigDecimal.ZERO, BigDecimal::add);
            }
        }

        boolean allocateVoucher = eligibleTotal.signum() > 0 && orderDiscount.compareTo(eligibleTotal) <= 0;
        BigDecimal comboSavings = BigDecimal.ZERO;
        BigDecimal eligibleSoFar = BigDecimal.ZERO;
        BigDecimal discountAllocated = BigDecimal.ZERO;
        List<Line> lines = new ArrayList<>();
        for (OrderDetailItem item : billed) {
            BigDecimal originalUnitPrice = item.getCombo() == null ? null : item.getCombo().getOriginalPrice();
            BigDecimal comboSaving = originalUnitPrice == null ? BigDecimal.ZERO
                    : originalUnitPrice.subtract(amount(item.getPrice())).max(BigDecimal.ZERO).multiply(quantity(item.getQuantity()));
            BigDecimal lineDiscount = BigDecimal.ZERO;
            if (allocateVoucher && Voucher.appliesTo(voucher, item.getProduct(), item.getCombo())) {
                eligibleSoFar = eligibleSoFar.add(lineSubtotal(item));
                BigDecimal cumulativeDiscount = orderDiscount.multiply(eligibleSoFar).divide(eligibleTotal, 2, RoundingMode.HALF_UP);
                lineDiscount = cumulativeDiscount.subtract(discountAllocated);
                discountAllocated = cumulativeDiscount;
            }
            comboSavings = comboSavings.add(comboSaving);
            if (originalUnitPrice != null || lineDiscount.signum() > 0) {
                lines.add(new Line(item.getId(), originalUnitPrice, comboSaving, lineDiscount));
            }
        }
        return new InvoicePricingSnapshot(voucher == null ? null : voucher.getCode(),
                voucher == null ? null : voucher.getVoucherScope(),
                voucher == null ? List.of() : voucher.applicableRanks().stream().sorted().toList(),
                paypalRequester == null ? null : paypalRequester.getFullName(),
                comboSavings, List.copyOf(lines));
    }

    private static BigDecimal lineSubtotal(OrderDetailItem item) {
        BigDecimal toppings = item.getToppings() == null ? BigDecimal.ZERO : item.getToppings().stream()
                .map(topping -> amount(topping.getPrice()).multiply(quantity(topping.getQuantity())))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        return amount(item.getPrice()).add(toppings).multiply(quantity(item.getQuantity()));
    }

    private static BigDecimal amount(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private static BigDecimal quantity(Integer value) {
        return BigDecimal.valueOf(value != null ? value : 1);
    }
}
