package danang_coffee_api.service.customer;

import danang_coffee_api.exception.TableAlreadyBookedException;

import danang_coffee_api.dto.response.TableQRStatusResponse;
import danang_coffee_api.dto.response.public_api.BookingGroupTable;
import danang_coffee_api.dto.response.public_api.BookingResponse;
import danang_coffee_api.entity.Booking;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.OrderDetail;
import danang_coffee_api.entity.OrderDetailItem;
import danang_coffee_api.entity.OrderDetailItemTopping;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.OrderItemStatus;
import danang_coffee_api.enums.PaymentStatus;
import danang_coffee_api.repository.BookingRepository;
import danang_coffee_api.repository.OrderDetailItemRepository;
import danang_coffee_api.repository.OrderDetailItemToppingRepository;
import danang_coffee_api.repository.OrderDetailRepository;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@RequiredArgsConstructor
@Slf4j
public class BookingSupport {
    public static final int RESERVATION_SPACING_HOURS = 4;
    public static final int CHECK_IN_EARLY_MINUTES = 15;
    public static final int CUSTOMER_REMINDER_MINUTES = 15;
    public static final int HOLD_AFTER_MINUTES = 30;
    public static final int ORDER_LOCK_MINUTES = 30;
    public static final int PREPARATION_MINUTES = 15;
    public static final int TABLE_NOTICE_MINUTES = 60;
    @jakarta.persistence.PersistenceContext
    private jakarta.persistence.EntityManager entityManager;

    private final BookingRepository bookingRepository;
    private final OrderDetailRepository orderDetailRepository;
    private final OrderDetailItemRepository orderDetailItemRepository;
    private final OrderDetailItemToppingRepository orderDetailItemToppingRepository;
    private final SimpMessagingTemplate messagingTemplate;

    public String getUserDisplayName(User user) {
        if (user == null) return "Khách hàng";
        if (user.getFullName() != null && !user.getFullName().trim().isEmpty()) {
            return user.getFullName().trim();
        }
        if (user.getUsername() != null && !user.getUsername().trim().isEmpty()) {
            return user.getUsername().trim();
        }
        return user.getEmail() != null ? user.getEmail() : "Khách hàng";
    }

    public PaymentStatus resolveBookingPaymentStatus(Booking b) {
        if (b.getOrderDetail() != null && b.getOrderDetail().getPaymentStatus() != null) {
            return b.getOrderDetail().getPaymentStatus();
        }
        return b.getPaymentStatus();
    }

    public Booking groupLeader(Booking booking) {
        return booking.getGroupBooking() == null ? booking : booking.getGroupBooking();
    }

    public List<Booking> groupMembers(Booking booking) {
        Booking leader = groupLeader(booking);
        if (!leader.belongsToGroup()) return List.of(leader);
        List<Booking> group = new ArrayList<>();
        group.add(leader);
        group.addAll(bookingRepository.findByGroupBookingIdOrderByIdAsc(leader.getId()));
        return group;
    }

    public void lockGroupTables(List<Booking> group) {
        group.stream().map(Booking::getTable).filter(Objects::nonNull).distinct()
                .sorted(Comparator.comparing(CoffeeTable::getId))
                .forEach(table -> entityManager.refresh(table, LockModeType.PESSIMISTIC_WRITE));
    }

    public List<BookingGroupTable> describeGroup(Booking booking) {
        if (!booking.belongsToGroup()) return List.of();
        return groupMembers(booking).stream().map(member -> {
            CoffeeTable table = member.getTable();
            return new BookingGroupTable(member.getId(), table == null ? null : table.getId(),
                    table == null ? null : table.getTableName(), member.getStatus().name());
        }).toList();
    }

    public void purgeUnpaidPayPalBookingEntity(Booking booking) {
        if (booking == null) return;
        if (booking.getGroupBooking() != null) return;
        if (booking.belongsToGroup()) lockGroupTables(groupMembers(booking));
        else if (booking.getTable() != null) entityManager.refresh(booking.getTable(), LockModeType.PESSIMISTIC_WRITE);
        Booking locked = bookingRepository.findByIdForUpdate(booking.getId()).orElse(null);
        if (locked == null) return;
        entityManager.refresh(locked, LockModeType.PESSIMISTIC_WRITE);

        OrderDetail orderDetail = locked.getOrderDetail();
        if (orderDetail != null) entityManager.refresh(orderDetail, LockModeType.PESSIMISTIC_WRITE);
        if (!locked.isUnpaidPayPalBooking() || (orderDetail != null
                && (orderDetail.getPaymentStatus() != PaymentStatus.UNPAID || orderDetail.getPaypalOrderId() != null))) return;

        if (locked.belongsToGroup()) {
            bookingRepository.deleteAll(bookingRepository.findByGroupBookingIdOrderByIdAsc(locked.getId()));
            bookingRepository.flush();
        }
        bookingRepository.delete(locked);
        bookingRepository.flush();

        if (orderDetail != null) {
            orderDetailRepository.delete(orderDetail);
            orderDetailRepository.flush();
        }
    }

    public boolean isTableBookingConflict(Integer tableId, LocalDateTime targetTime, Integer excludeBookingId) {
        LocalDateTime startWindow = targetTime.minusHours(RESERVATION_SPACING_HOURS);
        LocalDateTime endWindow = targetTime.plusHours(RESERVATION_SPACING_HOURS);

        List<BookingStatus> activeStatuses = List.of(
                BookingStatus.PENDING, BookingStatus.APPROVED, BookingStatus.CANCEL_REQUESTED, BookingStatus.COMPLETED);
        return bookingRepository.findByTableIdAndStatusInAndBookingTimeBetweenOrderByBookingTimeAsc(
                        tableId, activeStatuses, startWindow, endWindow)
                .stream()
                .anyMatch(b -> !Objects.equals(b.getId(), excludeBookingId) && (!b.isUnpaidPayPalBooking() || b.belongsToGroup())
                        && (b.getBookingTime() == null || (b.getBookingTime().isAfter(startWindow) && b.getBookingTime().isBefore(endWindow))));
    }

    public Optional<Booking> findTableReservation(Integer tableId, LocalDateTime now) {
        return bookingRepository.findActiveBookingsForTable(tableId, now.minusMinutes(HOLD_AFTER_MINUTES), now.plusMinutes(TABLE_NOTICE_MINUTES))
                .stream().filter(booking -> !booking.isUnpaidPayPalBooking()).findFirst();
    }

    public TableQRStatusResponse getTableOrderAvailability(Integer tableId, LocalDateTime now) {
        var reservation = findTableReservation(tableId, now).orElse(null);
        if (reservation == null) return TableQRStatusResponse.builder().isAvailable(true).build();
        var time = reservation.getBookingTime();
        boolean locked = !time.isAfter(now.plusMinutes(ORDER_LOCK_MINUTES));
        String message = locked ? TableAlreadyBookedException.forOrder().getMessage()
                : "Bàn này có lịch đặt lúc " + time.format(DateTimeFormatter.ofPattern("HH:mm")) + ". Vui lòng lưu ý giờ bàn nhận khách.";
        return TableQRStatusResponse.builder()
                .isAvailable(!locked).bookingTime(time)
                .relocationRequired(!time.isAfter(now.plusMinutes(PREPARATION_MINUTES))).message(message).build();
    }

    public void validateCheckInTime(Booking booking, LocalDateTime now) {
        var time = booking.getBookingTime();
        if (time == null || time.isAfter(now.plusMinutes(CHECK_IN_EARLY_MINUTES))) {
            throw new IllegalStateException("Chỉ check-in được từ " + CHECK_IN_EARLY_MINUTES + " phút trước giờ hẹn.");
        }
        if (time.isBefore(now.minusMinutes(HOLD_AFTER_MINUTES))) {
            throw new IllegalStateException("Đã quá thời gian giữ bàn " + HOLD_AFTER_MINUTES + " phút.");
        }
    }

    public static boolean canPreparePreorder(Booking booking) {
        return booking.getStatus() == BookingStatus.COMPLETED || (booking.getStatus() == BookingStatus.APPROVED
                && !booking.isUnpaidPayPalBooking() && booking.getPreparationReleasedAt() != null);
    }

    public boolean releasePreorder(Booking booking, LocalDateTime now) {
        if (booking.getPreparationReleasedAt() != null || booking.getOrderDetail() == null
                || booking.getTable() == null || booking.isUnpaidPayPalBooking()) return false;
        if (booking.getStatus() != BookingStatus.COMPLETED && (booking.getStatus() != BookingStatus.APPROVED
                || booking.getBookingTime().isAfter(now.plusMinutes(PREPARATION_MINUTES))
                || booking.getBookingTime().isBefore(now.minusMinutes(HOLD_AFTER_MINUTES)))) return false;
        var order = booking.getOrderDetail();
        var items = orderDetailItemRepository.findByOrderDetail_Id(order.getId());
        if (items.stream().noneMatch(item -> item.getStatus() == OrderItemStatus.PENDING
                || item.getStatus() == OrderItemStatus.IN_CART)) return false;
        items.stream().filter(item -> item.getStatus() == OrderItemStatus.IN_CART)
                .forEach(item -> item.setStatus(OrderItemStatus.PENDING));
        booking.setPreparationReleasedAt(now);
        var table = booking.getTable();
        publishBookingEvent(Map.of("type", "BOOKING_PREORDER_READY", "bookingId", booking.getId(),
                "orderId", order.getId(), "tableId", table.getId(), "tableName", table.getTableName(),
                "message", "Đặt bàn #" + booking.getId() + " đã đến lúc pha chế món đặt trước."),
                List.of("/topic/bartender"));
        return true;
    }

    public void notifyStaff(String type, String message) {
        notifyStaff(Map.of("type", type, "message", message));
    }

    public void notifyStaff(Map<String, Object> event) {
        Map<String, Object> payload = new LinkedHashMap<>(event);
        payload.put("bookingCalendarEvent", true);
        payload.put("timestamp", LocalDateTime.now().toString());
        publishBookingEvent(payload, List.of("/topic/bookings", "/topic/waiters", "/topic/cashiers"));
        notifyCustomerRefresh();
    }

    public void notifyBookingStatus(Booking booking, String type, String message) {
        Map<String, Object> event = new LinkedHashMap<>();
        event.put("type", type);
        event.put("bookingId", booking.getId());
        event.put("message", message);
        if (booking.getTable() != null) {
            event.put("tableId", booking.getTable().getId());
            event.put("tableName", booking.getTable().getTableName());
        }
        notifyStaff(event);

        if (booking.getCustomer() != null) {
            Map<String, Object> customerEvent = new LinkedHashMap<>(event);
            if ("BOOKING_PAYMENT_REVIEW".equals(type)) {
                customerEvent.put("message", "PayPal đã thu tiền nhưng quán chưa thể xác nhận lịch. Vui lòng liên hệ quán để đối soát.");
            }
            publishBookingEvent(customerEvent, List.of("/topic/user/" + booking.getCustomer().getId()));
        }
    }

    public void notifyBookingCalendar() {
        publishBookingEvent(Map.of("type", "BOOKING_CHANGED"), List.of("/topic/bookings"));
        notifyCustomerRefresh();
    }

    private void notifyCustomerRefresh() {
        publishBookingEvent(Map.of("type", "BOOKING_CHANGED"), List.of("/topic/booking-availability"));
    }

    public void notifyBookingCheckIn(Booking booking) {
        var table = booking.getTable();
        var topics = new ArrayList<>(List.of("/topic/waiters", "/topic/cashiers", "/topic/table/" + table.getId()));
        if (booking.getCustomer() != null) topics.add("/topic/user/" + booking.getCustomer().getId());
        publishBookingEvent(Map.of("type", "BOOKING_CHECKED_IN", "tableId", table.getId(), "bookingId", booking.getId(),
                "tableName", table.getTableName(), "tableStatus", "OCCUPIED",
                "message", "Đã check-in khách đặt bàn vào " + table.getTableName()), topics);
    }

    public void notifyBookingReminder(Booking booking) {
        if (booking.getCustomer() == null) return;
        var table = booking.getTable();
        String time = booking.getBookingTime().format(DateTimeFormatter.ofPattern("HH:mm"));
        String place = table == null ? "" : " tại " + table.getTableName();
        publishBookingEvent(Map.of("type", "BOOKING_REMINDER", "title", "Nhắc lịch đặt bàn",
                "bookingId", booking.getId(), "message",
                "Bạn có lịch đặt bàn lúc " + time + place + ". Hãy nhờ nhân viên check-in khi đến quán."),
                List.of("/topic/user/" + booking.getCustomer().getId()));
    }

    public void notifyCustomerTableChange(Integer bookingId) {
        if (bookingId == null) return;
        bookingRepository.findById(bookingId)
                .map(Booking::getCustomer)
                .ifPresent(customer -> publishBookingEvent(Map.of("type", "BOOKING_TABLE_CHANGED", "bookingId", bookingId),
                        List.of("/topic/user/" + customer.getId())));
    }

    private void publishBookingEvent(Map<String, Object> payload, List<String> topics) {
        Runnable send = () -> {
            for (String topic : topics) {
                try {
                    messagingTemplate.convertAndSend(topic, payload);
                } catch (RuntimeException failure) {
                    log.warn("Không gửi được cập nhật lịch đặt bàn tới {}", topic, failure);
                }
            }
        };

        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    send.run();
                }
            });
        } else {
            send.run();
        }
    }

    public BookingResponse buildFullBookingResponse(Booking booking) {
        CoffeeTable table = booking.getTable();
        User customer = booking.getCustomer();
        OrderDetail order = booking.getOrderDetail();

        List<BookingResponse.BookingItemResponse> itemResponses = new ArrayList<>();
        if (order != null) {
            List<OrderDetailItem> items = orderDetailItemRepository.findByOrderDetail_Id(order.getId());
            List<Integer> itemIds = items.stream().map(OrderDetailItem::getId).collect(Collectors.toList());
            Map<Integer, List<OrderDetailItemTopping>> toppingByItemId = itemIds.isEmpty()
                    ? Collections.emptyMap()
                    : orderDetailItemToppingRepository.findByOrderDetailItem_IdIn(itemIds)
                            .stream()
                            .collect(Collectors.groupingBy(t -> t.getOrderDetailItem().getId()));

            for (OrderDetailItem item : items) {
                List<OrderDetailItemTopping> itemToppings = toppingByItemId.getOrDefault(item.getId(), Collections.emptyList());
                BigDecimal toppingUnitSum = BigDecimal.ZERO;
                List<BookingResponse.BookingToppingResponse> topResponses = new ArrayList<>();

                for (OrderDetailItemTopping t : itemToppings) {
                    BigDecimal tLine = t.getPrice().multiply(BigDecimal.valueOf(t.getQuantity()));
                    toppingUnitSum = toppingUnitSum.add(tLine);
                    topResponses.add(BookingResponse.BookingToppingResponse.builder()
                            .toppingId(t.getTopping() != null ? t.getTopping().getId() : null)
                            .toppingName(t.getToppingName())
                            .price(t.getPrice())
                            .quantity(t.getQuantity())
                            .build());
                }

                BigDecimal itemTotal = item.getPrice()
                        .add(toppingUnitSum)
                        .multiply(BigDecimal.valueOf(item.getQuantity()));

                String displayName = (item.getCombo() != null && item.getCombo().getName() != null)
                        ? item.getCombo().getName()
                        : (item.getProduct() != null ? item.getProduct().getName() : "Sản phẩm");

                itemResponses.add(BookingResponse.BookingItemResponse.builder()
                        .orderDetailItemId(item.getId())
                        .productId(item.getProduct() != null ? item.getProduct().getId() : null)
                        .productName(displayName)
                        .sizeName(item.getSizeName() != null ? item.getSizeName() : "Tiêu chuẩn")
                        .quantity(item.getQuantity())
                        .price(item.getPrice())
                        .itemTotal(itemTotal)
                        .note(item.getNote())
                        .status(item.getStatus() != null ? item.getStatus().name() : "PENDING")
                        .toppings(topResponses)
                        .build());
            }
        }

        String areaName = (table != null && table.getArea() != null)
                ? (table.getArea().getAreaName() != null ? table.getArea().getAreaName() : table.getArea().getName())
                : null;

        boolean isPast = booking.getBookingTime().isBefore(LocalDateTime.now())
                || booking.getStatus() == BookingStatus.COMPLETED
                || booking.getStatus() == BookingStatus.CANCELLED
                || booking.getStatus() == BookingStatus.REJECTED;

        PaymentStatus resolvedPaymentStatus = resolveBookingPaymentStatus(booking);

        return BookingResponse.builder()
                .bookingId(booking.getId())
                .tableId(table != null ? table.getId() : null)
                .tableName(table != null ? table.getTableName() : null)
                .areaName(areaName)
                .numberOfPeople(booking.getNumberOfPeople())
                .customerId(customer != null ? customer.getId() : null)
                .customerName(customer != null ? customer.getFullName() : booking.getCustomerName())
                .customerPhone(customer != null ? customer.getPhone() : booking.getCustomerPhone())
                .customerEmail(customer != null ? customer.getEmail() : null)
                .bookingTime(booking.getBookingTime())
                .expectedEndTime(booking.getExpectedEndTime())
                .createdAt(booking.getCreatedAt())
                .status(booking.getStatus().name())
                .groupBookingId(booking.belongsToGroup() ? groupLeader(booking).getId() : null)
                .groupTables(describeGroup(booking))
                .isPast(isPast)
                .isPrepaid(booking.getIsPrepaid())
                .paymentMethod(booking.getPaymentMethod() != null ? booking.getPaymentMethod().name() : "CASH")
                .paymentStatus(resolvedPaymentStatus != null ? resolvedPaymentStatus.name() : "UNPAID")
                .paypalOrderId(booking.getPaypalOrderId())
                .orderDetailId(order != null ? order.getId() : null)
                .paymentTime(order != null ? order.getPaymentTime() : null)
                .totalAmount(booking.getTotalAmount() != null ? booking.getTotalAmount() : BigDecimal.ZERO)
                .discountAmount(booking.getDiscountAmount() != null ? booking.getDiscountAmount() : BigDecimal.ZERO)
                .finalAmount(booking.getFinalAmount() != null ? booking.getFinalAmount() : booking.getTotalAmount())
                .voucherCode(booking.getVoucher() != null ? booking.getVoucher().getCode() : null)
                .note(booking.getNote())
                .cancelReason(booking.getCancelReason())
                .hasPendingItemUpdate(Boolean.TRUE.equals(booking.getHasPendingItemUpdate()))
                .pendingUpdatePayload(booking.getPendingUpdatePayload())
                .items(itemResponses)
                .build();
    }
}
