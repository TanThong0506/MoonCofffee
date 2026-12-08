package danang_coffee_api.repository;

import danang_coffee_api.entity.StaffSchedule;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

@Repository
public interface StaffScheduleRepository extends JpaRepository<StaffSchedule, Integer> {

    // ==========================================
    // 1. DÀNH CHO NHÂN VIÊN (EMPLOYEE)
    // ==========================================

    // Tìm lịch làm việc dựa vào ID lịch và ID nhân viên
    Optional<StaffSchedule> findByIdAndUserId(Integer id, Long userId);

    // Lấy lịch tuần của 1 nhân viên
    List<StaffSchedule> findByUserIdAndWorkDateBetween(Long userId, LocalDate startDate, LocalDate endDate);

    // Lấy danh sách lịch làm việc của 1 nhân viên (Sắp xếp theo ngày)
    List<StaffSchedule> findByUserIdAndWorkDateBetweenOrderByWorkDateAsc(Long userId, LocalDate startDate, LocalDate endDate);

    // Kiểm tra trùng lịch
    boolean existsByUserIdAndWorkDateAndShiftName(Long userId, LocalDate workDate, String shiftName);

    // ==========================================
    // 2. DÀNH CHO QUẢN LÝ / ADMIN
    // ==========================================

    // Lấy toàn bộ lịch làm việc của TẤT CẢ nhân viên trong 1 khoảng thời gian
    List<StaffSchedule> findByWorkDateBetween(LocalDate startDate, LocalDate endDate);

    @EntityGraph(attributePaths = {"user", "user.role"})
    List<StaffSchedule> findByWorkDateBetweenOrderByWorkDateAsc(LocalDate startDate, LocalDate endDate);

    // Tìm các ca làm đang chờ duyệt đổi ca / xin nghỉ
    List<StaffSchedule> findByStatusIn(List<String> statuses);

    // Lấy danh sách các yêu cầu đang CHỜ DUYỆT có sắp xếp theo ngày
    List<StaffSchedule> findByStatusInOrderByWorkDateAsc(List<String> statuses);
    
    // Tìm lịch làm việc theo ngày và theo ca
    List<StaffSchedule> findByWorkDateAndShiftName(LocalDate workDate, String shiftName);

    // Đếm xem ngày X, ca Y đang có bao nhiêu người
    long countByWorkDateAndShiftName(LocalDate workDate, String shiftName);

    // ==========================================
    // 3. CÁC HÀM BỔ SUNG CHO CHẤM CÔNG (ATTENDANCE)
    // ==========================================

    // Lấy toàn bộ lịch đã đăng ký của 1 nhân viên
    List<StaffSchedule> findByUserIdOrderByWorkDateAsc(Long userId);

    List<StaffSchedule> findByUserIdAndStatusAndWorkDateGreaterThanEqualOrderByWorkDateAsc(
            Long userId, String status, LocalDate startDate);

    // Tìm xem hôm nay nhân viên có ca nào ĐÃ DUYỆT (APPROVED) không
    Optional<StaffSchedule> findByUserIdAndWorkDateAndStatus(Long userId, LocalDate workDate, String status);

    // Tìm tất cả ca làm việc trong 1 ngày theo trạng thái
    List<StaffSchedule> findByWorkDateAndStatus(LocalDate workDate, String status);

    // Tìm lịch làm của nhân viên trong ngày
    List<StaffSchedule> findByUserIdAndWorkDate(Long userId, LocalDate workDate);

    // ==========================================
    // 4. [BỔ SUNG BẮT BỘC] PHỤC VỤ TÍNH LƯƠNG BÊN ADMIN_SCHEDULE_SERVICE
    // ==========================================
    @Query("SELECT s FROM StaffSchedule s WHERE s.user.id = :userId AND MONTH(s.workDate) = :month AND YEAR(s.workDate) = :year")
    List<StaffSchedule> findByUserIdAndMonthAndYear(
            @Param("userId") Long userId, 
            @Param("month") Integer month, 
            @Param("year") Integer year
    );
}
