package danang_coffee_api.service.admin;

import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.repository.CashVoucherRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailItemRepository.DailyProductSale;
import danang_coffee_api.repository.OrderDetailItemToppingRepository;
import danang_coffee_api.repository.OrderDetailItemToppingRepository.DailyToppingProjection;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.service.AuditLogService;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AdminSalesStatisticsTest {
    private final OrderDetailRepository orders = mock(OrderDetailRepository.class);
    private final OrderDetailItemRepository items = mock(OrderDetailItemRepository.class);
    private final OrderDetailItemToppingRepository toppings = mock(OrderDetailItemToppingRepository.class);
    private final AdminInvoiceStatisticService service = new AdminInvoiceStatisticService(orders, items, toppings,
            mock(CashVoucherRepository.class), mock(AuditLogService.class));

    @Test
    void chartsAndRankingsSharePaidDayProductComboAndToppingTotals() {
        LocalDate first = LocalDate.of(2026, 11, 30);
        LocalDate second = first.plusDays(1);
        var start = first.atStartOfDay();
        var end = second.atTime(LocalTime.MAX);
        when(orders.findPaidOrdersBetweenAsc(start, end)).thenReturn(List.of(OrderDetail.builder()
                .startTime(first.minusDays(1).atTime(23, 55)).paymentTime(first.atTime(0, 2))
                .finalAmount(BigDecimal.valueOf(124000)).build()));
        var coffee = sale(first, 1, null, "Cà phê", 2, 70000);
        var combo = sale(first, null, 8, "Combo · Sáng", 1, 40000);
        var nextCoffee = sale(second, 1, null, "Cà phê", 1, 35000);
        when(items.getDailyProductSales(start, end)).thenReturn(List.of(coffee, combo, nextCoffee));
        var topping = mock(DailyToppingProjection.class);
        when(topping.getSaleDate()).thenReturn(first.toString());
        when(topping.getToppingId()).thenReturn(3);
        when(topping.getToppingName()).thenReturn("Trân châu");
        when(topping.getTotalQuantity()).thenReturn(4L);
        when(topping.getTotalRevenue()).thenReturn(BigDecimal.valueOf(20000));
        when(toppings.getDailyToppingSales(start, end)).thenReturn(List.of(topping));

        var chart = service.getRevenueChartData(first, second);
        assertThat(chart).hasSize(2);
        assertThat(chart.get(0).getTotalRevenue()).isEqualByComparingTo("124000");
        assertThat(chart.get(0).getDrinksSold()).extracting(row -> row.getTotalQuantity()).containsExactly(2L, 1L);
        assertThat(chart.get(0).getDrinksSold()).extracting(row -> row.getProductId()).containsExactly(1, null);
        assertThat(chart.get(0).getDrinksSold()).extracting(row -> row.getComboId()).containsExactly(null, 8);
        assertThat(chart.get(0).getToppingsSold()).extracting(row -> row.getTotalQuantity()).containsExactly(4L);
        assertThat(chart.get(0).getToppingsSold()).extracting(row -> row.getToppingId()).containsExactly(3);
        assertThat(chart.get(1).getTotalRevenue()).isZero();
        assertThat(service.getTopSellingProductsByDate(first, second).get(0).getTotalQuantity()).isEqualTo(3L);
        assertThat(service.getTopSellingToppingsByDate(first, second).get(0).getTotalRevenue()).isEqualByComparingTo("20000");
        assertThat(chart.get(0).getToppingsSold().get(0).getTotalQuantity()).isEqualTo(4L);
    }

    private static DailyProductSale sale(LocalDate date, Integer productId, Integer comboId, String name,
                                         long quantity, long revenue) {
        var sale = mock(DailyProductSale.class);
        when(sale.getSaleDate()).thenReturn(date.toString());
        when(sale.getProductId()).thenReturn(productId);
        when(sale.getComboId()).thenReturn(comboId);
        when(sale.getProductName()).thenReturn(name);
        when(sale.getTotalQuantity()).thenReturn(quantity);
        when(sale.getTotalRevenue()).thenReturn(BigDecimal.valueOf(revenue));
        return sale;
    }
}
