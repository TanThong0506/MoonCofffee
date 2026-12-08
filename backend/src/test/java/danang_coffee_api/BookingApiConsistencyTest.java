package danang_coffee_api;

import danang_coffee_api.controller.customer.CustomerBookingController;
import danang_coffee_api.controller.public_api.PublicToppingController;
import danang_coffee_api.controller.staff.StaffBookingController;
import danang_coffee_api.controller.staff.waiter.WaiterBookingController;
import danang_coffee_api.dto.request.admin.PermissionAssignRequest;
import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.dto.response.customer.CustomerCheckedInTable;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.Permission;
import danang_coffee_api.entity.Role;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.exception.GlobalExceptionHandler;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.AttendanceRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailItemToppingRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.PermissionRepository;
import danang_coffee_api.repository.ToppingRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.customer.BookingService;
import danang_coffee_api.service.customer.BookingSupport;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.admin.AdminPermissionService;
import danang_coffee_api.service.staff.StaffAttendance.WaiterService;
import danang_coffee_api.service.staff.StaffBookingService;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.aop.framework.ProxyFactory;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authorization.method.AuthorizationManagerBeforeMethodInterceptor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.method.annotation.AuthenticationPrincipalArgumentResolver;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.security.Principal;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class BookingApiConsistencyTest {
    @Mock private ToppingRepository toppings;
    @Mock private BookingService bookingService;
    @Mock private BookingRepository bookings;
    @Mock private OrderDetailRepository orders;
    @Mock private OrderDetailItemRepository items;
    @Mock private OrderDetailItemToppingRepository itemToppings;
    @Mock private EntityManager entityManager;
    @Mock private UserRepository users;
    @Mock private AttendanceRepository attendance;
    @Mock private WaiterService waiterService;
    @Mock private BookingSupport staffBookingSupport;
    @Mock private AuditLogService auditLog;
    @Mock private PermissionRepository permissions;
    @Mock private danang_coffee_api.service.ProductStockService stock;
    @InjectMocks private AdminPermissionService adminPermissions;
    @InjectMocks private StaffBookingService staffBookingService;
    @InjectMocks private BookingSupport bookingSupport;

    @Test
    void upcomingBookingsUsesAuthenticatedWaiterAndReturnsTheSchedule() throws Exception {
        User waiter = new User();
        waiter.setId(7L);
        when(users.findByEmail("waiter@example.test")).thenReturn(Optional.of(waiter));
        when(waiterService.getTodayAndUpcomingBookings(7L)).thenReturn(
                List.of(TableMapResponse.BookingSummaryResponse.builder().bookingId(12).build()));

        MockMvcBuilders.standaloneSetup(new WaiterBookingController(waiterService, users)).build()
                .perform(get("/api/v1/staff/waiter/bookings/upcoming")
                        .param("waiterId", "900").principal(() -> "waiter@example.test"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].bookingId").value(12));
    }

    @Test
    void checkedInTablesUseTheAuthenticatedCustomerAndKeepMultipleBookings() throws Exception {
        User customer = User.builder().id(6L).build();
        when(bookingService.getCheckedInTables(6L)).thenReturn(List.of(
                new CustomerCheckedInTable(21, 4, "Bàn 04", "Sân vườn"),
                new CustomerCheckedInTable(22, 5, "Bàn 05", "Trong nhà")));
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(customer, null));
        try {
            MockMvcBuilders.standaloneSetup(new CustomerBookingController(bookingService))
                    .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                    .build().perform(get("/api/v1/customer/bookings/active-tables").param("customerId", "900"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].bookingId").value(21))
                    .andExpect(jsonPath("$[0].tableId").value(4))
                    .andExpect(jsonPath("$[1].bookingId").value(22))
                    .andExpect(jsonPath("$[1].tableId").value(5));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void cashierCanReadBookingsBeforeShiftButCannotApproveThem() {
        Role role = new Role();
        role.setRoleName("CASHIER");
        User cashier = new User();
        cashier.setId(4L);
        cashier.setRole(role);
        cashier.setIsActive(true);
        Principal principal = () -> "cashier@example.test";
        when(users.findByEmail(principal.getName())).thenReturn(Optional.of(cashier));
        when(bookings.findAll()).thenReturn(List.of());

        assertTrue(staffBookingService.getAllBookings(principal, null, null, null, null, null).isEmpty());
        verifyNoInteractions(attendance);

        assertThrows(RuntimeException.class, () -> staffBookingService.approveBooking(12, principal, null));
    }

    @ParameterizedTest
    @ValueSource(strings = {"MANAGER", "OWNER"})
    void managementRequiresBookingApprovalPermissionAndCanReviewEitherWay(String roleName) {
        User reviewer = User.builder()
                .id(5L).role(new Role(null, roleName)).isActive(true).build();
        Principal principal = () -> "reviewer@example.test";
        when(users.findByEmail(principal.getName())).thenReturn(Optional.of(reviewer));
        ReflectionTestUtils.setField(staffBookingService, "entityManager", entityManager);
        ProxyFactory proxy = new ProxyFactory(new StaffBookingController(staffBookingService));
        proxy.setProxyTargetClass(true);
        proxy.addAdvisor(AuthorizationManagerBeforeMethodInterceptor.preAuthorize());
        StaffBookingController controller = (StaffBookingController) proxy.getProxy();

        try {
            SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(
                    reviewer, null, reviewer.getAuthorities().stream().toList()));
            assertThrows(AccessDeniedException.class, () -> controller.approveBooking(1, null, principal));
            assertThrows(AccessDeniedException.class, () -> controller.rejectBooking(2, "Hết chỗ", null, null, principal));
            assertThrows(AccessDeniedException.class, () -> staffBookingService.approveBooking(1, principal, null));
            assertThrows(AccessDeniedException.class, () -> staffBookingService.rejectBooking(2, "Hết chỗ", principal, null));
            verifyNoInteractions(bookings);

            reviewer.getPermissions().add(Permission.builder().permissionCode("BOOKING_APPROVE").build());
            SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(
                    reviewer, null, reviewer.getAuthorities().stream().toList()));
            Booking approved = Booking.builder().id(1).status(BookingStatus.PENDING).paymentMethod(PaymentMethod.CASH).build();
            Booking rejected = Booking.builder().id(2).status(BookingStatus.PENDING).paymentMethod(PaymentMethod.CASH).build();
            when(bookings.findById(1)).thenReturn(Optional.of(approved));
            when(bookings.findById(2)).thenReturn(Optional.of(rejected));
            when(bookings.save(any(Booking.class))).thenAnswer(call -> call.getArgument(0));

            assertEquals(200, controller.approveBooking(1, null, principal).getStatusCode().value());
            assertEquals(200, controller.rejectBooking(2, null, Map.of("reason", "Hết chỗ"), null, principal).getStatusCode().value());
            assertEquals(BookingStatus.APPROVED, approved.getStatus());
            assertEquals(BookingStatus.REJECTED, rejected.getStatus());
            assertEquals("Hết chỗ", rejected.getCancelReason());
            assertEquals(400, controller.rejectBooking(1, "Hết chỗ", null, null, principal).getStatusCode().value());
            assertEquals(BookingStatus.APPROVED, approved.getStatus());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void onlyAdminCanChangeAnExistingManagersBookingApprovalPermission() {
        Permission approval = Permission.builder().id(33L).permissionCode("BOOKING_APPROVE").build();
        User manager = User.builder().id(5L).role(new Role(null, "MANAGER")).build();
        User owner = User.builder().role(new Role(null, "OWNER")).build();
        User admin = User.builder().role(new Role(null, "ADMIN")).build();
        PermissionAssignRequest grant = new PermissionAssignRequest();
        grant.setPermissionIds(List.of(approval.getId()));
        PermissionAssignRequest revoke = new PermissionAssignRequest();
        revoke.setPermissionIds(List.of());
        when(users.findById(manager.getId())).thenReturn(Optional.of(manager));
        when(permissions.findByPermissionCodeIgnoreCase("BOOKING_APPROVE")).thenReturn(Optional.of(approval));
        when(permissions.findAllById(any())).thenReturn(List.of(approval));

        try {
            SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(owner, null, "ROLE_OWNER"));
            assertTrue(adminPermissions.updateUserPermissions(manager.getId(), grant).isEmpty());

            SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(admin, null, "ROLE_ADMIN"));
            assertEquals(List.of(approval.getId()), adminPermissions.updateUserPermissions(manager.getId(), grant));

            SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(owner, null, "ROLE_OWNER"));
            assertEquals(List.of(approval.getId()), adminPermissions.updateUserPermissions(manager.getId(), revoke));

            SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(admin, null, "ROLE_ADMIN"));
            assertTrue(adminPermissions.updateUserPermissions(manager.getId(), revoke).isEmpty());
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void publicToppingEndpointReturnsTheCatalogShapeUsedByBooking() throws Exception {
        when(toppings.findByDeletedAtIsNullAndIsAvailableTrueAndIsVisibleTrueOrderByNameAsc())
                .thenReturn(List.of(Topping.builder().id(12).name("Jelly").price(BigDecimal.valueOf(5000)).build()));

        MockMvcBuilders.standaloneSetup(new PublicToppingController(toppings)).build()
                .perform(get("/api/v1/public/toppings"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(12))
                .andExpect(jsonPath("$[0].name").value("Jelly"))
                .andExpect(jsonPath("$[0].price").value(5000));
    }

    @Test
    void staleBookingWriteIsAConflictWithAStableErrorCode() throws Exception {
        when(bookingService.createBooking(eq(1L), any()))
                .thenThrow(new ObjectOptimisticLockingFailureException(OrderDetailItem.class, 56));
        User customer = new User();
        customer.setId(1L);
        SecurityContextHolder.getContext().setAuthentication(new TestingAuthenticationToken(customer, null));
        try {
            MockMvcBuilders.standaloneSetup(new CustomerBookingController(bookingService))
                    .setCustomArgumentResolvers(new AuthenticationPrincipalArgumentResolver())
                    .setControllerAdvice(new GlobalExceptionHandler())
                    .build().perform(post("/api/v1/customer/bookings").contentType("application/json").content("{}"))
                    .andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("CONCURRENT_UPDATE"));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    @Test
    void draftCleanupDeletesTheBookingThenLetsTheOrderCascadeRemoveItsItems() {
        ReflectionTestUtils.setField(bookingSupport, "entityManager", entityManager);
        OrderDetail order = OrderDetail.builder().id(2).paymentStatus(PaymentStatus.UNPAID).build();
        Booking draft = Booking.builder().id(3).orderDetail(order).paymentMethod(PaymentMethod.PAYPAL).build();
        when(bookings.findByIdForUpdate(3)).thenReturn(Optional.of(draft));

        bookingSupport.purgeUnpaidPayPalBookingEntity(draft);

        var deletion = inOrder(bookings, orders);
        deletion.verify(bookings).delete(draft);
        deletion.verify(bookings).flush();
        deletion.verify(orders).delete(order);
        deletion.verify(orders).flush();
        verifyNoInteractions(items, itemToppings);
    }
}
