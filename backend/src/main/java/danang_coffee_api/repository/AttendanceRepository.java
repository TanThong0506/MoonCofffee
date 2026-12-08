package danang_coffee_api.repository;

import danang_coffee_api.entity.Attendance;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface AttendanceRepository extends JpaRepository<Attendance, Integer> {

    // 1. Kiểm tra xem nhân viên đã có dữ liệu trong ngày hôm nay chưa (Chống spam check-in)
    boolean existsByUserIdAndShiftDate(Long userId, LocalDate shiftDate);

    // 2. Tìm bản ghi check-in của hôm nay mà CHƯA check-out
    Optional<Attendance> findByUserIdAndShiftDateAndCheckOutIsNull(Long userId, LocalDate shiftDate);

    @EntityGraph(attributePaths = "staffSchedule")
    List<Attendance> findByUserIdAndCheckOutIsNullAndCheckInIsNotNullOrderByCheckInDesc(Long userId);

    // 3. Tìm bản ghi chấm công của nhân viên theo ngày cụ thể
    Optional<Attendance> findByUserIdAndShiftDate(Long userId, LocalDate shiftDate);

    Optional<Attendance> findFirstByUserIdAndShiftDateAndStaffScheduleIsNullOrderByIdDesc(Long userId, LocalDate shiftDate);

    // 4. Kiểm tra nhân viên có bất kỳ ca nào chưa check-out không
    boolean existsByUserIdAndCheckOutIsNull(Long userId);

    List<Attendance> findByCheckOutIsNullAndCheckInIsNotNull();

    // 6. Tìm danh sách chấm công theo khoảng ngày
    List<Attendance> findByUserIdAndShiftDateBetween(Long userId, LocalDate startDate, LocalDate endDate);
    List<Attendance> findByShiftDateBetween(LocalDate startDate, LocalDate endDate);

    // 7. Tính tổng số giờ làm việc của 1 nhân viên trong 1 khoảng thời gian
    @Query("SELECT SUM(a.totalHours) FROM Attendance a WHERE a.user.id = :userId AND a.shiftDate >= :startDate AND a.shiftDate <= :endDate")
    BigDecimal sumTotalHoursByUserIdAndDateRange(
            @Param("userId") Long userId, 
            @Param("startDate") LocalDate startDate, 
            @Param("endDate") LocalDate endDate
    );

    // 8. Lấy danh sách chấm công theo Tháng/Năm của nhân viên (phục vụ tính lương)
    @Query("SELECT a FROM Attendance a WHERE a.user.id = :userId AND MONTH(a.shiftDate) = :month AND YEAR(a.shiftDate) = :year")
    List<Attendance> findByUserIdAndMonthAndYear(
            @Param("userId") Long userId, 
            @Param("month") Integer month, 
            @Param("year") Integer year
    );

    // =========================================================================
    // 🟢 THÊM CÁC HÀM NÀY ĐỂ XỬ LÝ CHẤM CÔNG THEO CA CỤ THỂ (SỬA LỖI RED UNDERLINE)
    // =========================================================================

    // Tìm bản ghi chấm công theo ID của Ca làm (StaffSchedule)
    Optional<Attendance> findByStaffScheduleId(Integer staffScheduleId);

    @Query("SELECT DISTINCT a.staffSchedule.id FROM Attendance a WHERE a.staffSchedule.id IN :scheduleIds AND a.checkIn IS NOT NULL")
    List<Integer> findCheckedInScheduleIds(@Param("scheduleIds") List<Integer> scheduleIds);

    @Lock(LockModeType.PESSIMISTIC_READ)
    Optional<Attendance> findFirstByStaffScheduleIdAndCheckInIsNotNull(Integer staffScheduleId);

    // Kiểm tra ca làm đó đã được Check-in chưa
    boolean existsByStaffScheduleId(Integer staffScheduleId);
}
