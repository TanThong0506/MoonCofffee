package danang_coffee_api;

import danang_coffee_api.controller.public_api.PayPalController;
import danang_coffee_api.dto.response.staff.CashierBookingResponse;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.customer.BookingSupport;
import danang_coffee_api.service.public_api.PayPalService;
import danang_coffee_api.service.staff.StaffBookingService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletResponse;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BookingPayPalFlowTest {
    private static final LocalDateTime BOOKING_TIME = LocalDateTime.of(2027, 1, 1, 10, 0);
    private static final String BOOKING_URL = "http://localhost:5173/booking";

    @Mock private BookingRepository bookings;
    @Mock private UserRepository users;
    @Mock private PayPalService payPal;
    @Mock private danang_coffee_api.service.ProductStockService stock;
    @InjectMocks private StaffBookingService staffBookings;
    @InjectMocks private BookingSupport bookingSupport;
    @InjectMocks private PayPalController payPalController;

    @Test
    void approvalQueueOnlyShowsCashRequests() {
        authenticateAdmin();
        Booking cash = booking(1, PaymentMethod.CASH);
        Booking draft = booking(2, PaymentMethod.PAYPAL);
        when(bookings.findAll()).thenReturn(List.of(cash, draft));

        assertThat(staffBookings.getAllBookings(null, 10L, "PENDING", null, null, null))
                .extracting(CashierBookingResponse::getId)
                .containsExactly(1);
    }

    @Test
    void staffCannotApproveAnUnpaidPayPalDraftDirectly() {
        authenticateAdmin();
        Booking draft = booking(2, PaymentMethod.PAYPAL);
        when(bookings.findById(2)).thenReturn(Optional.of(draft));

        assertThatThrownBy(() -> staffBookings.approveBooking(2, null, 10L))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(draft.getStatus()).isEqualTo(BookingStatus.PENDING);
        verify(bookings, never()).save(draft);
    }

    @Test
    void paypalDraftWithAnActiveCheckoutDoesNotBlockTable() {
        Booking draft = booking(2, PaymentMethod.PAYPAL);
        OrderDetail order = new OrderDetail();
        order.setPaymentStatus(PaymentStatus.UNPAID);
        order.setPaypalOrderId("checkout-2");
        draft.setOrderDetail(order);
        when(bookings.findByTableIdAndStatusInAndBookingTimeBetweenOrderByBookingTimeAsc(
                eq(7), anyList(), any(), any())).thenReturn(List.of(draft));

        assertThat(bookingSupport.isTableBookingConflict(7, BOOKING_TIME, null)).isFalse();

        order.setPaymentStatus(PaymentStatus.PAID);
        draft.setStatus(BookingStatus.APPROVED);
        assertThat(bookingSupport.isTableBookingConflict(7, BOOKING_TIME, null)).isTrue();
    }

    @Test
    void returningFromCancelledCheckoutKeepsTheSameBookingForRetry() throws Exception {
        when(payPal.findBookingIdByOrderId(12)).thenReturn(2);
        MockHttpServletResponse response = new MockHttpServletResponse();

        payPalController.paymentCancel(12, "checkout-2", BOOKING_URL, response);

        assertThat(response.getRedirectedUrl()).isEqualTo(BOOKING_URL + "?paypalStatus=cancelled&orderId=12&bookingId=2");
        verify(payPal, never()).cancelCheckout(eq(12), anyString());
    }

    @Test
    void cancellingAtPayPalUsesTheReturnedCheckoutToken() throws Exception {
        when(payPal.findBookingIdByOrderId(77)).thenReturn(null);
        when(payPal.getFrontendUrl()).thenReturn("https://coffee.example.test");
        MockHttpServletResponse response = new MockHttpServletResponse();

        payPalController.paymentCancel(77, "checkout-77", null, response);

        verify(payPal).cancelCheckout(77, "checkout-77");
        assertThat(response.getRedirectedUrl())
                .isEqualTo("https://coffee.example.test/payment-result?status=cancelled&orderId=77");
    }

    @Test
    void failedCaptureReturnsToRetryWithoutCancellingBooking() throws Exception {
        when(payPal.findBookingIdByOrderId(12)).thenReturn(2);
        String bookingUrl = "https://coffee.example.test/booking";
        when(payPal.getFrontendUrl()).thenReturn("https://coffee.example.test:443");
        when(payPal.captureOrder("checkout-2", 12)).thenReturn(false);
        MockHttpServletResponse response = new MockHttpServletResponse();

        payPalController.paymentSuccess("checkout-2", 12, bookingUrl, response);

        assertThat(response.getRedirectedUrl()).isEqualTo(bookingUrl + "?paypalStatus=failed&orderId=12&bookingId=2");
        verify(payPal, never()).cancelCheckout(eq(12), anyString());
    }

    private void authenticateAdmin() {
        User admin = new User();
        admin.setRole(new Role(1, "ADMIN"));
        when(users.findById(10L)).thenReturn(Optional.of(admin));
    }

    private Booking booking(int id, PaymentMethod method) {
        return Booking.builder().id(id).bookingTime(BOOKING_TIME)
                .status(BookingStatus.PENDING).paymentMethod(method).build();
    }
}
