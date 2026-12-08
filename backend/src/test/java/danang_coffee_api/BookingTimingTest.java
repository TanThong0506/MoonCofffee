package danang_coffee_api;

import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.service.customer.BookingSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.time.LocalDateTime;
import java.util.List;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BookingTimingTest {
    private final LocalDateTime now = LocalDateTime.of(2026, 11, 25, 12, 0);
    @Mock BookingRepository bookings;
    @Mock OrderDetailItemRepository items;
    @Mock SimpMessagingTemplate socket;
    @InjectMocks BookingSupport support;

    @Test
    void exactlyFourHoursApartIsAllowed() {
        var earlier = Booking.builder().id(3).bookingTime(now.minusHours(4)).status(BookingStatus.APPROVED).build();
        when(bookings.findByTableIdAndStatusInAndBookingTimeBetweenOrderByBookingTimeAsc(
                eq(1), anyList(), eq(now.minusHours(4)), eq(now.plusHours(4)))).thenReturn(List.of(earlier));
        assertThat(support.isTableBookingConflict(1, now, null)).isFalse();
        earlier.setBookingTime(now.minusHours(4).plusSeconds(1));
        assertThat(support.isTableBookingConflict(1, now, null)).isTrue();
    }

    @Test
    void qrWarnsAtSixtyLocksAtThirtyAndRequestsRelocationAtFifteen() {
        var booking = Booking.builder().bookingTime(now.plusHours(1)).status(BookingStatus.APPROVED).build();
        when(bookings.findActiveBookingsForTable(1, now.minusMinutes(30), now.plusHours(1))).thenReturn(List.of(booking));
        assertThat(support.getTableOrderAvailability(1, now).getIsAvailable()).isTrue();
        assertThat(support.getTableOrderAvailability(1, now).getMessage()).isNotBlank();
        booking.setBookingTime(now.plusMinutes(30));
        assertThat(support.getTableOrderAvailability(1, now).getIsAvailable()).isFalse();
        assertThat(support.getTableOrderAvailability(1, now).isRelocationRequired()).isFalse();
        booking.setBookingTime(now.plusMinutes(15));
        assertThat(support.getTableOrderAvailability(1, now).isRelocationRequired()).isTrue();
    }

    @Test
    void confirmedCancellationRequestStillBlocksOrdersDuringTheHoldWindow() {
        var booking = Booking.builder().bookingTime(now.plusMinutes(20))
                .status(BookingStatus.CANCEL_REQUESTED).isLocked(true).build();
        when(bookings.findActiveBookingsForTable(1, now.minusMinutes(30), now.plusHours(1))).thenReturn(List.of(booking));
        var availability = support.getTableOrderAvailability(1, now);
        assertThat(availability.getIsAvailable()).isFalse();
        assertThat(availability.getMessage()).contains("bàn đã được đặt trước");
    }

    @Test
    void checkInAndPreparationOpenAtFifteen() {
        var order = new OrderDetail();
        order.setId(2);
        var table = new CoffeeTable();
        table.setId(1);
        table.setTableName("A1");
        var booking = Booking.builder().id(3).table(table).status(BookingStatus.APPROVED)
                .bookingTime(now.plusMinutes(15).plusSeconds(1)).orderDetail(order).build();
        assertThatThrownBy(() -> support.validateCheckInTime(booking, now)).isInstanceOf(IllegalStateException.class);
        assertThat(support.releasePreorder(booking, now)).isFalse();
        assertThat(BookingSupport.canPreparePreorder(booking)).isFalse();
        var item = OrderDetailItem.builder().status(OrderItemStatus.IN_CART).build();
        when(items.findByOrderDetail_Id(2)).thenReturn(List.of(item));
        booking.setBookingTime(now.plusMinutes(15));
        support.validateCheckInTime(booking, now);
        assertThat(support.releasePreorder(booking, now)).isTrue();
        assertThat(BookingSupport.canPreparePreorder(booking)).isTrue();
        assertThat(item.getStatus()).isEqualTo(OrderItemStatus.PENDING);
        assertThat(support.releasePreorder(booking, now)).isFalse();
        booking.setPreparationReleasedAt(null);
        booking.setStatus(BookingStatus.COMPLETED);
        assertThat(support.releasePreorder(booking, now)).isTrue();
    }
}
