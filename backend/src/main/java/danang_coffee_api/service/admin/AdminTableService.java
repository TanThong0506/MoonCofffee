package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.CoffeeTableRequest;
import danang_coffee_api.dto.response.admin.CoffeeTableResponse;
import danang_coffee_api.entity.Area;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.User;
import danang_coffee_api.enums.TableStatus;
import danang_coffee_api.repository.AreaRepository;
import danang_coffee_api.repository.CoffeeTableRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.customer.BookingSupport;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.EnumSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AdminTableService {

    private final CoffeeTableRepository coffeeTableRepository;
    private final AreaRepository areaRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final CatalogOperationsGuard operationsGuard;
    private final BookingSupport bookingSupport;

    // Các trạng thái do hệ thống tự động quản lý theo Đơn hàng & Đặt bàn
    private static final Set< TableStatus > SYSTEM_MANAGED_STATUSES = EnumSet.of(
            TableStatus.OCCUPIED,
            TableStatus.PAYMENT_REQUESTED,
            TableStatus.RESERVED
    );

    private User getCurrentLoggedInUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        return userRepository.findByEmail(auth.getName()).orElse(null);
    }

    private String getUserDisplayName(User user) {
        if (user == null) return "Quản trị viên";
        if (user.getFullName() != null && !user.getFullName().trim().isEmpty()) {
            return user.getFullName().trim();
        }
        if (user.getUsername() != null && !user.getUsername().trim().isEmpty()) {
            return user.getUsername().trim();
        }
        return user.getEmail() != null ? user.getEmail() : "Quản trị viên";
    }

    private String getRoleDisplayLabel(User user) {
        if (user == null || user.getRole() == null || user.getRole().getRoleName() == null) {
            return "Quản trị viên";
        }
        return switch (user.getRole().getRoleName().trim().toUpperCase()) {
            case "ADMIN" -> "Admin";
            case "OWNER" -> "Chủ quán";
            case "MANAGER" -> "Quản lý";
            case "CASHIER" -> "Thu ngân";
            case "BARISTA" -> "Pha chế";
            case "WAITER" -> "Phục vụ";
            default -> "Nhân viên";
        };
    }

    private String formatTableStatusLabel(TableStatus status) {
        if (status == null) return "Không xác định";
        return switch (status) {
            case EMPTY -> "Bàn trống";
            case OCCUPIED -> "Đang phục vụ";
            case PAYMENT_REQUESTED -> "Chờ thanh toán";
            case RESERVED -> "Đã đặt trước";
            case OUT_OF_SERVICE -> "Bảo trì";
        };
    }

    private String formatTableDetail(CoffeeTable table) {
        String areaPart = (table.getArea() != null && table.getArea().getAreaName() != null)
                ? "Khu vực: " + table.getArea().getAreaName() + ", "
                : "";
        String capacityPart = (table.getCapacity() != null ? table.getCapacity() : 4) + " chỗ";
        String statusPart = ", trạng thái: " + formatTableStatusLabel(table.getStatus());
        return " (" + areaPart + capacityPart + statusPart + ")";
    }

    // Lọc bàn theo Khu vực (Không ghi log)
    public List< CoffeeTableResponse > getTablesByArea(Integer areaId) {
        if (!areaRepository.existsById(areaId)) {
            throw new RuntimeException("Không tìm thấy khu vực với ID: " + areaId);
        }
        return coffeeTableRepository.findByAreaIdAndDeletedAtIsNull(areaId).stream()
                .map(this::mapToResponse)
                .collect(Collectors.toList());
    }

    // Thêm bàn mới
    @Transactional
    public CoffeeTableResponse createTable(CoffeeTableRequest request) {
        if (request.getTableName() == null || request.getTableName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên bàn không được để trống!");
        }

        CoffeeTable table = new CoffeeTable();
        table.setTableName(request.getTableName().trim());
        table.setCapacity(request.getCapacity() != null ? request.getCapacity() : 4);

        if (request.getAreaId() != null) {
            Area area = areaRepository.findById(request.getAreaId())
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy khu vực với ID: " + request.getAreaId()));
            table.setArea(area);
        }

        // Kiểm tra trạng thái khởi tạo
        if (request.getStatus() != null) {
            validateManualStatusChange(request.getStatus());
            table.setStatus(request.getStatus());
        } else {
            table.setStatus(TableStatus.EMPTY); // Mặc định bàn mới là Trống
        }

        User currentUser = getCurrentLoggedInUser();
        CoffeeTable savedTable = coffeeTableRepository.save(table);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String detail = formatTableDetail(savedTable);

        auditLogService.logTwoWay(
                "CREATE_TABLE",
                "coffee_tables",
                savedTable.getId(),
                null,
                roleLabel + " (" + actorName + ") đã thêm mới bàn \"" + savedTable.getTableName() + "\"" + detail,
                "Bạn đã thêm mới bàn \"" + savedTable.getTableName() + "\"" + detail,
                null
        );

        return mapToResponse(savedTable);
    }

    // Sửa thông tin bàn
    @Transactional
    public CoffeeTableResponse updateTable(Integer id, CoffeeTableRequest request) {
        CoffeeTable table = operationsGuard.requireEditableTable(id);

        String oldName = table.getTableName();

        // Nếu bàn đang phục vụ/yêu cầu tính tiền/đã đặt trước -> Không cho đổi trạng thái thủ công
        if (request.getStatus() != null && request.getStatus() != table.getStatus()) {
            if (SYSTEM_MANAGED_STATUSES.contains(table.getStatus())) {
                throw new IllegalStateException("Bàn đang có khách, đang báo tính tiền hoặc đã đặt trước, không thể thay đổi trạng thái thủ công!");
            }
            validateManualStatusChange(request.getStatus());
            table.setStatus(request.getStatus());
        }

        if (request.getTableName() != null && !request.getTableName().trim().isEmpty()) {
            table.setTableName(request.getTableName().trim());
        }

        if (request.getCapacity() != null) {
            table.setCapacity(request.getCapacity());
        }

        if (request.getAreaId() != null && (table.getArea() == null || !table.getArea().getId().equals(request.getAreaId()))) {
            Area area = areaRepository.findById(request.getAreaId())
                    .orElseThrow(() -> new RuntimeException("Không tìm thấy khu vực với ID: " + request.getAreaId()));
            table.setArea(area);
        }

        User currentUser = getCurrentLoggedInUser();
        CoffeeTable updatedTable = coffeeTableRepository.save(table);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String renameNote = !oldName.equals(updatedTable.getTableName())
                ? " (đổi tên từ \"" + oldName + "\")"
                : "";
        String detail = formatTableDetail(updatedTable);

        auditLogService.logTwoWay(
                "UPDATE_TABLE",
                "coffee_tables",
                updatedTable.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật thông tin bàn \"" + updatedTable.getTableName() + "\"" + renameNote + detail,
                "Bạn đã cập nhật thông tin bàn \"" + updatedTable.getTableName() + "\"" + renameNote + detail,
                null
        );

        return mapToResponse(updatedTable);
    }

    // Xóa bàn
    @Transactional
    public void deleteTable(Integer id) {
        CoffeeTable table = operationsGuard.requireEditableTable(id);

        String tableName = table.getTableName();
        String areaPart = (table.getArea() != null && table.getArea().getAreaName() != null)
                ? " (Khu vực: " + table.getArea().getAreaName() + ", " + (table.getCapacity() != null ? table.getCapacity() : 4) + " chỗ)"
                : " (" + (table.getCapacity() != null ? table.getCapacity() : 4) + " chỗ)";
        User currentUser = getCurrentLoggedInUser();

        table.setDeletedAt(LocalDateTime.now());
        table.setStatus(TableStatus.EMPTY);
        bookingSupport.notifyBookingCalendar();

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);

        auditLogService.logTwoWay(
                "DELETE_TABLE",
                "coffee_tables",
                id,
                null,
                roleLabel + " (" + actorName + ") đã xóa bàn \"" + tableName + "\"" + areaPart,
                "Bạn đã xóa bàn \"" + tableName + "\"" + areaPart,
                null
        );
    }

    // Validation helper
    private void validateManualStatusChange(TableStatus status) {
        if (status != TableStatus.EMPTY && status != TableStatus.OUT_OF_SERVICE) {
            throw new IllegalArgumentException("Chỉ có thể cài đặt thủ công trạng thái EMPTY (Bàn trống) hoặc OUT_OF_SERVICE (Bảo trì). Các trạng thái khác do hệ thống tự động xử lý!");
        }
    }

    // Mapper chuẩn
    private CoffeeTableResponse mapToResponse(CoffeeTable table) {
        CoffeeTableResponse response = new CoffeeTableResponse();
        response.setId(table.getId());
        response.setTableName(table.getTableName());
        response.setCapacity(table.getCapacity());

        if (table.getArea() != null) {
            response.setAreaId(table.getArea().getId());
            response.setAreaName(table.getArea().getAreaName());
        }

        response.setStatus(table.getStatus());
        return response;
    }
}
