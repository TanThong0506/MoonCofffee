package danang_coffee_api;

import danang_coffee_api.dto.request.public_api.CreateBookingRequest;
import danang_coffee_api.entity.Area;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.customer.BookingService;
import danang_coffee_api.service.customer.BookingSupport;
import danang_coffee_api.service.staff.StaffBookingService;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.BeforeEach;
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
import static org.mockito.ArgumentMatchers.startsWith;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BookingGroupTest {
    @Mock private BookingRepository bookings;
    @Mock private CoffeeTableRepository tables;
    @Mock private UserRepository users;
    @Mock private EntityManager entityManager;
    @Mock private BookingSupport support;
    @Mock private AuditLogService audit;
    @InjectMocks private BookingService service;
    @InjectMocks private StaffBookingService staff;

    private final Area area = Area.builder().id(1).build();
    private final CoffeeTable first = CoffeeTable.builder().id(4).area(area).capacity(6).tableName("Bàn 04").build();
    private final CoffeeTable second = CoffeeTable.builder().id(9).area(area).capacity(8).tableName("Bàn 09").build();

    @BeforeEach
    void prepare() {
        ReflectionTestUtils.setField(service, "entityManager", entityManager);
    }

    @Test
    void createsOneRequestWithTwoReservationsAndLocksTablesInOrder() {
        CreateBookingRequest request = request();
        when(users.findById(12L)).thenReturn(Optional.of(User.builder().id(12L).build()));
        when(bookings.save(any(Booking.class))).thenAnswer(call -> {
            Booking lead = call.getArgument(0);
            lead.setId(31);
            assertThat(lead.getTable()).isSameAs(first);
            assertThat(lead.getGroupSize()).isEqualTo(2);
            assertThat(lead.getNumberOfPeople()).isEqualTo(13);
            return lead;
        });
        doAnswer(call -> {
            Iterable<Booking> rows = call.getArgument(0);
            List<Booking> children = StreamSupport.stream(rows.spliterator(), false).toList();
            assertThat(children).singleElement().satisfies(child -> {
                assertThat(child.getTable()).isSameAs(second);
                assertThat(child.getGroupBooking().getId()).isEqualTo(31);
                assertThat(child.getStatus()).isEqualTo(BookingStatus.PENDING);
                assertThat(child.getOrderDetail()).isNull();
            });
            return children;
        }).when(bookings).saveAll(any());

        service.createBooking(12L, request);

        var steps = inOrder(entityManager, bookings);
        steps.verify(entityManager).refresh(first, LockModeType.PESSIMISTIC_WRITE);
        steps.verify(entityManager).refresh(second, LockModeType.PESSIMISTIC_WRITE);
        steps.verify(bookings).save(any(Booking.class));
        steps.verify(bookings).saveAll(any());
        verify(support).notifyStaff(eq("NEW_BOOKING"), startsWith("Có yêu cầu đặt bàn mới tại Bàn 04, Bàn 09"));
    }

    @Test
    void reservesNothingWhenOneOfTheTablesIsNoLongerAvailable() {
        CreateBookingRequest request = request();
        when(support.isTableBookingConflict(4, request.getBookingTime(), null)).thenReturn(false);
        when(support.isTableBookingConflict(9, request.getBookingTime(), null)).thenReturn(true);

        assertThatThrownBy(() -> service.createBooking(12L, request)).hasMessageContaining("Bàn 09");
        verifyNoInteractions(bookings, audit);
    }

    @Test
    void approvalChangesEveryTableUnderTheSameGroupCode() {
        ReflectionTestUtils.setField(staff, "entityManager", entityManager);
        LocalDateTime time = LocalDateTime.now().plusDays(1);
        Booking leader = Booking.builder().id(31).table(first).groupSize(2).bookingTime(time).build();
        Booking other = Booking.builder().id(32).table(second).groupBooking(leader).bookingTime(time).build();
        when(users.findByEmail("admin@example.test")).thenReturn(Optional.of(User.builder()
                .id(1L).role(new Role(1, "ADMIN")).isActive(true).build()));
        when(bookings.findById(32)).thenReturn(Optional.of(other));
        when(bookings.save(leader)).thenReturn(leader);
        when(support.groupMembers(other)).thenReturn(List.of(leader, other));
        when(support.groupLeader(leader)).thenReturn(leader);

        staff.approveBooking(32, () -> "admin@example.test", null);

        assertThat(leader.getStatus()).isEqualTo(BookingStatus.APPROVED);
        assertThat(other.getStatus()).isEqualTo(BookingStatus.APPROVED);
        verify(support).lockGroupTables(List.of(leader, other));
    }

    private CreateBookingRequest request() {
        when(tables.findById(4)).thenReturn(Optional.of(first));
        when(tables.findById(9)).thenReturn(Optional.of(second));
        var request = new CreateBookingRequest();
        request.setTableIds(List.of(9, 4));
        request.setBookingTime(LocalDateTime.now().plusDays(1));
        request.setNumberOfPeople(13);
        return request;
    }
}
