package danang_coffee_api.service.staff.StaffAttendance;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import danang_coffee_api.service.OrderSocketNotifications;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import danang_coffee_api.dto.response.staff.TableMapResponse;
import danang_coffee_api.entity.Booking;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import jakarta.persistence.PersistenceContext;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderDetailItemTopping;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.OrderType;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailItemToppingRepository;
import danang_coffee_api.service.customer.BookingSupport;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Service
@RequiredArgsConstructor
public class WaiterBookingService {

    private final CoffeeTableRepository tableRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderDetailItemToppingRepository orderDetailItemToppingRepository;
    private final BookingRepository bookingRepository;
    private final OrderSocketNotifications orderSocket;
    private final WaiterSupport support;
    private final BookingSupport bookingSupport;
    @PersistenceContext private EntityManager entityManager;
    private static final DateTimeFormatter HH_MM = DateTimeFormatter.ofPattern("HH:mm");

    @Scheduled(fixedRate = 60000)
    @Transactional
    public void syncBookingTableReservations() {
        LocalDateTime now = LocalDateTime.now();

        LocalDateTime lockWindowStart = now.minusMinutes(30);
        LocalDateTime lockWindowEnd = now.plusMinutes(BookingSupport.ORDER_LOCK_MINUTES);
        List<Booking> bookingsToLock = bookingRepository.findUpcomingBookingsToLock(lockWindowStart, lockWindowEnd);

        for (Booking b : bookingsToLock) {
            if (b.isUnpaidPayPalBooking()) continue;
            CoffeeTable table = b.getTable();
            if (table == null) continue;
            entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
            entityManager.refresh(b, LockModeType.PESSIMISTIC_WRITE);
            if (b.getStatus() != BookingStatus.APPROVED || Boolean.TRUE.equals(b.getIsLocked())
                    || b.getTable() == null || !table.getId().equals(b.getTable().getId())
                    || b.getBookingTime().isAfter(lockWindowEnd) || b.getBookingTime().isBefore(lockWindowStart)) continue;
            if (table.getStatus() == TableStatus.EMPTY) {
                table.setStatus(TableStatus.RESERVED);
                tableRepository.save(table);

                b.setIsLocked(true);
                bookingRepository.save(b);

                broadcastTableReserved(table, b);
            }
        }


    }

    void broadcastTableReserved(CoffeeTable table, Booking booking) {
        try {
            String msg = "🔒 " + table.getTableName() + " đã chuyển sang ĐÃ ĐẶT cho khách "
                    + booking.getCustomerName() + " (hẹn " + booking.getBookingTime().format(HH_MM) + ").";

            orderSocket.convertAndSend("/topic/waiters", Map.of(
                    "type", "TABLE_RESERVED",
                    "tableId", table.getId(),
                    "tableName", table.getTableName(),
                    "bookingId", booking.getId(),
                    "message", msg
            ));
            orderSocket.convertAndSend("/topic/cashiers", Map.of(
                    "type", "TABLE_RESERVED",
                    "tableId", table.getId(),
                    "tableName", table.getTableName(),
                    "bookingId", booking.getId(),
                    "message", msg
            ));
            orderSocket.convertAndSend("/topic/table/" + table.getId(), Map.of(
                    "type", "TABLE_RESERVED",
                    "bookingId", booking.getId(),
                    "message", "Bàn này đã được giữ cho khách đặt trước lúc " + booking.getBookingTime().format(HH_MM)
            ));
        } catch (Exception e) {
            log.warn("Lỗi gửi WebSocket TABLE_RESERVED: {}", e.getMessage());
        }
    }


    @Transactional(readOnly = true)
    public List<TableMapResponse.BookingSummaryResponse> getTodayAndUpcomingBookings(Long waiterId) {
        support.checkWaiterAttendance(waiterId);
        LocalDateTime startOfDay = LocalDate.now().atStartOfDay();
        LocalDateTime endRange = LocalDateTime.now().plusDays(2);

        return bookingRepository.findByBookingTimeBetweenOrderByBookingTimeAsc(startOfDay, endRange)
                .stream()
                .filter(b -> !b.isUnpaidPayPalBooking())
                .map(this::buildBookingSummary)
                .collect(Collectors.toList());
    }

    @Transactional
    public String checkInBookingByTable(Integer tableId, Long waiterId) {
        support.checkWaiterAttendance(waiterId);
        LocalDateTime now = LocalDateTime.now();

        List<Booking> activeBookings = bookingRepository.findActiveBookingsForTable(
                tableId, now.minusMinutes(BookingSupport.HOLD_AFTER_MINUTES), now.plusMinutes(BookingSupport.ORDER_LOCK_MINUTES)
        );
        Booking ready = activeBookings.stream().filter(row -> row.getStatus() == BookingStatus.APPROVED)
                .findFirst().orElseThrow(() -> new IllegalStateException("Bàn này không có lịch đã duyệt đang chờ check-in."));
        return confirmBookingArrival(ready.getId(), tableId, waiterId);
    }

    @Transactional
    public String confirmBookingArrival(Integer bookingId, Long waiterId) {
        return confirmBookingArrival(bookingId, null, waiterId);
    }

    @Transactional
    public String confirmGroupArrival(Integer bookingId, Long waiterId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy lịch đặt bàn."));
        if (!booking.belongsToGroup()) throw new IllegalArgumentException("Lịch này chỉ có một bàn.");
        List<Booking> group = bookingSupport.groupMembers(booking);
        bookingSupport.lockGroupTables(group);
        group.forEach(member -> entityManager.refresh(member, LockModeType.PESSIMISTIC_WRITE));
        if (group.stream().anyMatch(member -> member.getStatus() != BookingStatus.APPROVED
                && member.getStatus() != BookingStatus.COMPLETED)) {
            throw new IllegalStateException("Có bàn trong nhóm chưa được duyệt hoặc đã hủy.");
        }
        int checkedIn = 0;
        for (Booking member : group) {
            if (member.getStatus() == BookingStatus.COMPLETED) continue;
            confirmBookingArrival(member.getId(), null, waiterId);
            checkedIn += 1;
        }
        return checkedIn == 0 ? "Nhóm đã nhận đủ bàn." : "Đã check-in " + checkedIn + " bàn cho nhóm.";
    }

    @Transactional
    public String confirmBookingArrival(Integer bookingId, Integer overrideTableId, Long waiterId) {
        User waiter = support.checkWaiterAttendance(waiterId);

        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy lịch đặt bàn #" + bookingId));

        CoffeeTable bookedTable = booking.getTable();
        if (bookedTable != null) entityManager.refresh(bookedTable, LockModeType.PESSIMISTIC_WRITE);
        entityManager.refresh(booking, LockModeType.PESSIMISTIC_WRITE);
        if (booking.isUnpaidPayPalBooking() || booking.getStatus() == BookingStatus.PENDING) {
            throw new RuntimeException("Đơn đặt bàn #" + bookingId + " chưa được duyệt! Vui lòng duyệt đơn trước khi check-in.");
        }
        if (booking.getStatus() == BookingStatus.CANCEL_REQUESTED) {
            throw new RuntimeException("Khách đang gửi yêu cầu hủy đơn đặt bàn #" + bookingId + ", vui lòng xác nhận với khách trước!");
        }
        if (booking.getStatus() == BookingStatus.CANCELLED || booking.getStatus() == BookingStatus.REJECTED) {
            throw new RuntimeException("Lịch đặt bàn này đã bị hủy hoặc từ chối!");
        }
        if (booking.getStatus() == BookingStatus.COMPLETED) {
            throw new RuntimeException("Khách đặt bàn này đã check-in nhận bàn trước đó rồi!");
        }

        CoffeeTable table = overrideTableId != null
                ? tableRepository.findById(overrideTableId).filter(CoffeeTable::isActive)
                        .orElseThrow(() -> new RuntimeException("Không tìm thấy bàn ID: " + overrideTableId))
                : booking.getTable();

        if (table == null) {
            throw new RuntimeException("Lịch đặt bàn chưa được gán bàn cụ thể! Vui lòng chọn bàn cho khách.");
        }
        if (bookedTable == null || !bookedTable.getId().equals(table.getId())) {
            entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE);
            if (bookingSupport.isTableBookingConflict(table.getId(), booking.getBookingTime(), bookingId)) {
                throw new IllegalStateException("Bàn được chọn đã có lịch đặt trong khoảng 4 tiếng.");
            }
        }
        if (table.getStatus() == TableStatus.OUT_OF_SERVICE) {
            throw new RuntimeException("Bàn " + table.getTableName() + " hiện đang bảo trì / ngưng phục vụ!");
        }
        if (table.getStatus() == TableStatus.OCCUPIED || table.getStatus() == TableStatus.PAYMENT_REQUESTED) {
            throw new RuntimeException("Bàn " + table.getTableName() + " hiện đang có khách ngồi! Vui lòng chọn bàn trống khác cho khách đặt bàn.");
        }

        LocalDateTime now = LocalDateTime.now();

        bookingSupport.validateCheckInTime(booking, now);

        // 1. Mở khóa bàn sang OCCUPIED để khách / phục vụ có thể gọi thêm món
        table.setStatus(TableStatus.OCCUPIED);
        table.setSessionStartTime(now.minusSeconds(1));
        table.setActiveBookingId(booking.getId());
        tableRepository.save(table);

        // 2. Hoàn tất check-in booking & gỡ cờ khóa
        booking.setTable(table);
        booking.setStatus(BookingStatus.COMPLETED);
        booking.setIsLocked(false);
        bookingRepository.save(booking);
        bookingSupport.notifyBookingCalendar();

        // 3. Nếu có đơn đặt món trước -> đồng bộ trạng thái PENDING & gom danh sách món bắn sang Pha chế
        OrderDetail preOrder = booking.getOrderDetail();
        if (preOrder != null) {
            preOrder.setOrderType(OrderType.DINE_IN);
            preOrder.setTable(table);
            if (preOrder.getWaiter() == null) preOrder.setWaiter(waiter);
            preOrder.setStartTime(now);
        }
        bookingSupport.releasePreorder(booking, now);
        bookingSupport.notifyBookingCheckIn(booking);

        return "Đã nhận khách đặt bàn vào " + table.getTableName() + " thành công!";
    }

    TableMapResponse.BookingSummaryResponse buildBookingSummary(Booking b) {
        CoffeeTable table = b.getTable();
        OrderDetail preOrder = b.getOrderDetail();
        List<TableMapResponse.OrderItemResponse> preOrderItemDtos = new ArrayList<>();

        if (preOrder != null && BookingSupport.canPreparePreorder(b)) {
            List<OrderDetailItem> dItems = orderDetailItemRepository.findByOrderDetail_Id(preOrder.getId());
            List<Integer> dItemIds = dItems.stream().map(OrderDetailItem::getId).collect(Collectors.toList());
            Map<Integer, List<OrderDetailItemTopping>> dToppingMap = dItemIds.isEmpty()
                    ? Collections.emptyMap()
                    : orderDetailItemToppingRepository.findByOrderDetailItem_IdIn(dItemIds)
                            .stream()
                            .collect(Collectors.groupingBy(t -> t.getOrderDetailItem().getId()));

            for (OrderDetailItem item : dItems) {
                boolean isCombo = item.getCombo() != null;
                List<TableMapResponse.ToppingItemResponse> topDtos = dToppingMap
                        .getOrDefault(item.getId(), Collections.emptyList())
                        .stream()
                        .map(t -> TableMapResponse.ToppingItemResponse.builder()
                                .toppingId(t.getTopping() != null ? t.getTopping().getId() : null)
                                .toppingName(t.getToppingName())
                                .price(t.getPrice())
                                .quantity(t.getQuantity())
                                .build())
                        .collect(Collectors.toList());

                preOrderItemDtos.add(TableMapResponse.OrderItemResponse.builder()
                        .itemId(item.getId())
                        .orderId(preOrder.getId())
                        .source("ORDER_DETAIL")
                        .billPaymentStatus(preOrder.getPaymentStatus() != null ? preOrder.getPaymentStatus().name() : "UNPAID")
                        .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                        .comboId(isCombo ? item.getCombo().getId() : null)
                        .isCombo(isCombo)
                        .productName(support.resolveItemDisplayName(item.getProduct(), item.getCombo()))
                        .quantity(item.getQuantity() != null ? item.getQuantity() : 1)
                        .price(item.getPrice() != null ? item.getPrice() : BigDecimal.ZERO)
                        .sizeName(support.resolveItemSizeName(item.getSizeName(), item.getCombo()))
                        .note(support.stripComboDoneTag(item.getNote()))
                        .status(item.getStatus() != null ? item.getStatus().name() : "PENDING")
                        .toppings(topDtos)
                        .build());
            }
        }

        PaymentStatus pStatus = (preOrder != null && preOrder.getPaymentStatus() != null)
                ? preOrder.getPaymentStatus()
                : b.getPaymentStatus();

        return TableMapResponse.BookingSummaryResponse.builder()
                .bookingId(b.getId())
                .groupBookingId(b.belongsToGroup() ? bookingSupport.groupLeader(b).getId() : null)
                .groupTables(b.belongsToGroup() ? bookingSupport.describeGroup(b) : List.of())
                .tableId(table != null ? table.getId() : null)
                .tableName(table != null ? table.getTableName() : null)
                .areaName(table != null && table.getArea() != null ? table.getArea().getAreaName() : null)
                .customerId(b.getCustomer() != null ? b.getCustomer().getId() : null)
                .customerName(b.getCustomer() != null ? b.getCustomer().getFullName() : b.getCustomerName())
                .customerPhone(b.getCustomer() != null ? b.getCustomer().getPhone() : b.getCustomerPhone())
                .bookingTime(b.getBookingTime())
                .holdUntilTime(b.getBookingTime().plusMinutes(30))
                .numberOfPeople(b.getNumberOfPeople())
                .status(b.getStatus().name())
                .paymentMethod(b.getPaymentMethod() != null ? b.getPaymentMethod().name() : "CASH")
                .paymentStatus(pStatus != null ? pStatus.name() : "UNPAID")
                .note(b.getNote())
                .hasPreOrder(preOrder != null)
                .orderDetailId(preOrder != null ? preOrder.getId() : null)
                .finalAmount(b.getFinalAmount() != null ? b.getFinalAmount() : BigDecimal.ZERO)
                .preOrderItems(preOrderItemDtos)
                .build();
    }
}
