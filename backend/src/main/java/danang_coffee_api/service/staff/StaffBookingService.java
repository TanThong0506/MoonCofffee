package danang_coffee_api.service.staff;

import danang_coffee_api.exception.TableAlreadyBookedException;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.dto.request.staff.StaffBookingRequest;
import danang_coffee_api.dto.response.staff.CashierBookingResponse;
import danang_coffee_api.entity.*;
import danang_coffee_api.enums.*;
import danang_coffee_api.repository.*;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.customer.BookingSupport;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import danang_coffee_api.service.ProductStockService;
import org.springframework.transaction.annotation.Isolation;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import danang_coffee_api.service.VoucherLineTotals;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.Principal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class StaffBookingService {

    public static final String BOOKING_APPROVE_PERMISSION = "BOOKING_APPROVE";

    private final BookingRepository bookingRepository;
    private final CoffeeTableRepository tableRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderItemRepository;
    private final UserRepository userRepository;
    private final VoucherRepository voucherRepository;
    private final AttendanceRepository attendanceRepository;
    private final ObjectMapper objectMapper;
    private final AuditLogService auditLogService;
    private final BookingSupport bookingSupport;
    private final PublicOrderSupport orderSupport;
    private final ProductStockService stock;
    private final PermissionRepository permissionRepository;

    @PersistenceContext
    private EntityManager entityManager;

    private static final Set<String> MANAGEMENT_ROLES = Set.of("ADMIN", "MANAGER", "OWNER");
    private static final Set<String> ALLOWED_BOOKING_ROLES = Set.of("ADMIN", "MANAGER", "OWNER", "CASHIER");
    private static final DateTimeFormatter BOOKING_TIME_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");

    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    public void registerBookingReviewPermission() {
        if (!permissionRepository.existsByPermissionCodeIgnoreCase(BOOKING_APPROVE_PERMISSION)) {
            permissionRepository.save(Permission.builder()
                    .permissionCode(BOOKING_APPROVE_PERMISSION)
                    .description("Duyệt và từ chối yêu cầu đặt bàn")
                    .build());
        }
    }

    private String getUserDisplayName(User user) {
        if (user == null) return "Nhân viên";
        if (user.getFullName() != null && !user.getFullName().trim().isEmpty()) {
            return user.getFullName().trim();
        }
        if (user.getUsername() != null && !user.getUsername().trim().isEmpty()) {
            return user.getUsername().trim();
        }
        return user.getEmail() != null ? user.getEmail() : "Nhân viên";
    }

    private String getRoleDisplayLabel(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) {
            return "Nhân viên";
        }
        String role = normalizeRoleName(user.getRole().getRoleName());
        return switch (role) {
            case "ADMIN" -> "Admin";
            case "OWNER" -> "Chủ quán";
            case "MANAGER" -> "Quản lý";
            case "CASHIER" -> "Thu ngân";
            case "BARISTA" -> "Pha chế";
            case "WAITER" -> "Phục vụ";
            case "CUSTOMER" -> "Khách hàng";
            default -> "Nhân viên";
        };
    }

    private String formatBookingTime(LocalDateTime dt) {
        return dt != null ? dt.format(BOOKING_TIME_FMT) : "";
    }

    // =========================================================================
    // 0. XÁC THỰC VAI TRÒ (ADMIN, MANAGER, OWNER, CASHIER)
    // =========================================================================
    public User resolveAuthorizedActor(Principal principal, Long staffId) {
        return resolveAuthorizedActor(principal, staffId, true);
    }

    private User resolveAuthorizedActor(Principal principal, Long staffId, boolean requireShift) {
        User actor = null;

        if (principal != null && principal.getName() != null && !principal.getName().isBlank()) {
            actor = userRepository.findByEmail(principal.getName().trim()).orElse(null);
        }
        if (actor == null && staffId != null) {
            actor = userRepository.findById(staffId)
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy tài khoản nhân sự (ID: " + staffId + ")!"));
        }
        if (actor == null) {
            throw new RuntimeException("Vui lòng đăng nhập hoặc cung cấp thông tin định danh nhân sự (ADMIN / MANAGER / OWNER / CASHIER)!");
        }
        if (Boolean.FALSE.equals(actor.getIsActive())) {
            throw new RuntimeException("Tài khoản của bạn đang bị khóa!");
        }

        String role = normalizeRoleName(actor.getRole() != null ? actor.getRole().getRoleName() : null);
        if (!ALLOWED_BOOKING_ROLES.contains(role)) {
            throw new RuntimeException("Bạn không có quyền truy cập chức năng quản lý đặt bàn! Chỉ ADMIN, MANAGER, OWNER hoặc CASHIER được phép.");
        }

        if (requireShift && "CASHIER".equals(role)) {
            boolean isWorking = attendanceRepository.existsByUserIdAndCheckOutIsNull(actor.getId());
            if (!isWorking) {
                throw new RuntimeException("Thu ngân chưa chấm công vào ca! Vui lòng chấm công trước khi thao tác đặt bàn.");
            }
        }

        return actor;
    }

    private String normalizeRoleName(String rawRole) {
        if (rawRole == null || rawRole.isBlank()) return "";
        String upper = rawRole.trim().toUpperCase();
        return upper.startsWith("ROLE_") ? upper.substring(5) : upper;
    }

    private boolean isManagementRole(User user) {
        String role = normalizeRoleName(user.getRole() != null ? user.getRole().getRoleName() : null);
        return MANAGEMENT_ROLES.contains(role);
    }

    private boolean isAdminRole(User user) {
        String role = normalizeRoleName(user.getRole() != null ? user.getRole().getRoleName() : null);
        return "ADMIN".equals(role);
    }

    private User resolveBookingReviewer(Principal principal, Long staffId) {
        User actor = resolveAuthorizedActor(principal, staffId);
        String role = normalizeRoleName(actor.getRole().getRoleName());
        if (!"ADMIN".equals(role) && !"CASHIER".equals(role)
                && actor.getAuthorities().stream().noneMatch(authority ->
                        BOOKING_APPROVE_PERMISSION.equals(authority.getAuthority()))) {
            throw new AccessDeniedException("Bạn chưa được admin cấp quyền duyệt và từ chối đặt bàn.");
        }
        return actor;
    }

    private boolean isPaidStatus(PaymentStatus status) {
        return status == PaymentStatus.PAID || status == PaymentStatus.PAID_ADVANCE;
    }

    private Optional<User> resolveUserByIdEmailOrPhone(Long userId, String email, String phone) {
        if (userId != null) {
            return userRepository.findById(userId);
        }
        if (email != null && !email.trim().isEmpty()) {
            Optional<User> byEmail = userRepository.findByEmail(email.trim());
            if (byEmail.isPresent()) {
                return byEmail;
            }
        }
        if (phone != null && !phone.trim().isEmpty()) {
            String normalizedPhone = phone.trim().replaceAll("\\s+", "");
            @SuppressWarnings("unchecked")
            List<User> byPhone = entityManager.createQuery(
                    "SELECT u FROM User u WHERE REPLACE(COALESCE(u.phone, ''), ' ', '') = :phone ORDER BY u.id ASC")
                    .setParameter("phone", normalizedPhone)
                    .setMaxResults(1)
                    .getResultList();
            if (!byPhone.isEmpty()) {
                return Optional.of(byPhone.get(0));
            }
        }
        return Optional.empty();
    }

    // =========================================================================
    // XEM DANH SÁCH ĐẶT BÀN (ADMIN, MANAGER, OWNER, CASHIER)
    // =========================================================================
    @Transactional(readOnly = true)
    public List<CashierBookingResponse> getAllBookings(
            Principal principal,
            Long staffId,
            String status,
            LocalDate date,
            Integer tableId,
            String keyword) {
        resolveAuthorizedActor(principal, staffId, false);

        String kw = (keyword != null && !keyword.isBlank()) ? keyword.trim().toLowerCase() : null;

        return bookingRepository.findAll().stream()
                .filter(b -> !b.isUnpaidPayPalBooking())
                .filter(b -> status == null || status.isBlank()
                        || (b.getStatus() != null && b.getStatus().name().equalsIgnoreCase(status.trim())))
                .filter(b -> date == null
                        || (b.getBookingTime() != null && b.getBookingTime().toLocalDate().equals(date)))
                .filter(b -> tableId == null
                        || (b.getTable() != null && Objects.equals(b.getTable().getId(), tableId)))
                .filter(b -> {
                    if (kw == null) return true;
                    String cName = b.getCustomerName() != null ? b.getCustomerName().toLowerCase() : "";
                    String cPhone = b.getCustomerPhone() != null ? b.getCustomerPhone().toLowerCase() : "";
                    String uEmail = (b.getCustomer() != null && b.getCustomer().getEmail() != null)
                            ? b.getCustomer().getEmail().toLowerCase() : "";
                    String uName = (b.getCustomer() != null && b.getCustomer().getFullName() != null)
                            ? b.getCustomer().getFullName().toLowerCase() : "";
                    String tName = (b.getTable() != null && b.getTable().getTableName() != null)
                            ? b.getTable().getTableName().toLowerCase() : "";
                    return cName.contains(kw) || cPhone.contains(kw) || uEmail.contains(kw)
                            || uName.contains(kw) || tName.contains(kw) || String.valueOf(b.getId()).equals(kw);
                })
                .sorted(Comparator
                        .comparing((Booking b) -> {
                            if (b.getStatus() == BookingStatus.PENDING) return 0;
                            if (b.getStatus() == BookingStatus.CANCEL_REQUESTED || Boolean.TRUE.equals(b.getHasPendingItemUpdate())) return 1;
                            if (b.getStatus() == BookingStatus.APPROVED) return 2;
                            return 3;
                        })
                        .thenComparing(Booking::getBookingTime, Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::mapToBookingResponse)
                .collect(Collectors.toList());
    }

    // =========================================================================
    // 3. TẠO MỚI ĐẶT BÀN
    //    - ADMIN (và MANAGER / OWNER): TẠO THẲNG (APPROVED), KHÔNG CẦN GỬI YÊU CẦU
    //    - CASHIER: Tạo APPROVED (mặc định) hoặc PENDING nếu autoApprove = false
    // =========================================================================
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CashierBookingResponse createBooking(StaffBookingRequest req, Principal principal, Long staffId) {
        User actor = resolveAuthorizedActor(principal, staffId);

        if (req.getBookingTime() == null) {
            throw new RuntimeException("Vui lòng chọn thời gian khách hẹn đến!");
        }
        if (req.getTableId() == null) {
            throw new RuntimeException("Vui lòng chọn bàn đặt trước!");
        }

        CoffeeTable table = tableRepository.findById(req.getTableId()).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + req.getTableId()));

        if (table.getStatus() == TableStatus.OUT_OF_SERVICE) {
            throw new RuntimeException("Bàn " + table.getTableName() + " hiện đang tạm ngưng phục vụ!");
        }

        validateBookingConflict(table, req.getBookingTime(), null);

        User customer = resolveUserByIdEmailOrPhone(req.getCustomerId(), req.getCustomerEmail(), req.getCustomerPhone())
                .orElse(null);

        if (req.getCustomerId() != null && customer == null) {
            throw new RuntimeException("Không tìm thấy tài khoản khách hàng ID: " + req.getCustomerId());
        }

        String customerName = (req.getCustomerName() != null && !req.getCustomerName().isBlank())
                ? req.getCustomerName().trim()
                : (customer != null && customer.getFullName() != null ? customer.getFullName() : "Khách đặt bàn");

        String customerPhone = (req.getCustomerPhone() != null && !req.getCustomerPhone().isBlank())
                ? req.getCustomerPhone().trim()
                : (customer != null ? customer.getPhone() : null);

        String finalNote = req.getNote() != null ? req.getNote().trim() : "";
        if (req.getCustomerEmail() != null && !req.getCustomerEmail().isBlank() && customer == null) {
            finalNote = finalNote.isEmpty()
                    ? ("Email: " + req.getCustomerEmail().trim())
                    : (finalNote + " | Email: " + req.getCustomerEmail().trim());
        }

        boolean directApproved = isAdminRole(actor) || isManagementRole(actor)
                || (req.getAutoApprove() == null || Boolean.TRUE.equals(req.getAutoApprove()));

        BookingStatus initialStatus = directApproved ? BookingStatus.APPROVED : BookingStatus.PENDING;
        LocalDateTime expectedEnd = (req.getExpectedEndTime() != null)
                ? req.getExpectedEndTime()
                : req.getBookingTime().plusHours(2);

        Booking booking = Booking.builder()
                .table(table)
                .customer(customer)
                .customerName(customerName)
                .customerPhone(customerPhone)
                .bookingTime(req.getBookingTime())
                .expectedEndTime(expectedEnd)
                .numberOfPeople(req.getNumberOfPeople() != null && req.getNumberOfPeople() > 0
                        ? req.getNumberOfPeople() : table.getCapacity())
                .note(finalNote.isEmpty() ? null : finalNote)
                .status(initialStatus)
                .paymentStatus(PaymentStatus.UNPAID)
                .paymentMethod(PaymentMethod.CASH)
                .isPrepaid(false)
                .isLocked(false)
                .isReminded(false)
                .hasPendingItemUpdate(false)
                .totalAmount(BigDecimal.ZERO)
                .discountAmount(BigDecimal.ZERO)
                .finalAmount(BigDecimal.ZERO)
                .build();

        booking = bookingRepository.save(booking);

        List<StaffBookingRequest.BookingItemReq> items = req.resolveItems();
        if (items != null && !items.isEmpty()) {
            applyBookingPreOrderItems(booking, table, customer, actor, req.getBookingTime(), req.getVoucherCode(), items);
        }

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String timeStr = formatBookingTime(booking.getBookingTime());
        String statusText = directApproved ? " (Xác nhận thẳng)" : " (Chờ duyệt)";

        auditLogService.logTwoWay(
                "STAFF_CREATE_BOOKING",
                "bookings",
                booking.getId(),
                customer != null ? customer.getId() : null,
                roleLabel + " (" + actorName + ") đã tạo đơn đặt bàn #" + booking.getId() + " tại " + table.getTableName()
                        + " lúc " + timeStr + " cho khách " + customerName + statusText,
                "Bạn đã tạo đơn đặt bàn #" + booking.getId() + " tại " + table.getTableName()
                        + " lúc " + timeStr + " cho khách " + customerName + statusText,
                customer != null
                        ? (roleLabel + " (" + actorName + ") đã tạo lịch đặt bàn #" + booking.getId()
                        + " tại " + table.getTableName() + " lúc " + timeStr + " cho bạn")
                        : null
        );

        if (directApproved && Boolean.TRUE.equals(req.getImmediateCheckIn())) {
            return executeCheckIn(booking, actor);
        }

        if (directApproved) {
            LocalDateTime now = LocalDateTime.now();
            boolean isWithinHoldWindow = !req.getBookingTime().isAfter(now.plusMinutes(30))
                    && !req.getBookingTime().plusMinutes(30).isBefore(now);
            if (table.getStatus() == TableStatus.EMPTY && isWithinHoldWindow) {
                table.setStatus(TableStatus.RESERVED);
                tableRepository.save(table);
            }
        }

        String roleBadge = normalizeRoleName(actor.getRole() != null ? actor.getRole().getRoleName() : "STAFF");
        bookingSupport.notifyStaff(Map.of(
                "type", directApproved ? "BOOKING_CREATED_DIRECT" : "NEW_BOOKING_REQUEST",
                "bookingId", booking.getId(),
                "tableId", table.getId(),
                "tableName", table.getTableName(),
                "status", booking.getStatus().name(),
                "message", "📅 [" + roleBadge + "] " + actorName + " đã tạo lịch đặt "
                        + table.getTableName() + " cho khách " + customerName + statusText
        ));

        return mapToBookingResponse(booking);
    }

    // =========================================================================
    // 5. DUYỆT / TỪ CHỐI / CHECK-IN / DUYỆT HỦY / DUYỆT ĐỔI MÓN
    // =========================================================================
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CashierBookingResponse approveBooking(Integer bookingId, Principal principal, Long staffId) {
        User actor = resolveBookingReviewer(principal, staffId);
        List<Booking> group = lockSubmittedBookings(bookingId);
        Booking booking = group.get(0);

        if (booking.getStatus() == BookingStatus.APPROVED) {
            throw new RuntimeException("Đơn đặt bàn này đã được duyệt trước đó!");
        }
        if (booking.getStatus() == BookingStatus.CANCELLED || booking.getStatus() == BookingStatus.REJECTED) {
            throw new RuntimeException("Đơn đặt bàn này đã bị hủy hoặc từ chối, không thể duyệt!");
        }
        if (booking.getStatus() == BookingStatus.COMPLETED) {
            throw new RuntimeException("Khách đã nhận bàn hoàn tất!");
        }
        if (booking.getStatus() != BookingStatus.PENDING) throw new IllegalStateException("Đơn không ở trạng thái chờ duyệt.");

        for (Booking member : group) {
            if (member.getStatus() != BookingStatus.PENDING) throw new IllegalStateException("Có bàn trong nhóm đã được xử lý.");
            if (member.getTable() != null) {
                checkBookingConflict(member.getTable(), member.getBookingTime(), member.getId());
            }
        }

        booking.setStatus(BookingStatus.APPROVED);
        bookingSupport.releasePreorder(booking, LocalDateTime.now());
        Booking savedBooking = bookingRepository.save(booking);
        for (Booking member : group.subList(1, group.size())) {
            member.setStatus(BookingStatus.APPROVED);
            holdReviewedTable(member);
        }

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String tableName = savedBooking.getTable() != null ? savedBooking.getTable().getTableName() : "Bàn đặt";
        String guestName = savedBooking.getCustomerName() != null ? savedBooking.getCustomerName() : "Khách";
        String timeStr = formatBookingTime(savedBooking.getBookingTime());
        Long targetCustomerId = savedBooking.getCustomer() != null ? savedBooking.getCustomer().getId() : null;

        auditLogService.logTwoWay(
                "APPROVE_BOOKING",
                "bookings",
                savedBooking.getId(),
                targetCustomerId,
                roleLabel + " (" + actorName + ") đã duyệt đơn đặt bàn #" + savedBooking.getId()
                        + " (" + tableName + " lúc " + timeStr + ") của khách " + guestName,
                "Bạn đã duyệt đơn đặt bàn #" + savedBooking.getId() + " (" + tableName + ") của khách " + guestName,
                targetCustomerId != null
                        ? ("Đơn đặt bàn #" + savedBooking.getId() + " (" + tableName + " lúc " + timeStr + ") của bạn đã được xác nhận!")
                        : null
        );

        holdReviewedTable(savedBooking);
        bookingSupport.notifyBookingStatus(savedBooking, "BOOKING_APPROVED",
                "Lịch đặt #" + savedBooking.getId() + " tại " + tableName + " lúc " + timeStr + " đã được duyệt.");
        return mapToBookingResponse(savedBooking);
    }

    @Transactional
    public CashierBookingResponse rejectBooking(Integer bookingId, String reason, Principal principal, Long staffId) {
        User actor = resolveBookingReviewer(principal, staffId);

        List<Booking> group = lockSubmittedBookings(bookingId);
        Booking booking = group.get(0);
        if (booking.getStatus() == BookingStatus.CANCEL_REQUESTED) return cancelRequestedBooking(group, actor);

        if (booking.getStatus() == BookingStatus.COMPLETED) {
            throw new RuntimeException("Khách đã nhận bàn hoàn tất, không thể từ chối!");
        }
        if (Boolean.TRUE.equals(booking.getIsLocked())
                || Boolean.TRUE.equals(booking.getIsPrepaid())
                || (booking.getPaymentMethod() == PaymentMethod.PAYPAL && isPaidStatus(booking.getPaymentStatus()))) {
            throw new RuntimeException("Đơn đặt bàn đã thanh toán qua PayPal đã được khóa cố định, không thể từ chối!");
        }
        if (booking.getStatus() != BookingStatus.PENDING) throw new IllegalStateException("Đơn không ở trạng thái chờ duyệt.");

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String cleanReason = (reason != null && !reason.trim().isEmpty()) ? reason.trim() : "";

        booking.setStatus(BookingStatus.REJECTED);
        if (!cleanReason.isEmpty()) {
            booking.setCancelReason(cleanReason);
            booking.setNote((booking.getNote() != null ? booking.getNote() + " | " : "") + "Từ chối bởi " + actorName + ": " + cleanReason);
        }

        Booking savedBooking = bookingRepository.save(booking);
        for (Booking member : group.subList(1, group.size())) {
            member.setStatus(BookingStatus.REJECTED);
            member.setCancelReason(cleanReason);
        }

        String guestName = savedBooking.getCustomerName() != null ? savedBooking.getCustomerName() : "Khách";
        String reasonSuffix = !cleanReason.isEmpty() ? " - Lý do: " + cleanReason : "";
        Long targetCustomerId = savedBooking.getCustomer() != null ? savedBooking.getCustomer().getId() : null;

        auditLogService.logTwoWay(
                "REJECT_BOOKING",
                "bookings",
                savedBooking.getId(),
                targetCustomerId,
                roleLabel + " (" + actorName + ") đã từ chối đơn đặt bàn #" + savedBooking.getId()
                        + " của khách " + guestName + reasonSuffix,
                "Bạn đã từ chối đơn đặt bàn #" + savedBooking.getId() + " của khách " + guestName + reasonSuffix,
                targetCustomerId != null
                        ? ("Đơn đặt bàn #" + savedBooking.getId() + " của bạn đã bị từ chối" + reasonSuffix)
                        : null
        );

        return notifyCalendarAndMap(savedBooking);
    }

    @Transactional
    public CashierBookingResponse checkInBooking(Integer bookingId, Principal principal, Long staffId) {
        User actor = resolveAuthorizedActor(principal, staffId);

        Booking booking = getSubmittedBooking(bookingId);

        if (booking.getStatus() != BookingStatus.APPROVED) {
            throw new RuntimeException("Đơn đặt bàn phải ở trạng thái ĐÃ DUYỆT (APPROVED) mới có thể nhận bàn!");
        }

        return executeCheckIn(booking, actor);
    }

    private CashierBookingResponse executeCheckIn(Booking booking, User actor) {
        CoffeeTable target = booking.getTable();
        if (target == null) throw new IllegalStateException("Vui lòng chọn bàn trước khi check-in.");
        entityManager.refresh(target, LockModeType.PESSIMISTIC_WRITE);
        if (!target.isActive()) throw new IllegalArgumentException("Bàn này không còn phục vụ.");
        entityManager.refresh(booking, LockModeType.PESSIMISTIC_WRITE);
        if (booking.getStatus() != BookingStatus.APPROVED || booking.isUnpaidPayPalBooking()) {
            throw new IllegalStateException("Đơn đặt bàn phải được duyệt trước khi check-in.");
        }
        if (target.getStatus() != TableStatus.EMPTY && target.getStatus() != TableStatus.RESERVED) {
            throw new IllegalStateException("Bàn hiện không trống. Vui lòng kiểm tra trước khi nhận khách.");
        }
        LocalDateTime now = LocalDateTime.now();
        bookingSupport.validateCheckInTime(booking, now);
        booking.setStatus(BookingStatus.COMPLETED);
        booking.setIsLocked(false);
        Booking savedBooking = bookingRepository.save(booking);

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String guestName = savedBooking.getCustomerName() != null ? savedBooking.getCustomerName() : "Khách";
        String tableName = savedBooking.getTable() != null ? savedBooking.getTable().getTableName() : "bàn";
        Long targetCustomerId = savedBooking.getCustomer() != null ? savedBooking.getCustomer().getId() : null;

        auditLogService.logTwoWay(
                "STAFF_CHECKIN_BOOKING",
                "bookings",
                savedBooking.getId(),
                targetCustomerId,
                roleLabel + " (" + actorName + ") đã xác nhận khách " + guestName + " check-in nhận " + tableName + " (Đơn #" + savedBooking.getId() + ")",
                "Bạn đã xác nhận khách " + guestName + " check-in nhận " + tableName + " (Đơn #" + savedBooking.getId() + ")",
                targetCustomerId != null
                        ? ("Bạn đã check-in nhận " + tableName + " cho đơn đặt bàn #" + savedBooking.getId())
                        : null
        );

        target.setSessionStartTime(now.minusSeconds(1));
        target.setStatus(TableStatus.OCCUPIED);
        target.setActiveBookingId(booking.getId());
        if (booking.getOrderDetail() != null) {
            OrderDetail preOrder = booking.getOrderDetail();
            preOrder.setTable(target);
            preOrder.setOrderType(OrderType.DINE_IN);
            preOrder.setStartTime(now);
            if (preOrder.getWaiter() == null) preOrder.setWaiter(actor);
        }

        bookingSupport.releasePreorder(booking, now);
        bookingSupport.notifyBookingCheckIn(booking);
        return notifyCalendarAndMap(savedBooking);
    }

    @Transactional
    public CashierBookingResponse approveCancelBooking(Integer bookingId, Principal principal, Long staffId) {
        User actor = resolveBookingReviewer(principal, staffId);
        return cancelRequestedBooking(lockSubmittedBookings(bookingId), actor);
    }

    private CashierBookingResponse cancelRequestedBooking(List<Booking> group, User actor) {
        Booking booking = group.get(0);
        if (booking.getStatus() == BookingStatus.COMPLETED) {
            throw new RuntimeException("Khách đã nhận bàn, không thể hủy!");
        }
        if (booking.getStatus() != BookingStatus.CANCEL_REQUESTED) throw new IllegalStateException("Chưa có yêu cầu hủy đặt bàn.");
        boolean prepaid = booking.getPaymentMethod() == PaymentMethod.PAYPAL && isPaidStatus(booking.getPaymentStatus());

        booking.setStatus(BookingStatus.CANCELLED);
        Booking saved = bookingRepository.save(booking);
        for (Booking member : group.subList(1, group.size())) {
            member.setStatus(BookingStatus.CANCELLED);
            member.setCancelReason(booking.getCancelReason());
            releaseReservedTable(member);
        }

        if (prepaid) bookingSupport.notifyStaff("BOOKING_PAYMENT_REVIEW",
                "Lịch #" + booking.getId() + " đã hủy sau khi thu PayPal và cần xử lý khoản thanh toán.");

        if (booking.getTable() != null && booking.getTable().getStatus() == TableStatus.RESERVED) {
            CoffeeTable table = booking.getTable();
            table.setStatus(TableStatus.EMPTY);
            tableRepository.save(table);
        }

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String guestName = saved.getCustomerName() != null ? saved.getCustomerName() : "Khách";
        Long targetCustomerId = saved.getCustomer() != null ? saved.getCustomer().getId() : null;

        auditLogService.logTwoWay(
                "APPROVE_CANCEL_BOOKING",
                "bookings",
                saved.getId(),
                targetCustomerId,
                roleLabel + " (" + actorName + ") đã duyệt hủy đơn đặt bàn #" + saved.getId() + " của khách " + guestName,
                "Bạn đã duyệt hủy đơn đặt bàn #" + saved.getId() + " của khách " + guestName,
                targetCustomerId != null
                        ? ("Yêu cầu hủy đơn đặt bàn #" + saved.getId() + " của bạn đã được chấp nhận")
                        : null
        );

        return notifyCalendarAndMap(saved);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public CashierBookingResponse approvePendingItemUpdate(Integer bookingId, Principal principal, Long staffId) {
        User actor = resolveAuthorizedActor(principal, staffId);

        Booking booking = getSubmittedBooking(bookingId);
        if (booking.getTable() != null) entityManager.refresh(booking.getTable(), LockModeType.PESSIMISTIC_WRITE);
        if (booking.getOrderDetail() != null) entityManager.refresh(booking.getOrderDetail(), LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(booking, LockModeType.PESSIMISTIC_WRITE);

        if (!Boolean.TRUE.equals(booking.getHasPendingItemUpdate()) || booking.getPendingUpdatePayload() == null) {
            throw new RuntimeException("Đơn đặt bàn này không có yêu cầu đổi món nào đang chờ duyệt!");
        }
        if (booking.getStatus() != BookingStatus.APPROVED || booking.getPreparationReleasedAt() != null
                || Boolean.TRUE.equals(booking.getIsLocked()) || Boolean.TRUE.equals(booking.getIsPrepaid())) {
            throw new IllegalStateException("Lịch đặt đã thay đổi trạng thái hoặc đã chuyển món cho pha chế. Không thể duyệt đổi món.");
        }

        String voucherCode;
        List<StaffBookingRequest.BookingItemReq> parsedItems;
        try {
            Map<String, Object> payload = objectMapper.readValue(
                    booking.getPendingUpdatePayload(), new TypeReference<>() {});
            voucherCode = payload.get("voucherCode") != null ? String.valueOf(payload.get("voucherCode")) : null;
            parsedItems = objectMapper.convertValue(
                    payload.get("items"), new TypeReference<>() {});
        } catch (Exception e) {
            throw new RuntimeException("Không thể đọc dữ liệu yêu cầu đổi món: " + e.getMessage());
        }
        if (parsedItems != null) {
            applyBookingPreOrderItems(booking, booking.getTable(), booking.getCustomer(),
                    actor, booking.getBookingTime(), voucherCode, parsedItems);
        }

        booking.setHasPendingItemUpdate(false);
        booking.setPendingUpdatePayload(null);
        Booking saved = bookingRepository.save(booking);

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String guestName = saved.getCustomerName() != null ? saved.getCustomerName() : "Khách";
        Long targetCustomerId = saved.getCustomer() != null ? saved.getCustomer().getId() : null;

        auditLogService.logTwoWay(
                "APPROVE_BOOKING_UPDATE",
                "bookings",
                saved.getId(),
                targetCustomerId,
                roleLabel + " (" + actorName + ") đã duyệt yêu cầu cập nhật đơn đặt bàn #" + saved.getId() + " của khách " + guestName,
                "Bạn đã duyệt yêu cầu cập nhật đơn đặt bàn #" + saved.getId() + " của khách " + guestName,
                targetCustomerId != null
                        ? ("Yêu cầu cập nhật đơn đặt bàn #" + saved.getId() + " của bạn đã được xác nhận!")
                        : null
        );

        return notifyCalendarAndMap(saved);
    }

    @Transactional
    public CashierBookingResponse rejectPendingItemUpdate(Integer bookingId, Principal principal, Long staffId) {
        User actor = resolveAuthorizedActor(principal, staffId);

        Booking booking = getSubmittedBooking(bookingId);

        booking.setHasPendingItemUpdate(false);
        booking.setPendingUpdatePayload(null);
        Booking saved = bookingRepository.save(booking);

        String actorName = getUserDisplayName(actor);
        String roleLabel = getRoleDisplayLabel(actor);
        String guestName = saved.getCustomerName() != null ? saved.getCustomerName() : "Khách";
        Long targetCustomerId = saved.getCustomer() != null ? saved.getCustomer().getId() : null;

        auditLogService.logTwoWay(
                "REJECT_BOOKING_UPDATE",
                "bookings",
                saved.getId(),
                targetCustomerId,
                roleLabel + " (" + actorName + ") đã từ chối yêu cầu cập nhật đơn đặt bàn #" + saved.getId() + " của khách " + guestName,
                "Bạn đã từ chối yêu cầu cập nhật đơn đặt bàn #" + saved.getId() + " của khách " + guestName,
                targetCustomerId != null
                        ? ("Yêu cầu cập nhật đơn đặt bàn #" + saved.getId() + " của bạn đã bị từ chối")
                        : null
        );

        return notifyCalendarAndMap(saved);
    }

    // =========================================================================
    // 6. HELPER XỬ LÝ MÓN ĐẶT TRƯỚC (SẢN PHẨM, SIZE, TOPPING, COMBO, VOUCHER)
    // =========================================================================
    private CashierBookingResponse notifyCalendarAndMap(Booking booking) {
        bookingSupport.notifyBookingCalendar();
        return mapToBookingResponse(booking);
    }

    private Booking getSubmittedBooking(Integer bookingId) {
        return bookingRepository.findById(bookingId)
                .filter(booking -> !booking.isUnpaidPayPalBooking())
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy yêu cầu đặt bàn đã gửi (ID: " + bookingId + ")!"));
    }

    private List<Booking> lockSubmittedBookings(Integer bookingId) {
        Booking booking = getSubmittedBooking(bookingId);
        List<Booking> group = booking.belongsToGroup() ? bookingSupport.groupMembers(booking) : List.of(booking);
        if (booking.belongsToGroup()) bookingSupport.lockGroupTables(group);
        else if (booking.getTable() != null) entityManager.refresh(booking.getTable(), LockModeType.PESSIMISTIC_WRITE);
        group.forEach(member -> entityManager.refresh(member, LockModeType.PESSIMISTIC_WRITE));
        return group;
    }

    private void holdReviewedTable(Booking booking) {
        CoffeeTable table = booking.getTable();
        LocalDateTime now = LocalDateTime.now();
        if (table != null && table.getStatus() == TableStatus.EMPTY
                && !booking.getBookingTime().isAfter(now.plusMinutes(BookingSupport.ORDER_LOCK_MINUTES))
                && !booking.getBookingTime().isBefore(now.minusMinutes(BookingSupport.HOLD_AFTER_MINUTES))) {
            table.setStatus(TableStatus.RESERVED);
            tableRepository.save(table);
        }
    }

    private void releaseReservedTable(Booking booking) {
        CoffeeTable table = booking.getTable();
        if (table != null && table.getStatus() == TableStatus.RESERVED) {
            table.setStatus(TableStatus.EMPTY);
            tableRepository.save(table);
        }
    }

    private void validateBookingConflict(CoffeeTable table, LocalDateTime targetTime, Integer excludeBookingId) {
        entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
        checkBookingConflict(table, targetTime, excludeBookingId);
    }

    private void checkBookingConflict(CoffeeTable table, LocalDateTime targetTime, Integer excludeBookingId) {
        if (!table.isActive()) throw new IllegalArgumentException("Bàn này không còn phục vụ.");
        if (bookingSupport.isTableBookingConflict(table.getId(), targetTime, excludeBookingId)) {
            throw TableAlreadyBookedException.forBooking(table.getTableName());
        }
    }

    private void applyBookingPreOrderItems(
            Booking booking,
            CoffeeTable table,
            User customer,
            User actor,
            LocalDateTime bookingTime,
            String voucherCode,
            List<StaffBookingRequest.BookingItemReq> items) {

        OrderDetail orderDetail = booking.getOrderDetail();
        stock.requireAvailable(items.stream().map(item -> ProductStockService.Line.ofRequest(
                item.getProductId(), item.getComboId(), item.getIsCombo(), item.getQuantity())).toList(),
                orderDetail == null ? null : orderDetail.getId());

        if (orderDetail != null) {
            orderDetail.getItems().clear();
            orderDetailRepository.flush();
        }

        if (items.isEmpty()) {
            booking.setTotalAmount(BigDecimal.ZERO);
            booking.setDiscountAmount(BigDecimal.ZERO);
            booking.setFinalAmount(BigDecimal.ZERO);
            booking.setVoucher(null);
            if (orderDetail != null) {
                orderDetail.setTotalAmount(BigDecimal.ZERO);
                orderDetail.setFinalAmount(BigDecimal.ZERO);
                orderDetail.setDiscountPercent(BigDecimal.ZERO);
                orderDetail.setVoucher(null);
                orderDetailRepository.save(orderDetail);
            }
            return;
        }

        if (orderDetail == null) {
            orderDetail = OrderDetail.builder()
                    .orderType(OrderType.BOOKING)
                    .paymentMethod(PaymentMethod.CASH)
                    .paymentStatus(PaymentStatus.UNPAID)
                    .totalAmount(BigDecimal.ZERO)
                    .finalAmount(BigDecimal.ZERO)
                    .build();
        }
        orderDetail.setTable(table);
        orderDetail.setCustomer(customer);
        orderDetail.setWaiter(actor);
        orderDetail.setStartTime(bookingTime);
        orderDetail.setNote(booking.getNote());
        orderDetail = orderDetailRepository.save(orderDetail);

        var totals = new VoucherLineTotals();

        for (StaffBookingRequest.BookingItemReq itemReq : items) {
            int qty = (itemReq.getQuantity() != null && itemReq.getQuantity() > 0) ? itemReq.getQuantity() : 1;
            boolean isCombo = Boolean.TRUE.equals(itemReq.getIsCombo()) || itemReq.getComboId() != null;

            Product product = null;
            Combo combo = null;
            String resolvedSizeName = (itemReq.getSizeName() != null && !itemReq.getSizeName().isBlank())
                    ? itemReq.getSizeName().trim()
                    : (isCombo ? "Combo" : "Tiêu chuẩn");
            BigDecimal baseUnitPrice;

            if (isCombo) {
                combo = entityManager.find(Combo.class, itemReq.getComboId());
                if (combo == null) {
                    throw new RuntimeException("Combo không tồn tại ID: " + itemReq.getComboId());
                }
                baseUnitPrice = combo.getComboPrice() != null ? combo.getComboPrice() : BigDecimal.ZERO;
            } else {
                product = entityManager.find(Product.class, itemReq.getProductId());
                if (product == null) {
                    throw new RuntimeException("Sản phẩm không tồn tại ID: " + itemReq.getProductId());
                }
                @SuppressWarnings("unchecked")
                List<ProductSize> sizes = entityManager.createQuery(
                        "SELECT ps FROM ProductSize ps WHERE ps.product.id = :pid AND LOWER(ps.sizeName) = LOWER(:sname)")
                        .setParameter("pid", product.getId())
                        .setParameter("sname", resolvedSizeName)
                        .setMaxResults(1)
                        .getResultList();

                baseUnitPrice = !sizes.isEmpty() && sizes.get(0).getPrice() != null
                        ? sizes.get(0).getPrice()
                        : (product.getPrice() != null ? product.getPrice() : BigDecimal.ZERO);
            }

            BigDecimal toppingUnitSum = BigDecimal.ZERO;
            List<Object[]> validToppings = new ArrayList<>();
            if (!isCombo && itemReq.getToppings() != null) {
                for (StaffBookingRequest.BookingToppingReq topReq : itemReq.getToppings()) {
                    if (topReq.getToppingId() == null) continue;
                    Topping topping = entityManager.find(Topping.class, topReq.getToppingId());
                    if (topping == null) {
                        throw new RuntimeException("Topping không tồn tại ID: " + topReq.getToppingId());
                    }
                    PublicOrderSupport.requireAvailableTopping(product, topping);
                    int tQty = (topReq.getQuantity() != null && topReq.getQuantity() > 0) ? topReq.getQuantity() : 1;
                    toppingUnitSum = toppingUnitSum.add(topping.getPrice().multiply(BigDecimal.valueOf(tQty)));
                    validToppings.add(new Object[]{topping.getId(), topping.getName(), topping.getPrice(), tQty});
                }
            }

            BigDecimal singleCupPrice = baseUnitPrice.add(toppingUnitSum);
            OrderDetailItem savedItem = orderItemRepository.save(OrderDetailItem.builder()
                    .orderDetail(orderDetail)
                    .product(product)
                    .combo(combo)
                    .sizeName(resolvedSizeName)
                    .quantity(qty)
                    .price(baseUnitPrice)
                    .note(itemReq.getNote())
                    .status(OrderItemStatus.PENDING)
                    .build());

            for (Object[] t : validToppings) {
                entityManager.createNativeQuery(
                        "INSERT INTO order_detail_item_toppings (order_detail_item_id, topping_id, topping_name, price, quantity) " +
                        "VALUES (:itemId, :toppingId, :toppingName, :price, :quantity)")
                        .setParameter("itemId", savedItem.getId())
                        .setParameter("toppingId", t[0])
                        .setParameter("toppingName", t[1])
                        .setParameter("price", t[2])
                        .setParameter("quantity", t[3])
                        .executeUpdate();
            }

            BigDecimal lineSubTotal = singleCupPrice.multiply(BigDecimal.valueOf(qty));
            totals.add(product, combo, lineSubTotal);
        }

        boolean applyingVoucher = voucherCode != null && !voucherCode.isBlank();
        Voucher voucher = applyingVoucher ? validateVoucher(voucherCode.trim().toUpperCase()) : booking.getVoucher();
        BigDecimal totalAmount = totals.total();
        if (applyingVoucher) {
            orderSupport.requireVoucherSlot(voucher, booking.getVoucher());
            orderSupport.validateVoucherEligibilityForCustomer(voucher, customer);
        }
        BigDecimal voucherEligibleAmount = totals.eligible(voucher);
        if (applyingVoucher) {
            if (voucherEligibleAmount.signum() <= 0) {
                throw new IllegalArgumentException("Không có món đặt trước đủ điều kiện áp dụng voucher.");
            }
            if (voucher.getMinOrderAmount() != null && voucherEligibleAmount.compareTo(voucher.getMinOrderAmount()) < 0) {
                throw new RuntimeException("Tổng giá trị món hợp lệ chưa đạt mức tối thiểu để áp dụng mã " + voucher.getCode());
            }
        }

        BigDecimal discountAmount = BigDecimal.ZERO;
        BigDecimal discountPercent = BigDecimal.ZERO;
        if (voucher != null && voucherEligibleAmount.compareTo(BigDecimal.ZERO) > 0
                && (voucher.getMinOrderAmount() == null || voucherEligibleAmount.compareTo(voucher.getMinOrderAmount()) >= 0)) {
            Map<String, BigDecimal> calc = calculateDiscount(voucherEligibleAmount, voucher);
            discountAmount = voucherEligibleAmount.subtract(calc.get("finalAmount")).max(BigDecimal.ZERO);
            discountPercent = calc.get("discountPercent");
        } else {
            voucher = null;
        }

        BigDecimal finalAmount = totalAmount.subtract(discountAmount).max(BigDecimal.ZERO);

        orderDetail.setVoucher(voucher);
        orderDetail.setTotalAmount(totalAmount);
        orderDetail.setDiscountPercent(discountPercent);
        orderDetail.setFinalAmount(finalAmount);
        orderDetailRepository.save(orderDetail);

        booking.setOrderDetail(orderDetail);
        booking.setVoucher(voucher);
        booking.setTotalAmount(totalAmount);
        booking.setDiscountAmount(discountAmount);
        booking.setFinalAmount(finalAmount);
    }

    private Voucher validateVoucher(String code) {
        Voucher voucher = voucherRepository.findByCode(code)
                .orElseThrow(() -> new RuntimeException("Mã Voucher không tồn tại!"));
        if (Boolean.FALSE.equals(voucher.getIsActive())) {
            throw new RuntimeException("Mã Voucher đã bị khóa!");
        }
        if (voucher.getStartDate() != null && LocalDateTime.now().isBefore(voucher.getStartDate())) {
            throw new RuntimeException("Chưa tới thời gian sử dụng Voucher này!");
        }
        if (voucher.getEndDate() != null && LocalDateTime.now().isAfter(voucher.getEndDate())) {
            throw new RuntimeException("Mã Voucher đã hết hạn!");
        }
        if (voucher.getUsageLimit() != null && voucher.getUsedCount() != null && voucher.getUsedCount() >= voucher.getUsageLimit()) {
            throw new RuntimeException("Mã Voucher đã hết lượt sử dụng!");
        }
        return voucher;
    }

    private Map<String, BigDecimal> calculateDiscount(BigDecimal eligibleAmount, Voucher voucher) {
        BigDecimal discountAmount;
        BigDecimal discountPercent = BigDecimal.ZERO;
        String type = voucher.getDiscountType() != null ? voucher.getDiscountType().name().toUpperCase() : "";

        if (type.contains("PERCENT") || type.contains("PHAN_TRAM")) {
            discountAmount = eligibleAmount.multiply(voucher.getDiscountValue())
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            if (voucher.getMaxDiscountAmount() != null && voucher.getMaxDiscountAmount().compareTo(BigDecimal.ZERO) > 0
                    && discountAmount.compareTo(voucher.getMaxDiscountAmount()) > 0) {
                discountAmount = voucher.getMaxDiscountAmount();
            }
            discountPercent = voucher.getDiscountValue();
        } else {
            discountAmount = voucher.getDiscountValue() != null ? voucher.getDiscountValue() : BigDecimal.ZERO;
        }

        BigDecimal finalAmount = eligibleAmount.subtract(discountAmount).max(BigDecimal.ZERO);
        return Map.of("finalAmount", finalAmount, "discountPercent", discountPercent);
    }

    public CashierBookingResponse mapToBookingResponse(Booking b) {
        User customer = b.getCustomer();
        CoffeeTable table = b.getTable();
        OrderDetail preOrder = b.getOrderDetail();

        String customerName = (b.getCustomerName() != null && !b.getCustomerName().isBlank())
                ? b.getCustomerName()
                : (customer != null ? customer.getFullName() : null);

        String customerPhone = (b.getCustomerPhone() != null && !b.getCustomerPhone().isBlank())
                ? b.getCustomerPhone()
                : (customer != null ? customer.getPhone() : null);

        String customerEmail = (customer != null && customer.getEmail() != null && !customer.getEmail().isBlank())
                ? customer.getEmail()
                : extractEmailFromNote(b.getNote());

        List<CashierBookingResponse.BookingOrderedItem> orderedItems = new ArrayList<>();
        if (preOrder != null) {
            List<OrderDetailItem> dItems = orderItemRepository.findByOrderDetail_Id(preOrder.getId()).stream()
                    .filter(i -> i.getStatus() != OrderItemStatus.IN_CART)
                    .collect(Collectors.toList());

            Map<Integer, List<CashierBookingResponse.BookingItemTopping>> toppingMap = fetchDetailItemToppings(
                    dItems.stream().map(OrderDetailItem::getId).collect(Collectors.toList())
            );

            for (OrderDetailItem item : dItems) {
                BigDecimal price = item.getPrice() != null ? item.getPrice() : BigDecimal.ZERO;
                int qty = item.getQuantity() != null ? item.getQuantity() : 1;
                String displayName = (item.getCombo() != null && item.getCombo().getName() != null)
                        ? item.getCombo().getName()
                        : (item.getProduct() != null ? item.getProduct().getName() : "Sản phẩm");

                orderedItems.add(CashierBookingResponse.BookingOrderedItem.builder()
                        .itemId(item.getId())
                        .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                        .comboId(item.getCombo() != null ? item.getCombo().getId() : null)
                        .isCombo(item.getCombo() != null)
                        .productName(displayName)
                        .sizeName(item.getSizeName() != null ? item.getSizeName() : "Tiêu chuẩn")
                        .quantity(qty)
                        .price(price)
                        .subTotal(price.multiply(BigDecimal.valueOf(qty)))
                        .note(item.getNote())
                        .status(item.getStatus() != null ? item.getStatus().name() : OrderItemStatus.PENDING.name())
                        .toppings(toppingMap.getOrDefault(item.getId(), Collections.emptyList()))
                        .build());
            }
        }

        return CashierBookingResponse.builder()
                .id(b.getId())
                .bookingTime(b.getBookingTime())
                .expectedEndTime(b.getExpectedEndTime())
                .createdAt(b.getCreatedAt())
                .numberOfPeople(b.getNumberOfPeople())
                .status(b.getStatus() != null ? b.getStatus().name() : BookingStatus.PENDING.name())
                .groupBookingId(b.belongsToGroup() ? bookingSupport.groupLeader(b).getId() : null)
                .groupTables(b.belongsToGroup() ? bookingSupport.describeGroup(b) : List.of())
                .note(b.getNote())
                .cancelReason(b.getCancelReason())
                .tableId(table != null ? table.getId() : null)
                .tableName(table != null ? table.getTableName() : "Chưa xếp bàn")
                .areaName(table != null && table.getArea() != null ? table.getArea().getAreaName() : null)
                .tableCapacity(table != null ? table.getCapacity() : null)
                .customerId(customer != null ? customer.getId() : null)
                .isLinkedAccount(customer != null)
                .customerName(customerName)
                .customerPhone(customerPhone)
                .customerEmail(customerEmail)
                .customerMembershipRank(customer != null ? orderSupport.customerMembershipRank(customer) : null)
                .isPrepaid(b.getIsPrepaid())
                .isLocked(b.getIsLocked())
                .paymentStatus(b.getPaymentStatus() != null ? b.getPaymentStatus().name() : PaymentStatus.UNPAID.name())
                .paymentMethod(b.getPaymentMethod() != null ? b.getPaymentMethod().name() : null)
                .paypalOrderId(b.getPaypalOrderId())
                .totalAmount(b.getTotalAmount() != null ? b.getTotalAmount() : BigDecimal.ZERO)
                .discountAmount(b.getDiscountAmount() != null ? b.getDiscountAmount() : BigDecimal.ZERO)
                .finalAmount(b.getFinalAmount() != null ? b.getFinalAmount() : BigDecimal.ZERO)
                .voucherCode(b.getVoucher() != null ? b.getVoucher().getCode() : null)
                .hasPendingItemUpdate(b.getHasPendingItemUpdate())
                .pendingUpdatePayload(b.getPendingUpdatePayload())
                .orderDetailId(preOrder != null ? preOrder.getId() : null)
                .orderedItems(orderedItems)
                .build();
    }

    private Map<Integer, List<CashierBookingResponse.BookingItemTopping>> fetchDetailItemToppings(List<Integer> itemIds) {
        if (itemIds == null || itemIds.isEmpty()) return Collections.emptyMap();
        try {
            @SuppressWarnings("unchecked")
            List<Object[]> rows = entityManager.createNativeQuery(
                    "SELECT order_detail_item_id, topping_id, topping_name, price, quantity " +
                    "FROM order_detail_item_toppings WHERE order_detail_item_id IN (:ids)")
                    .setParameter("ids", itemIds)
                    .getResultList();

            Map<Integer, List<CashierBookingResponse.BookingItemTopping>> map = new HashMap<>();
            for (Object[] r : rows) {
                Integer itemId = ((Number) r[0]).intValue();
                map.computeIfAbsent(itemId, k -> new ArrayList<>()).add(
                        CashierBookingResponse.BookingItemTopping.builder()
                                .toppingId(r[1] != null ? ((Number) r[1]).intValue() : null)
                                .toppingName(r[2] != null ? String.valueOf(r[2]) : "")
                                .price(r[3] != null ? new BigDecimal(String.valueOf(r[3])) : BigDecimal.ZERO)
                                .quantity(r[4] != null ? ((Number) r[4]).intValue() : 1)
                                .build()
                );
            }
            return map;
        } catch (Exception e) {
            return Collections.emptyMap();
        }
    }

    private String extractEmailFromNote(String note) {
        if (note == null || note.isBlank()) return null;
        Matcher matcher = Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}").matcher(note);
        return matcher.find() ? matcher.group() : null;
    }
}
