package danang_coffee_api.repository;

import danang_coffee_api.entity.Booking;
import danang_coffee_api.enums.BookingStatus;
import danang_coffee_api.enums.PaymentMethod;
import danang_coffee_api.enums.PaymentStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Slice;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface BookingRepository extends JpaRepository<Booking, Integer> {

    @Query("SELECT b.id FROM Booking b WHERE b.status = 'APPROVED' AND b.orderDetail IS NOT NULL "
            + "AND b.preparationReleasedAt IS NULL AND b.bookingTime BETWEEN :start AND :end ORDER BY b.id")
    List<Integer> findPreordersDueForPreparation(@Param("start") LocalDateTime start, @Param("end") LocalDateTime end);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Booking b WHERE b.id = :id")
    Optional<Booking> findByIdForUpdate(@Param("id") Integer id);

    List<Booking> findByGroupBookingIdOrderByIdAsc(Integer groupId);

    // Lấy toàn bộ danh sách đặt bàn (Dùng cho Staff / Admin)
    List<Booking> findAllByOrderByCreatedAtDesc();

    // ========================================================================
    // 1. Kiểm tra trùng khung giờ đặt bàn
    // ========================================================================
    boolean existsByTableIdAndBookingTimeBetweenAndStatusIn(
            Integer tableId,
            LocalDateTime startTime,
            LocalDateTime endTime,
            List<BookingStatus> statuses
    );

    // ========================================================================
    // 2. Dùng cho QR Code tại bàn: Tìm Booking ĐÃ DUYỆT sắp tới của bàn này
    // ========================================================================
    @Query("SELECT b FROM Booking b WHERE b.table.id = :tableId " +
           "AND b.status = 'APPROVED' " +
           "AND b.bookingTime BETWEEN :start AND :end " +
           "ORDER BY b.bookingTime ASC LIMIT 1")
    Optional<Booking> findUpcomingApprovedBookingForTable(
            @Param("tableId") Integer tableId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    // ========================================================================
    // 3. Dùng cho Pha chế (BartenderService): Kiểm tra đơn có gắn lịch đặt bàn
    // ========================================================================
    Optional<Booking> findByOrderDetailId(Integer orderDetailId);

    List<Booking> findByOrderDetail_IdIn(List<Integer> orderDetailIds);

    // ========================================================================
    // 4. Scheduler: Tìm các đơn sắp tới giờ hẹn chưa bị khóa bàn
    // ========================================================================
    @Query("SELECT b FROM Booking b WHERE b.bookingTime BETWEEN :startTime AND :endTime " +
           "AND (b.isLocked = false OR b.isLocked IS NULL) " +
           "AND b.status = 'APPROVED'")
    List<Booking> findUpcomingBookingsToLock(
            @Param("startTime") LocalDateTime startTime,
            @Param("endTime") LocalDateTime endTime
    );

    // ========================================================================
    // 5. Lấy lịch sử đặt bàn của một khách hàng cụ thể
    // ========================================================================
    @Query("""
            SELECT b FROM Booking b
            LEFT JOIN b.orderDetail od
            WHERE b.customer.id = :customerId AND b.groupBooking IS NULL
              AND (b.paymentMethod IS NULL OR b.paymentMethod <> :paypal
                  OR COALESCE(od.paymentStatus, b.paymentStatus) IN :paidStatuses)
              AND (:status IS NULL OR b.status = :status)
              AND (:past IS NULL
                  OR (:past = true AND (b.bookingTime < :now OR b.status IN :closedStatuses))
                  OR (:past = false AND b.bookingTime >= :now
                      AND (b.status IS NULL OR b.status NOT IN :closedStatuses)))
            ORDER BY b.bookingTime DESC, b.id DESC
            """)
    Slice<Booking> findCustomerHistory(
            Long customerId, PaymentMethod paypal, Collection<PaymentStatus> paidStatuses,
            BookingStatus status, Boolean past, LocalDateTime now, Collection<BookingStatus> closedStatuses,
            Pageable pageable);

    Optional<Booking> findFirstByCustomerIdAndGroupBookingIsNullAndStatusAndBookingTimeGreaterThanAndBookingTimeLessThanEqualOrderByBookingTimeAscIdAsc(
            Long customerId, BookingStatus status, LocalDateTime now, LocalDateTime until);

    // Giữ lại hàm cũ để tương thích các service khác
    List<Booking> findByStatusAndBookingTimeBefore(BookingStatus status, LocalDateTime time);

    // ========================================================================
    // 6. Scheduler nhắc lịch trước 15 phút (xử lý cả bản ghi cũ isReminded = NULL)
    // ========================================================================
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM Booking b WHERE b.status = :status " +
           "AND b.groupBooking IS NULL AND (b.isReminded = false OR b.isReminded IS NULL) " +
           "AND b.bookingTime BETWEEN :start AND :end")
    List<Booking> findByStatusAndIsRemindedFalseAndBookingTimeBetween(
            @Param("status") BookingStatus status,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    // ========================================================================
    // 7. Scheduler tự động hủy các đơn quá giờ hẹn 30 phút chưa check-in
    // ========================================================================
    List<Booking> findByStatusInAndBookingTimeBefore(
            List<BookingStatus> statuses,
            LocalDateTime deadline
    );

    // ========================================================================
    // 8. Tìm đơn đặt bàn theo mã giao dịch PayPal để đối soát thanh toán
    // ========================================================================
    Optional<Booking> findByPaypalOrderId(String paypalOrderId);

    boolean existsByTableIdAndBookingTimeBetweenAndStatusInAndIdNot(
            Integer tableId,
            LocalDateTime startTime,
            LocalDateTime endTime,
            List<BookingStatus> statuses,
            Integer excludeBookingId
    );

    // Giữ chỗ cho lịch đã duyệt, kể cả khi đang chờ duyệt hủy.
    @Query("SELECT b FROM Booking b WHERE b.table.id = :tableId " +
           "AND (b.status = 'APPROVED' OR (b.status = 'CANCEL_REQUESTED' " +
           "AND (b.isLocked = true OR b.isPrepaid = true OR b.table.status = 'RESERVED'))) " +
           "AND b.bookingTime BETWEEN :start AND :end " +
           "ORDER BY b.bookingTime ASC")
    List<Booking> findActiveBookingsForTable(
            @Param("tableId") Integer tableId,
            @Param("start") LocalDateTime start,
            @Param("end") LocalDateTime end
    );

    // Lấy danh sách đặt bàn trong khoảng thời gian (cho màn hình Phục vụ theo dõi & check-in)
    List<Booking> findByBookingTimeBetweenOrderByBookingTimeAsc(
            LocalDateTime start,
            LocalDateTime end
    );

    // ========================================================================
    // 9. [MỚI] Tìm booking theo danh sách trạng thái trong khoảng thời gian (dùng khi đổi bàn)
    // ========================================================================
    List<Booking> findByTableIdAndStatusInAndBookingTimeBetweenOrderByBookingTimeAsc(
            Integer tableId,
            List<BookingStatus> statuses,
            LocalDateTime start,
            LocalDateTime end
    );
}
