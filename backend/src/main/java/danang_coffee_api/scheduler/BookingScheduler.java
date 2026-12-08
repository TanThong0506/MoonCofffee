package danang_coffee_api.scheduler;

import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.service.customer.BookingSupport;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Slf4j
@Component
@RequiredArgsConstructor
public class BookingScheduler {

    private final BookingRepository bookingRepository;
    private final BookingSupport bookingSupport;

    @Scheduled(fixedDelay = 15000)
    @Transactional
    public void processUpcomingBookings() {
        LocalDateTime now = LocalDateTime.now();
        for (Integer id : bookingRepository.findPreordersDueForPreparation(
                now.minusMinutes(BookingSupport.HOLD_AFTER_MINUTES), now.plusMinutes(BookingSupport.PREPARATION_MINUTES))) {
            bookingRepository.findByIdForUpdate(id).ifPresent(booking -> bookingSupport.releasePreorder(booking, now));
        }
    }
}
