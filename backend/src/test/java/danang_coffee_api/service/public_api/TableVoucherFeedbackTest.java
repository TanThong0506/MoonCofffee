package danang_coffee_api.service.public_api;

import danang_coffee_api.entity.Combo;
import danang_coffee_api.service.VoucherLineTotals;

import danang_coffee_api.controller.public_api.TableOrderController;
import danang_coffee_api.dto.response.customer.AvailableVoucherResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderTable;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.exception.GlobalExceptionHandler;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.VoucherRepository;
import jakarta.persistence.EntityManager;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.test.util.ReflectionTestUtils;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class TableVoucherFeedbackTest {
    private static final String TABLE_API = "/api/v1/public/orders/table/3";

    @Mock private CoffeeTableRepository tables;
    @Mock private OrderTableRepository orders;
    @Mock private VoucherRepository vouchers;
    @Mock private PublicOrderSupport orderSupport;
    @Mock private EntityManager entityManager;
    @InjectMocks private DineInOrderService dineIn;
    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        ReflectionTestUtils.setField(dineIn, "entityManager", entityManager);
        var service = new TableOrderService(orderSupport, null, dineIn, null);
        mvc = MockMvcBuilders.standaloneSetup(new TableOrderController(service, null))
                .setControllerAdvice(new GlobalExceptionHandler()).build();
    }

    @Test
    void explainsMinimumForTheCustomersAvailableOffers() throws Exception {
        var order = openOrder();
        when(orderSupport.calculateTotalsWithoutVoucher(order)).thenReturn(totals(45000, 45000));
        when(orderSupport.getEligibleVouchers(null, null)).thenReturn(List.of(
                AvailableVoucherResponse.builder().code("FIRST").minOrderAmount(BigDecimal.valueOf(80000)).build(),
                AvailableVoucherResponse.builder().code("SAVE").minOrderAmount(BigDecimal.valueOf(50000)).build()));

        mvc.perform(get(TABLE_API + "/available-vouchers"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty())
                .andExpect(jsonPath("$.message", containsString("50.000")));
    }

    @Test
    void explainsThatCombosInThisOrderCannotUseAnExtraDiscount() throws Exception {
        var order = openOrder();
        when(orderSupport.calculateTotalsWithoutVoucher(order)).thenReturn(totals(45000, 0));

        mvc.perform(get(TABLE_API + "/available-vouchers"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isEmpty())
                .andExpect(jsonPath("$.message", containsString("Combo trong đơn này")));
    }

    @Test
    void showsPendingPaymentInsteadOfAnEmptyVoucherList() throws Exception {
        when(tables.findById(3)).thenReturn(Optional.of(CoffeeTable.builder()
                .id(3).status(TableStatus.PAYMENT_REQUESTED).build()));

        mvc.perform(get(TABLE_API + "/available-vouchers"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("đang yêu cầu thanh toán")));
        verifyNoInteractions(orders);
    }

    @Test
    void reportsExpiredCodeAsABusinessErrorWhenApplying() throws Exception {
        openOrder();
        var expired = new Voucher();
        expired.setEndDate(LocalDateTime.now().minusMinutes(1));
        when(vouchers.findByCodeIgnoreCase("SAVE")).thenReturn(Optional.of(expired));
        doThrow(new IllegalArgumentException("Mã ưu đãi này đã hết hạn."))
                .when(orderSupport).requireVoucherSlot(expired, null);

        mvc.perform(post(TABLE_API + "/voucher").param("voucherCode", "SAVE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("đã hết hạn")));
    }

    private OrderTable openOrder() {
        LocalDateTime sessionStart = LocalDateTime.now().minusMinutes(5);
        var table = CoffeeTable.builder().id(3).status(TableStatus.OCCUPIED).sessionStartTime(sessionStart).build();
        var order = OrderTable.builder().id(30).table(table).startTime(sessionStart).build();
        when(tables.findById(3)).thenReturn(Optional.of(table));
        when(orders.findFirstByTableIdOrderByIdDesc(3)).thenReturn(Optional.of(order));
        return order;
    }

    private static VoucherLineTotals totals(long original, long eligible) {
        var totals = new VoucherLineTotals();
        totals.add(null, null, BigDecimal.valueOf(eligible));
        totals.add(null, Combo.builder().allowVoucher(false).build(), BigDecimal.valueOf(original - eligible));
        return totals;
    }
}
