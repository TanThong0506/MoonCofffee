package danang_coffee_api;

import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.User;
import danang_coffee_api.service.customer.BookingSupport;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.Map;
import java.time.LocalDateTime;

import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verifyNoMoreInteractions;

@ExtendWith(MockitoExtension.class)
class BookingCalendarNotificationsTest {
    @Mock private SimpMessagingTemplate messaging;
    @InjectMocks private BookingSupport bookingSupport;

    @Test
    void newBookingReachesTheCalendarAndStaffAfterCommit() {
        TransactionSynchronizationManager.initSynchronization();
        try {
            bookingSupport.notifyStaff(Map.of("type", "NEW_BOOKING", "bookingId", 23, "message", "Lịch đặt mới"));
            verifyNoInteractions(messaging);

            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);

            verify(messaging).convertAndSend(eq("/topic/bookings"), argThat((Object value) ->
                    value instanceof Map<?, ?> event && Integer.valueOf(23).equals(event.get("bookingId"))
                            && Boolean.TRUE.equals(event.get("bookingCalendarEvent"))));
            verify(messaging).convertAndSend(eq("/topic/waiters"), argThat((Object value) -> value instanceof Map<?, ?>));
            verify(messaging).convertAndSend(eq("/topic/cashiers"), argThat((Object value) -> value instanceof Map<?, ?>));
            verify(messaging).convertAndSend("/topic/booking-availability", Map.of("type", "BOOKING_CHANGED"));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void paymentReviewUsesStaffAndPersonalTopicsAfterCommit() {
        var booking = Booking.builder().id(23)
                .customer(User.builder().id(7L).build())
                .table(CoffeeTable.builder().id(12).tableName("Bàn 12").build())
                .build();
        TransactionSynchronizationManager.initSynchronization();
        try {
            bookingSupport.notifyBookingStatus(booking, "BOOKING_PAYMENT_REVIEW", "Bàn 12 đã có lịch khác.");
            verifyNoInteractions(messaging);
            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);

            verify(messaging).convertAndSend(eq("/topic/bookings"), argThat((Object value) ->
                    value instanceof Map<?, ?> event && "BOOKING_PAYMENT_REVIEW".equals(event.get("type"))
                            && Integer.valueOf(12).equals(event.get("tableId"))
                            && "Bàn 12 đã có lịch khác.".equals(event.get("message"))));
            verify(messaging).convertAndSend(eq("/topic/user/7"), argThat((Object value) ->
                    value instanceof Map<?, ?> event && String.valueOf(event.get("message")).contains("đối soát")));
            verify(messaging).convertAndSend("/topic/booking-availability", Map.of("type", "BOOKING_CHANGED"));
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void statusChangeRefreshesTheCalendarWithoutAToastMessage() {
        bookingSupport.notifyBookingCalendar();

        verify(messaging).convertAndSend("/topic/bookings", Map.of("type", "BOOKING_CHANGED"));
        verify(messaging).convertAndSend("/topic/booking-availability", Map.of("type", "BOOKING_CHANGED"));
        verifyNoMoreInteractions(messaging);
    }

    @Test
    void reminderReachesOnlyTheCustomerAfterCommit() {
        var booking = Booking.builder().id(23)
                .customer(User.builder().id(7L).build())
                .table(CoffeeTable.builder().tableName("Bàn 01").build())
                .bookingTime(LocalDateTime.of(2026, 11, 30, 19, 0)).build();
        TransactionSynchronizationManager.initSynchronization();
        try {
            bookingSupport.notifyBookingReminder(booking);
            verifyNoInteractions(messaging);

            TransactionSynchronizationManager.getSynchronizations().forEach(TransactionSynchronization::afterCommit);
            verify(messaging).convertAndSend(eq("/topic/user/7"), argThat((Object value) ->
                    value instanceof Map<?, ?> event && "BOOKING_REMINDER".equals(event.get("type"))
                            && Integer.valueOf(23).equals(event.get("bookingId"))
                            && String.valueOf(event.get("message")).contains("19:00 tại Bàn 01")));
            verifyNoMoreInteractions(messaging);
        } finally {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }
}
