package danang_coffee_api.service.staff.StaffAttendance;

import danang_coffee_api.dto.response.TableQRStatusResponse;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.OrderTableRepository;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.service.TableCallService;
import danang_coffee_api.service.customer.BookingSupport;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class WaiterTableTransferTest {
    @Mock private WaiterSupport support;
    @Mock private BookingSupport bookingSupport;
    @Mock private EntityManager entityManager;
    @Mock private OrderTableRepository orders;
    @Mock private BookingRepository bookings;
    @Mock private CoffeeTableRepository tables;
    @Mock private TableCallService tableCalls;
    @InjectMocks private WaiterTableService service;

    @Test
    void locksBothTablesInIdOrderAndRejectsAReservedDestinationBeforeMovingOrders() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        var from = new CoffeeTable();
        from.setId(2);
        from.setStatus(TableStatus.OCCUPIED);
        var to = new CoffeeTable();
        to.setId(1);
        to.setStatus(TableStatus.EMPTY);
        when(entityManager.find(CoffeeTable.class, 1, LockModeType.PESSIMISTIC_WRITE)).thenReturn(to);
        when(entityManager.find(CoffeeTable.class, 2, LockModeType.PESSIMISTIC_WRITE)).thenReturn(from);
        when(bookingSupport.getTableOrderAvailability(eq(1), any())).thenReturn(TableQRStatusResponse.builder()
                .isAvailable(false).message("Bàn này đã được đặt trước, vui lòng chọn bàn khác.").build());

        assertThatThrownBy(() -> service.transferTable(2, 1, 7L))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("đã được đặt trước");

        var steps = inOrder(entityManager, bookingSupport);
        steps.verify(entityManager).find(CoffeeTable.class, 1, LockModeType.PESSIMISTIC_WRITE);
        steps.verify(entityManager).find(CoffeeTable.class, 2, LockModeType.PESSIMISTIC_WRITE);
        steps.verify(bookingSupport).getTableOrderAvailability(eq(1), any());
        verifyNoInteractions(orders);
    }

    @Test
    void transfersTheBookingShortcutEvenWhenTheBookingHasNoPreorder() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
        var from = CoffeeTable.builder().id(1).tableName("A1").status(TableStatus.OCCUPIED).activeBookingId(23).build();
        var to = CoffeeTable.builder().id(2).tableName("A2").status(TableStatus.EMPTY).build();
        when(entityManager.find(CoffeeTable.class, 1, LockModeType.PESSIMISTIC_WRITE)).thenReturn(from);
        when(entityManager.find(CoffeeTable.class, 2, LockModeType.PESSIMISTIC_WRITE)).thenReturn(to);
        when(bookingSupport.getTableOrderAvailability(eq(2), any())).thenReturn(TableQRStatusResponse.builder().isAvailable(true).build());

        service.transferTable(1, 2, 7L);
        from.prePersist();
        to.prePersist();

        assertThat(from.getActiveBookingId()).isNull();
        assertThat(to.getActiveBookingId()).isEqualTo(23);
        verify(bookingSupport).notifyCustomerTableChange(23);
        to.setStatus(TableStatus.PAYMENT_REQUESTED);
        to.prePersist();
        assertThat(to.getActiveBookingId()).isEqualTo(23);
        to.setStatus(TableStatus.RESERVED);
        to.prePersist();
        assertThat(to.getActiveBookingId()).isNull();
    }
}
