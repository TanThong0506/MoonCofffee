package danang_coffee_api.service.customer;

import danang_coffee_api.exception.TableAlreadyBookedException;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import danang_coffee_api.dto.request.public_api.CancelBookingRequest;
import danang_coffee_api.dto.request.public_api.CreateBookingRequest;
import danang_coffee_api.dto.request.public_api.UpdateBookingRequest;
import danang_coffee_api.dto.response.TableQRStatusResponse;
import danang_coffee_api.dto.response.customer.CustomerHistoryPage;
import danang_coffee_api.dto.response.customer.CustomerCheckedInTable;
import danang_coffee_api.dto.response.public_api.BookingResponse;
import danang_coffee_api.dto.response.public_api.CoffeeTableDTO;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.Combo;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderDetailItemTopping;
import danang_coffee_api.entity.Product;
import danang_coffee_api.entity.ProductSize;
import danang_coffee_api.entity.Topping;
import danang_coffee_api.entity.User;
import danang_coffee_api.service.public_api.PublicOrderSupport;
import danang_coffee_api.entity.Voucher;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailItemToppingRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import danang_coffee_api.repository.ProductRepository;
import danang_coffee_api.repository.ProductSizeRepository;
import danang_coffee_api.repository.ToppingRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.repository.VoucherRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.public_api.OrderPaymentService;
import danang_coffee_api.service.ProductStockService;
import org.springframework.transaction.annotation.Isolation;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import danang_coffee_api.service.VoucherLineTotals;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service("customerBookingService")
@RequiredArgsConstructor
public class BookingService {

    private final BookingRepository bookingRepository;
    private final CoffeeTableRepository coffeeTableRepository;
    private final UserRepository userRepository;
    private final ProductRepository productRepository;
    private final ProductSizeRepository productSizeRepository;
    private final ToppingRepository toppingRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderDetailItemToppingRepository orderDetailItemToppingRepository;
    private final VoucherRepository voucherRepository;
    private final ObjectMapper objectMapper;
    private final AuditLogService auditLogService;
    @PersistenceContext
    private EntityManager entityManager;
    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("HH:mm dd/MM/yyyy");
    private static final int PAYPAL_HOLD_TIMEOUT_MINUTES = 15;
    private final BookingSupport bookingSupport;
    private final PublicOrderSupport orderSupport;
    private final OrderPaymentService paymentService;
    private final ProductStockService stock;

    @Transactional(readOnly = true)
    public List<CoffeeTableDTO> getAvailableTablesForBooking(LocalDateTime requestedTime) {
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime targetTime = (requestedTime != null) ? requestedTime : now;

        List<CoffeeTable> tables = coffeeTableRepository.findByDeletedAtIsNull();
        List<CoffeeTableDTO> result = new ArrayList<>();

        for (CoffeeTable table : tables) {
            boolean canBook = true;
            LocalDateTime availableFrom = now;
            String reason = null;

            if (table.getStatus() == TableStatus.OUT_OF_SERVICE) {
                canBook = false;
                reason = "Bàn hiện đang tạm ngưng phục vụ";
            }

            if (canBook && bookingSupport.isTableBookingConflict(table.getId(), targetTime, null)) {
                canBook = false;
                reason = "Hai lịch đặt cùng bàn phải cách nhau ít nhất 4 tiếng";
            }

            String areaName = (table != null && table.getArea() != null)
                    ? (table.getArea().getAreaName() != null ? table.getArea().getAreaName() : table.getArea().getName())
                    : null;

            result.add(CoffeeTableDTO.builder()
                    .id(table.getId())
                    .tableName(table.getTableName())
                    .capacity(table.getCapacity())
                    .status(table.getStatus() != null ? table.getStatus().name() : "EMPTY")
                    .areaId(table.getArea() != null ? table.getArea().getId() : null)
                    .areaName(areaName)
                    .canBook(canBook)
                    .availableFrom(availableFrom)
                    .unavailableReason(reason)
                    .build());
        }

        return result;
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public BookingResponse createBooking(Long customerId, CreateBookingRequest request) {
        List<Integer> requested = request.getTableIds();
        if (requested == null) requested = request.getTableId() == null ? List.of() : List.of(request.getTableId());
        if (requested.isEmpty() || requested.stream().anyMatch(id -> id == null || id < 1)
                || requested.stream().distinct().count() != requested.size()) {
            throw new IllegalArgumentException("Vui lòng chọn các bàn hợp lệ và mỗi bàn chỉ chọn một lần.");
        }
        if (request.getBookingTime() == null) {
            throw new RuntimeException("Vui lòng chọn ngày giờ đặt bàn!");
        }

        LocalDateTime now = LocalDateTime.now();
        if (!request.getBookingTime().isAfter(now)) {
            throw new RuntimeException("Không thể đặt bàn cho thời điểm trong quá khứ! Vui lòng chọn giờ hẹn trong tương lai.");
        }

        List<CoffeeTable> tables = new ArrayList<>();
        for (Integer id : requested.stream().sorted().toList()) {
            CoffeeTable selected = coffeeTableRepository.findById(id).filter(CoffeeTable::isActive)
                    .orElseThrow(() -> new IllegalArgumentException("Bàn #" + id + " không còn phục vụ."));
            entityManager.refresh(selected, LockModeType.PESSIMISTIC_WRITE);
            if (!selected.isActive() || selected.getStatus() == TableStatus.OUT_OF_SERVICE) {
                throw new IllegalStateException(selected.getTableName() + " hiện không phục vụ. Vui lòng chọn bàn khác.");
            }
            if (bookingSupport.isTableBookingConflict(id, request.getBookingTime(), null)) {
                throw TableAlreadyBookedException.forBooking(selected.getTableName());
            }
            tables.add(selected);
        }
        CoffeeTable table = tables.get(0);
        boolean group = tables.size() > 1;
        int seats = tables.stream().mapToInt(t -> t.getCapacity() == null ? 2 : t.getCapacity()).sum();
        int guests = request.getNumberOfPeople() == null ? seats : request.getNumberOfPeople();
        if (guests < 1 || guests > seats) throw new IllegalArgumentException("Tổng sức chứa của các bàn đã chọn là " + seats + " khách.");
        if (group && (table.getArea() == null || tables.stream().anyMatch(t -> t.getArea() == null
                || !Objects.equals(t.getArea().getId(), table.getArea().getId())))) {
            throw new IllegalArgumentException("Vui lòng chọn các bàn trong cùng một khu vực.");
        }
        User customer = userRepository.findById(customerId)
                .orElseThrow(() -> new RuntimeException("Khách hàng không tồn tại!"));

        String paymentStr = request.getPaymentMethod() != null
                ? request.getPaymentMethod().name()
                : "CASH";

        if (!paymentStr.equals("CASH") && !paymentStr.equals("PAYPAL")) {
            throw new RuntimeException("Chỉ chấp nhận thanh toán trước 100% qua PayPal hoặc thanh toán tiền mặt tại quán!");
        }
        PaymentMethod paymentMethod = PaymentMethod.valueOf(paymentStr);

        boolean hasItems = request.getItems() != null && !request.getItems().isEmpty();
        boolean hasVoucher = request.getVoucherCode() != null && !request.getVoucherCode().isBlank();
        if (hasVoucher && !hasItems) {
            throw new IllegalArgumentException("Cần có món đặt trước đủ điều kiện để áp dụng voucher.");
        }
        if (paymentMethod == PaymentMethod.PAYPAL && !hasItems) {
            throw new RuntimeException("Đặt bàn không kèm món trước vui lòng chọn thanh toán tiền mặt tại quán!");
        }

        BigDecimal totalAmount = BigDecimal.ZERO;
        BigDecimal discountAmount = BigDecimal.ZERO;
        BigDecimal finalAmount = BigDecimal.ZERO;
        Voucher appliedVoucher = null;
        OrderDetail orderDetail = null;

        if (hasItems) {
            orderDetail = new OrderDetail();
            orderDetail.setCustomer(customer);
            orderDetail.setTable(table);
            orderDetail.setOrderType(OrderType.BOOKING);
            orderDetail.setStartTime(request.getBookingTime());
            orderDetail.setNote(request.getNote());
            orderDetail.setPaymentMethod(paymentMethod);
            orderDetail.setPaymentStatus(PaymentStatus.UNPAID);
            orderDetail.setTotalAmount(BigDecimal.ZERO);
            orderDetail.setFinalAmount(BigDecimal.ZERO);
            orderDetail = orderDetailRepository.save(orderDetail);

            VoucherLineTotals totals = persistBookingOrderItems(orderDetail, request.getItems());
            totalAmount = totals.total();

            if (hasVoucher) {
                appliedVoucher = validateAndGetVoucher(request.getVoucherCode(), totals);
                orderSupport.validateVoucherEligibilityForCustomer(appliedVoucher, customer);
                discountAmount = calculateVoucherDiscount(appliedVoucher, totals.eligible(appliedVoucher));
            }

            finalAmount = totalAmount.subtract(discountAmount).max(BigDecimal.ZERO);
            if (paymentMethod == PaymentMethod.PAYPAL && finalAmount.signum() <= 0) {
                throw new IllegalArgumentException("Đơn đặt bàn không còn số tiền cần trả qua PayPal. Hãy gửi yêu cầu đặt bàn để quán duyệt.");
            }

            orderDetail.setTotalAmount(totalAmount);
            orderDetail.setFinalAmount(finalAmount);
            orderDetail.setVoucher(appliedVoucher);
            orderDetailRepository.save(orderDetail);
        }

        Booking booking = Booking.builder()
                .table(table)
                .customer(customer)
                .customerName(customer.getFullName())
                .customerPhone(customer.getPhone())
                .bookingTime(request.getBookingTime())
                .expectedEndTime(request.getBookingTime().plusHours(2))
                .numberOfPeople(guests)
                .groupSize(group ? tables.size() : null)
                .note(request.getNote())
                .isPrepaid(false)
                .paymentMethod(paymentMethod)
                .paymentStatus(PaymentStatus.UNPAID)
                .status(BookingStatus.PENDING)
                .isLocked(false)
                .isReminded(false)
                .totalAmount(totalAmount)
                .discountAmount(discountAmount)
                .finalAmount(finalAmount)
                .voucher(appliedVoucher)
                .orderDetail(orderDetail)
                .build();

        Booking savedBooking = bookingRepository.save(booking);
        if (group) {
            bookingRepository.saveAll(tables.subList(1, tables.size()).stream().map(other -> Booking.builder()
                    .groupBooking(savedBooking).table(other).customer(customer)
                    .customerName(customer.getFullName()).customerPhone(customer.getPhone())
                    .bookingTime(booking.getBookingTime()).expectedEndTime(booking.getExpectedEndTime())
                    .note(request.getNote()).paymentMethod(paymentMethod).build()).toList());
        }
        String bookedTables = tables.stream().map(CoffeeTable::getTableName).collect(java.util.stream.Collectors.joining(", "));

        // Chỉ ghi log & thông báo nhân viên duyệt nếu chọn tiền mặt (CASH)
        // Nếu PAYPAL -> đợi thanh toán thành công mới ghi log & tự động duyệt
        if (paymentMethod == PaymentMethod.CASH) {
            String actorName = bookingSupport.getUserDisplayName(customer);
            String timeStr = request.getBookingTime().format(TIME_FMT);
            String typeSuffix = hasItems ? " (Kèm đặt món trước)" : " (Chỉ đặt bàn)";

            auditLogService.logTwoWay(
                    "CUSTOMER_CREATE_BOOKING",
                    "bookings",
                    savedBooking.getId(),
                    null,
                    "Khách hàng (" + actorName + ") đã tạo đơn đặt bàn #" + savedBooking.getId()
                            + " tại " + bookedTables + " lúc " + timeStr + typeSuffix,
                    "Bạn đã gửi yêu cầu đặt " + bookedTables + " lúc " + timeStr + typeSuffix,
                    null
            );

            bookingSupport.notifyStaff(
                    "NEW_BOOKING",
                    "Có yêu cầu đặt bàn mới tại " + bookedTables
                            + " lúc " + timeStr
                            + (hasItems ? " (Kèm đặt món trước - Chờ duyệt)" : " (Chỉ đặt bàn - Chờ duyệt)")
            );
        }

        return bookingSupport.buildFullBookingResponse(savedBooking);
    }

    public enum HistoryTimeFilter { ALL, UPCOMING, PAST }

    @Transactional(readOnly = true)
    public List<CustomerCheckedInTable> getCheckedInTables(Long customerId) {
        return coffeeTableRepository.findCheckedInTables(customerId);
    }

    @Transactional(readOnly = true)
    public CustomerHistoryPage<BookingResponse> getMyBookings(
            Long customerId, int page, HistoryTimeFilter time, BookingStatus status) {
        Boolean past = switch (time) {
            case ALL -> null;
            case UPCOMING -> false;
            case PAST -> true;
        };
        var bookings = bookingRepository.findCustomerHistory(
                customerId, PaymentMethod.PAYPAL, PaymentStatus.FULLY_PAID, status, past, LocalDateTime.now(),
                List.of(BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.REJECTED),
                CustomerHistoryPage.request(page));
        return CustomerHistoryPage.from(bookings.map(bookingSupport::buildFullBookingResponse));
    }

    @Transactional(readOnly = true)
    public Optional<BookingResponse> getUpcomingReminder(Long customerId) {
        LocalDateTime now = LocalDateTime.now();
        return bookingRepository
                .findFirstByCustomerIdAndGroupBookingIsNullAndStatusAndBookingTimeGreaterThanAndBookingTimeLessThanEqualOrderByBookingTimeAscIdAsc(
                        customerId, BookingStatus.APPROVED, now, now.plusMinutes(15))
                .filter(booking -> !booking.isUnpaidPayPalBooking())
                .map(booking -> {
                    CoffeeTable table = booking.getTable();
                    return BookingResponse.builder()
                            .bookingId(booking.getId())
                            .bookingTime(booking.getBookingTime())
                            .tableId(table == null ? null : table.getId())
                            .tableName(table == null ? null : table.getTableName())
                            .build();
                });
    }

    @Transactional(readOnly = true)
    public BookingResponse getBookingDetail(Integer bookingId, Long customerId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn đặt bàn!"));

        if (!booking.getCustomer().getId().equals(customerId)) {
            throw new RuntimeException("Bạn không có quyền xem đơn đặt bàn này!");
        }
        return bookingSupport.buildFullBookingResponse(booking);
    }

    @Transactional
    public BookingResponse requestCancelBooking(Integer bookingId, Long customerId, CancelBookingRequest request) {
        Booking booking = bookingSupport.groupLeader(bookingRepository.findById(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn đặt bàn!")));
        List<Booking> group = bookingSupport.groupMembers(booking);

        bookingSupport.lockGroupTables(group);
        if (booking.getOrderDetail() != null) entityManager.refresh(booking.getOrderDetail(), LockModeType.PESSIMISTIC_WRITE);
        group.forEach(member -> entityManager.refresh(member, LockModeType.PESSIMISTIC_WRITE));

        if (!booking.getCustomer().getId().equals(customerId)) {
            throw new RuntimeException("Bạn không có quyền thao tác trên đơn đặt bàn này!");
        }

        PaymentStatus payStatus = bookingSupport.resolveBookingPaymentStatus(booking);

        if (group.stream().anyMatch(member -> member.getStatus() == BookingStatus.COMPLETED)) {
            throw new RuntimeException("Đơn đặt bàn đã check-in nhận bàn, không thể gửi yêu cầu hủy!");
        }
        if (booking.getStatus() == BookingStatus.CANCELLED || booking.getStatus() == BookingStatus.REJECTED) {
            throw new RuntimeException("Đơn đặt bàn này đã bị hủy hoặc từ chối trước đó!");
        }
        if (booking.getStatus() == BookingStatus.CANCEL_REQUESTED) {
            throw new RuntimeException("Bạn đã gửi yêu cầu hủy rồi, vui lòng đợi nhân viên xác nhận!");
        }

        String reason = (request != null && request.getCancelReason() != null && !request.getCancelReason().isBlank())
                ? request.getCancelReason().trim()
                : "Khách hàng yêu cầu hủy lịch đặt bàn";

        if (booking.getPaymentMethod() == PaymentMethod.PAYPAL && payStatus != PaymentStatus.PAID) {
            if (booking.getOrderDetail() != null && booking.getOrderDetail().getPaypalOrderId() != null) {
                paymentService.cancelOrderPayment(booking.getOrderDetail().getId(), reason);
                return bookingSupport.buildFullBookingResponse(booking);
            }
            BookingResponse snapshot = bookingSupport.buildFullBookingResponse(booking);
            snapshot.setStatus(BookingStatus.CANCELLED.name());
            snapshot.setCancelReason(reason);
            bookingSupport.purgeUnpaidPayPalBookingEntity(booking);
            return snapshot;
        }

        group.forEach(member -> {
            if (member.getStatus() == BookingStatus.APPROVED) member.setIsLocked(true);
            member.setStatus(BookingStatus.CANCEL_REQUESTED);
            member.setCancelReason(reason);
        });
        Booking saved = bookingRepository.save(booking);

        String actorName = bookingSupport.getUserDisplayName(booking.getCustomer());
        String tableName = booking.getTable() != null ? booking.getTable().getTableName() : "Bàn đặt";

        auditLogService.logTwoWay(
                "CUSTOMER_REQUEST_CANCEL_BOOKING",
                "bookings",
                saved.getId(),
                null,
                "Khách hàng (" + actorName + ") đã gửi yêu cầu hủy đơn đặt bàn #" + saved.getId()
                        + " (" + tableName + ") - Lý do: " + reason,
                "Bạn đã gửi yêu cầu hủy đơn đặt bàn #" + saved.getId() + " - Lý do: " + reason,
                null
        );

        bookingSupport.notifyStaff(
                "BOOKING_CANCEL_REQUESTED",
                "Khách " + booking.getCustomerName() + " yêu cầu HỦY đơn đặt bàn #" + booking.getId()
                        + " (" + tableName + "). Lý do: " + reason
        );

        return bookingSupport.buildFullBookingResponse(saved);
    }

    @Transactional(isolation = Isolation.READ_COMMITTED)
    public BookingResponse requestUpdateBooking(Integer bookingId, Long customerId, UpdateBookingRequest request) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy đơn đặt bàn!"));
        if (booking.belongsToGroup()) throw new IllegalStateException("Để đổi bàn hoặc giờ của cả nhóm, vui lòng yêu cầu hủy lịch rồi đặt lại.");

        if (booking.getTable() != null) entityManager.refresh(booking.getTable(), LockModeType.PESSIMISTIC_WRITE);
        if (booking.getOrderDetail() != null) entityManager.refresh(booking.getOrderDetail(), LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(booking, LockModeType.PESSIMISTIC_WRITE);

        if (!booking.getCustomer().getId().equals(customerId)) {
            throw new RuntimeException("Bạn không có quyền cập nhật đơn đặt bàn này!");
        }

        if (booking.getOrderDetail() != null && booking.getOrderDetail().getPaypalOrderId() != null)
            throw new IllegalStateException("Booking đang chờ PayPal; không thể thay đổi thông tin thanh toán!");

        PaymentStatus payStatus = bookingSupport.resolveBookingPaymentStatus(booking);

        if (Boolean.TRUE.equals(booking.getIsLocked())
                || Boolean.TRUE.equals(booking.getIsPrepaid())
                || booking.getPreparationReleasedAt() != null
                || payStatus == PaymentStatus.PAID) {
            throw new RuntimeException("Đơn đặt bàn đã thanh toán qua PayPal đã được hệ thống ghi nhận cố định và không thể thay đổi!");
        }
        if (booking.getStatus() == BookingStatus.COMPLETED
                || booking.getStatus() == BookingStatus.CANCELLED
                || booking.getStatus() == BookingStatus.REJECTED
                || booking.getStatus() == BookingStatus.CANCEL_REQUESTED) {
            throw new RuntimeException("Trạng thái đơn hiện tại không thể cập nhật!");
        }

        LocalDateTime now = LocalDateTime.now();

        LocalDateTime targetTime = (request.getBookingTime() != null)
                ? request.getBookingTime()
                : booking.getBookingTime();

        if (!targetTime.isAfter(now)) {
            throw new RuntimeException("Thời gian đặt bàn không được nằm trong quá khứ!");
        }

        Integer targetTableId = (request.getTableId() != null)
                ? request.getTableId()
                : booking.getTable().getId();

        CoffeeTable targetTable = coffeeTableRepository.findById(targetTableId).filter(CoffeeTable::isActive)
                .orElseThrow(() -> new RuntimeException("Bàn hoặc khu vực bạn chọn không tồn tại!"));

        boolean isTableChanged = !targetTable.getId().equals(booking.getTable().getId());
        boolean isTimeChanged = !targetTime.equals(booking.getBookingTime());

        if (isTableChanged || isTimeChanged) {
            if (targetTable.getStatus() == TableStatus.OUT_OF_SERVICE) {
                throw new RuntimeException("Bàn " + targetTable.getTableName() + " hiện đang tạm ngưng phục vụ!");
            }

            entityManager.refresh(targetTable, LockModeType.PESSIMISTIC_WRITE);
            if (!targetTable.isActive()) throw new IllegalArgumentException("Bàn này không còn phục vụ.");

            if (bookingSupport.isTableBookingConflict(targetTable.getId(), targetTime, booking.getId())) {
                throw TableAlreadyBookedException.forBooking(targetTable.getTableName());
            }
        }

        String actorName = bookingSupport.getUserDisplayName(booking.getCustomer());
        String timeStr = targetTime.format(TIME_FMT);

        // TRƯỜNG HỢP A: Đơn đang PENDING (chưa duyệt) -> cập nhật trực tiếp toàn bộ
        if (booking.getStatus() == BookingStatus.PENDING) {
            booking.setTable(targetTable);
            booking.setBookingTime(targetTime);
            booking.setExpectedEndTime(targetTime.plusHours(2));
            if (request.getNumberOfPeople() != null && request.getNumberOfPeople() > 0) {
                booking.setNumberOfPeople(request.getNumberOfPeople());
            }
            if (request.getNote() != null) {
                booking.setNote(request.getNote());
            }

            List<CreateBookingRequest.BookingItemRequest> updatedItems = extractUpdatedBookingItems(request);
            if (updatedItems != null) {
                rebuildBookingPreOrderItems(booking, targetTable, targetTime, updatedItems);
            } else if (booking.getOrderDetail() != null) {
                booking.getOrderDetail().setTable(targetTable);
                booking.getOrderDetail().setStartTime(targetTime);
                orderDetailRepository.save(booking.getOrderDetail());
            }

            booking.setHasPendingItemUpdate(false);
            booking.setPendingUpdatePayload(null);
            Booking saved = bookingRepository.save(booking);

            if (booking.getPaymentMethod() == PaymentMethod.CASH) {
                auditLogService.logTwoWay(
                        "CUSTOMER_UPDATE_BOOKING",
                        "bookings",
                        saved.getId(),
                        null,
                        "Khách hàng (" + actorName + ") đã cập nhật trực tiếp đơn đặt bàn #" + saved.getId()
                                + " (" + targetTable.getTableName() + " lúc " + timeStr + ")",
                        "Bạn đã cập nhật đơn đặt bàn #" + saved.getId()
                                + " (" + targetTable.getTableName() + " lúc " + timeStr + ")",
                        null
                );

                String areaLabel = (targetTable.getArea() != null)
                        ? " - " + (targetTable.getArea().getAreaName() != null ? targetTable.getArea().getAreaName() : targetTable.getArea().getName())
                        : "";
                bookingSupport.notifyStaff(
                        "BOOKING_UPDATED",
                        "Khách " + booking.getCustomerName() + " đã cập nhật đơn đặt bàn #"
                                + booking.getId() + " sang " + targetTable.getTableName() + areaLabel
                                + " lúc " + timeStr + " (Chờ duyệt)"
                );
            }

            return bookingSupport.buildFullBookingResponse(saved);
        }

        // TRƯỜNG HỢP B: Đơn đã APPROVED (thanh toán tại quán) -> Lưu payload chờ nhân viên duyệt
        List<CreateBookingRequest.BookingItemRequest> proposedItems = extractUpdatedBookingItems(request);
        if (proposedItems != null) {
            stock.requireAvailable(stockLines(proposedItems),
                    booking.getOrderDetail() == null ? null : booking.getOrderDetail().getId());
        }
        try {
            request.setTableId(targetTable.getId());
            request.setBookingTime(targetTime);
            String payloadJson = objectMapper.writeValueAsString(request);

            booking.setHasPendingItemUpdate(true);
            booking.setPendingUpdatePayload(payloadJson);
            Booking saved = bookingRepository.save(booking);

            auditLogService.logTwoWay(
                    "CUSTOMER_REQUEST_UPDATE_BOOKING",
                    "bookings",
                    saved.getId(),
                    null,
                    "Khách hàng (" + actorName + ") đã gửi yêu cầu cập nhật đơn đặt bàn #" + saved.getId()
                            + " (" + targetTable.getTableName() + " lúc " + timeStr + ")",
                    "Bạn đã gửi yêu cầu cập nhật đơn đặt bàn #" + saved.getId()
                            + " (" + targetTable.getTableName() + " lúc " + timeStr + ")",
                    null
            );

            String areaLabel = (targetTable.getArea() != null)
                    ? " - " + (targetTable.getArea().getAreaName() != null ? targetTable.getArea().getAreaName() : targetTable.getArea().getName())
                    : "";
            bookingSupport.notifyStaff(
                    "BOOKING_UPDATE_REQUESTED",
                    "Khách " + booking.getCustomerName() + " gửi yêu cầu CẬP NHẬT đơn đặt bàn #"
                            + booking.getId() + " (" + targetTable.getTableName() + areaLabel
                            + " lúc " + timeStr + ")!"
            );

            return bookingSupport.buildFullBookingResponse(saved);
        } catch (Exception e) {
            throw new RuntimeException("Không thể xử lý yêu cầu cập nhật đặt bàn: " + e.getMessage());
        }
    }

    @Transactional(readOnly = true)
    public String checkInBooking(Integer bookingId, Long customerId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đơn đặt bàn."));
        if (booking.getCustomer() == null || !Objects.equals(booking.getCustomer().getId(), customerId)) {
            throw new org.springframework.security.access.AccessDeniedException("Bạn không có quyền xem đặt bàn này.");
        }
        throw new IllegalStateException("Vui lòng nhờ nhân viên xác nhận check-in khi đến quán.");
    }

    @Transactional(readOnly = true)
    public TableQRStatusResponse checkTableStatusByQR(Integer tableId) {
        return bookingSupport.getTableOrderAvailability(tableId, LocalDateTime.now());
    }

    @Scheduled(cron = "0 * * * * *")
    @Transactional
    public void remindUpcomingBookings() {
        LocalDateTime now = LocalDateTime.now();
        List<Booking> dueBookings = bookingRepository.findByStatusAndIsRemindedFalseAndBookingTimeBetween(
                BookingStatus.APPROVED, now, now.plusMinutes(BookingSupport.CUSTOMER_REMINDER_MINUTES)
        );

        for (Booking b : dueBookings) {
            if (b.getCustomer() == null || b.isUnpaidPayPalBooking()) continue;
            b.setIsReminded(true);
            bookingRepository.save(b);
            bookingSupport.notifyBookingReminder(b);
        }
    }

    @Scheduled(fixedRate = 60000)
    @Transactional
    public void autoCancelExpiredUnpaidPayPalBookings() {
        LocalDateTime expireThreshold = LocalDateTime.now().minusMinutes(PAYPAL_HOLD_TIMEOUT_MINUTES);
        List<Booking> allBookings = bookingRepository.findAll();

        for (Booking b : allBookings) {
            if (b.getStatus() == BookingStatus.PENDING
                    && b.getPaymentMethod() == PaymentMethod.PAYPAL
                    && b.getCreatedAt() != null
                    && b.getCreatedAt().isBefore(expireThreshold)) {
                PaymentStatus payStatus = bookingSupport.resolveBookingPaymentStatus(b);

                if (payStatus != PaymentStatus.PAID) {
                    bookingSupport.purgeUnpaidPayPalBookingEntity(b);
                }
            }
        }
    }

    @Scheduled(fixedRate = 120000)
    @Transactional
    public void autoCancelNoShowBookings() {
        LocalDateTime deadline = LocalDateTime.now().minusMinutes(BookingSupport.HOLD_AFTER_MINUTES);
        List<Booking> noShowBookings = bookingRepository.findByStatusInAndBookingTimeBefore(
                List.of(BookingStatus.APPROVED, BookingStatus.PENDING, BookingStatus.CANCEL_REQUESTED),
                deadline
        );

        for (Booking b : noShowBookings) {
            CoffeeTable table = b.getTable();
            if (table != null) entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
            entityManager.refresh(b, LockModeType.PESSIMISTIC_WRITE);
            if (!List.of(BookingStatus.APPROVED, BookingStatus.PENDING, BookingStatus.CANCEL_REQUESTED).contains(b.getStatus())
                    || !b.getBookingTime().isBefore(deadline)) continue;
            if (b.isUnpaidPayPalBooking()) {
                bookingSupport.purgeUnpaidPayPalBookingEntity(b);
                continue;
            }

            b.setStatus(BookingStatus.CANCELLED);
            if (b.getCancelReason() == null || b.getCancelReason().isBlank()) {
                b.setCancelReason("Tự động hủy do quá giờ hẹn " + BookingSupport.HOLD_AFTER_MINUTES + " phút khách chưa check-in");
            }

            if (table != null && table.getStatus() == TableStatus.RESERVED) {
                table.setStatus(TableStatus.EMPTY);
                table.setSessionStartTime(null);
                coffeeTableRepository.save(table);
            }

            bookingRepository.save(b);
            bookingSupport.notifyBookingCalendar();
        }
    }

    private List<CreateBookingRequest.BookingItemRequest> extractUpdatedBookingItems(UpdateBookingRequest request) {
        try {
            JsonNode root = objectMapper.valueToTree(request);
            JsonNode itemsNode = root.has("items") && !root.get("items").isNull()
                    ? root.get("items")
                    : (root.has("preOrderItems") && !root.get("preOrderItems").isNull()
                        ? root.get("preOrderItems")
                        : null);
            if (itemsNode != null && itemsNode.isArray()) {
                return objectMapper.convertValue(
                        itemsNode,
                        new TypeReference<List<CreateBookingRequest.BookingItemRequest>>() {}
                );
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private void rebuildBookingPreOrderItems(
            Booking booking,
            CoffeeTable table,
            LocalDateTime bookingTime,
            List<CreateBookingRequest.BookingItemRequest> itemsReq
    ) {
        OrderDetail orderDetail = booking.getOrderDetail();
        if (orderDetail != null) {
            orderDetail.getItems().clear();
            orderDetailRepository.flush();
        }

        if (itemsReq.isEmpty()) {
            booking.setVoucher(null);
            booking.setTotalAmount(BigDecimal.ZERO);
            booking.setDiscountAmount(BigDecimal.ZERO);
            booking.setFinalAmount(BigDecimal.ZERO);
            if (orderDetail != null) {
                orderDetail.setVoucher(null);
                orderDetail.setTotalAmount(BigDecimal.ZERO);
                orderDetail.setFinalAmount(BigDecimal.ZERO);
                orderDetailRepository.save(orderDetail);
            }
            return;
        }

        if (orderDetail == null) {
            orderDetail = new OrderDetail();
            orderDetail.setCustomer(booking.getCustomer());
            orderDetail.setOrderType(OrderType.BOOKING);
            orderDetail.setPaymentMethod(booking.getPaymentMethod() != null ? booking.getPaymentMethod() : PaymentMethod.CASH);
            orderDetail.setPaymentStatus(PaymentStatus.UNPAID);
            orderDetail.setTotalAmount(BigDecimal.ZERO);
            orderDetail.setFinalAmount(BigDecimal.ZERO);
        }
        orderDetail.setTable(table);
        orderDetail.setStartTime(bookingTime);
        orderDetail.setNote(booking.getNote());
        orderDetail = orderDetailRepository.save(orderDetail);

        VoucherLineTotals totals = persistBookingOrderItems(orderDetail, itemsReq);
        Voucher voucher = booking.getVoucher();
        if (voucher != null && !meetsVoucherMinimum(voucher, totals.eligible(voucher))) {
            voucher = null;
        }
        BigDecimal discountAmount = voucher == null ? BigDecimal.ZERO : calculateVoucherDiscount(voucher, totals.eligible(voucher));
        BigDecimal finalAmount = totals.total().subtract(discountAmount);

        orderDetail.setVoucher(voucher);
        orderDetail.setTotalAmount(totals.total());
        orderDetail.setFinalAmount(finalAmount);
        orderDetailRepository.save(orderDetail);

        booking.setOrderDetail(orderDetail);
        booking.setVoucher(voucher);
        booking.setTotalAmount(totals.total());
        booking.setDiscountAmount(discountAmount);
        booking.setFinalAmount(finalAmount);
    }

    private List<ProductStockService.Line> stockLines(List<CreateBookingRequest.BookingItemRequest> items) {
        return items.stream().map(item -> ProductStockService.Line.ofRequest(
                item.getProductId(), item.getComboId(), item.getIsCombo(), item.getQuantity())).toList();
    }

    private VoucherLineTotals persistBookingOrderItems(
            OrderDetail orderDetail,
            List<CreateBookingRequest.BookingItemRequest> items
    ) {
        stock.requireAvailable(stockLines(items), orderDetail.getId());
        var totals = new VoucherLineTotals();

        for (CreateBookingRequest.BookingItemRequest itemReq : items) {
            int qty = (itemReq.getQuantity() != null && itemReq.getQuantity() > 0) ? itemReq.getQuantity() : 1;
            Integer comboId = itemReq.getComboId();

            if (comboId != null && itemReq.getProductId() == null) {
                Combo combo = entityManager.find(Combo.class, comboId);
                if (combo == null || combo.getDeletedAt() != null || Boolean.FALSE.equals(combo.getIsAvailable())) {
                    throw new RuntimeException("Combo không tồn tại hoặc hiện tạm hết: " + comboId);
                }
                BigDecimal comboPrice = combo.getComboPrice() != null ? combo.getComboPrice() : BigDecimal.ZERO;

                OrderDetailItem detailItem = new OrderDetailItem();
                detailItem.setOrderDetail(orderDetail);
                detailItem.setCombo(combo);
                detailItem.setQuantity(qty);
                detailItem.setPrice(comboPrice);
                detailItem.setSizeName("Combo");
                detailItem.setNote(itemReq.getNote());
                detailItem.setStatus(OrderItemStatus.PENDING);
                orderDetailItemRepository.save(detailItem);

                BigDecimal lineTotal = comboPrice.multiply(BigDecimal.valueOf(qty));
                totals.add(null, combo, lineTotal);
                continue;
            }

            Product product = productRepository.findById(itemReq.getProductId())
                    .orElseThrow(() -> new RuntimeException("Sản phẩm không tồn tại: " + itemReq.getProductId()));

            if (Boolean.FALSE.equals(product.getIsAvailable())) {
                throw new RuntimeException("Món '" + product.getName() + "' hiện đang tạm hết!");
            }

            String resolvedSizeName = (itemReq.getSizeName() != null && !itemReq.getSizeName().isBlank())
                    ? itemReq.getSizeName().trim()
                    : "Tiêu chuẩn";

            BigDecimal unitDrinkPrice = product.getPrice();
            Optional<ProductSize> sizeOpt = productSizeRepository
                    .findByProduct_IdAndSizeNameIgnoreCase(product.getId(), resolvedSizeName);
            if (sizeOpt.isPresent()) {
                ProductSize ps = sizeOpt.get();
                if (Boolean.FALSE.equals(ps.getIsAvailable())) {
                    throw new RuntimeException("Size " + resolvedSizeName + " của món '" + product.getName() + "' hiện tạm hết!");
                }
                unitDrinkPrice = ps.getPrice();
            }

            OrderDetailItem detailItem = new OrderDetailItem();
            detailItem.setOrderDetail(orderDetail);
            detailItem.setProduct(product);
            detailItem.setQuantity(qty);
            detailItem.setPrice(unitDrinkPrice);
            detailItem.setSizeName(resolvedSizeName);
            detailItem.setNote(itemReq.getNote());
            detailItem.setStatus(OrderItemStatus.PENDING);
            detailItem = orderDetailItemRepository.save(detailItem);

            BigDecimal toppingPerCup = BigDecimal.ZERO;
            if (itemReq.getToppings() != null && !itemReq.getToppings().isEmpty()) {
                List<OrderDetailItemTopping> toppingEntities = new ArrayList<>();
                for (CreateBookingRequest.BookingToppingRequest topReq : itemReq.getToppings()) {
                    if (topReq.getToppingId() == null) continue;
                    Topping topping = toppingRepository.findById(topReq.getToppingId())
                            .orElseThrow(() -> new RuntimeException("Topping không tồn tại: " + topReq.getToppingId()));

                    PublicOrderSupport.requireAvailableTopping(product, topping);

                    int topQty = (topReq.getQuantity() != null && topReq.getQuantity() > 0) ? topReq.getQuantity() : 1;
                    BigDecimal topLinePrice = topping.getPrice().multiply(BigDecimal.valueOf(topQty));
                    toppingPerCup = toppingPerCup.add(topLinePrice);

                    OrderDetailItemTopping itemTopping = new OrderDetailItemTopping();
                    itemTopping.setOrderDetailItem(detailItem);
                    itemTopping.setTopping(topping);
                    itemTopping.setToppingName(topping.getName());
                    itemTopping.setPrice(topping.getPrice());
                    itemTopping.setQuantity(topQty);
                    toppingEntities.add(itemTopping);
                }
                orderDetailItemToppingRepository.saveAll(toppingEntities);
            }

            BigDecimal lineTotal = unitDrinkPrice.add(toppingPerCup).multiply(BigDecimal.valueOf(qty));
            totals.add(product, null, lineTotal);
        }

        return totals;
    }

    private Voucher validateAndGetVoucher(String code, VoucherLineTotals totals) {
        if (totals.eligible(null).signum() <= 0) {
            throw new IllegalArgumentException("Không có món đặt trước đủ điều kiện áp dụng voucher.");
        }
        Voucher voucher = voucherRepository.findByCodeIgnoreCase(code.trim())
                .orElseThrow(() -> new IllegalArgumentException("Mã Voucher không tồn tại!"));
        orderSupport.requireVoucherSlot(voucher, null);
        BigDecimal eligibleAmount = totals.eligible(voucher);
        if (eligibleAmount.signum() <= 0) {
            throw new IllegalArgumentException("Không có món đặt trước đủ điều kiện áp dụng voucher.");
        }

        if (!Boolean.TRUE.equals(voucher.getIsActive())) {
            throw new IllegalArgumentException("Voucher hiện không khả dụng!");
        }
        LocalDateTime now = LocalDateTime.now();
        if (voucher.getStartDate() != null && voucher.getStartDate().isAfter(now)) {
            throw new IllegalArgumentException("Voucher chưa đến thời gian áp dụng!");
        }
        if (voucher.getEndDate() != null && voucher.getEndDate().isBefore(now)) {
            throw new IllegalArgumentException("Voucher đã hết hạn!");
        }
        if (voucher.getUsageLimit() != null && voucher.getUsedCount() != null
                && voucher.getUsedCount() >= voucher.getUsageLimit()) {
            throw new IllegalArgumentException("Voucher đã hết lượt sử dụng!");
        }
        if (!meetsVoucherMinimum(voucher, eligibleAmount)) {
            throw new IllegalArgumentException("Tổng tiền món đủ điều kiện chưa đạt mức tối thiểu để áp dụng voucher.");
        }
        return voucher;
    }

    private boolean meetsVoucherMinimum(Voucher voucher, BigDecimal eligibleAmount) {
        return eligibleAmount.signum() > 0
                && (voucher.getMinOrderAmount() == null || eligibleAmount.compareTo(voucher.getMinOrderAmount()) >= 0);
    }

    private BigDecimal calculateVoucherDiscount(Voucher voucher, BigDecimal eligibleAmount) {
        String type = voucher.getDiscountType() != null ? voucher.getDiscountType().name().toUpperCase() : "";
        BigDecimal discount = voucher.getDiscountValue() != null ? voucher.getDiscountValue() : BigDecimal.ZERO;
        if (type.contains("PERCENT") || type.contains("PHAN_TRAM")) {
            discount = eligibleAmount.multiply(discount).divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);
            if (voucher.getMaxDiscountAmount() != null && voucher.getMaxDiscountAmount().signum() > 0) {
                discount = discount.min(voucher.getMaxDiscountAmount());
            }
        }
        return discount.max(BigDecimal.ZERO).min(eligibleAmount);
    }
}
