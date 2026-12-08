package danang_coffee_api.service.admin;

import danang_coffee_api.dto.request.admin.AreaRequest;
import danang_coffee_api.dto.response.public_api.AreaDTO;
import danang_coffee_api.entity.Area;
import danang_coffee_api.entity.CoffeeTable;
import danang_coffee_api.entity.User;
import danang_coffee_api.repository.AreaRepository;
import danang_coffee_api.repository.UserRepository;
import danang_coffee_api.service.AuditLogService;
import danang_coffee_api.service.public_api.CloudinaryService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.text.Normalizer;
import java.util.List;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class AreaService {

    private final AreaRepository areaRepository;
    private final CloudinaryService cloudinaryService;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;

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

    // Xem danh sách khu vực (Không ghi log)
    public List<AreaDTO> getAllAreas() {
        return areaRepository.findAll().stream().map(this::mapToDTO).collect(Collectors.toList());
    }

    @Transactional
    public AreaDTO createArea(AreaRequest request) {
        if (request.getName() == null || request.getName().trim().isEmpty()) {
            throw new IllegalArgumentException("Tên khu vực không được để trống!");
        }

        Area area = new Area();
        area.setName(request.getName().trim());

        // Sinh areaCode an toàn
        String areaCode = generateAreaCode(request.getAreaCode(), request.getName());
        validateUniqueAreaCode(areaCode, null);
        area.setAreaCode(areaCode);

        if (request.getDescription() != null) {
            area.setDescription(request.getDescription().trim());
        }

        if (request.getImage() != null && !request.getImage().isEmpty()) {
            area.setImageUrl(uploadAreaImage(request));
        }

        User currentUser = getCurrentLoggedInUser();
        Area savedArea = areaRepository.save(area);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String detail = " (Mã: " + savedArea.getAreaCode() + ")";

        auditLogService.logTwoWay(
                "CREATE_AREA",
                "areas",
                savedArea.getId(),
                null,
                roleLabel + " (" + actorName + ") đã thêm mới khu vực \"" + savedArea.getName() + "\"" + detail,
                "Bạn đã thêm mới khu vực \"" + savedArea.getName() + "\"" + detail,
                null
        );

        return mapToDTO(savedArea);
    }

    @Transactional
    public AreaDTO updateArea(Integer id, AreaRequest request) {
        Area area = areaRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy khu vực với ID: " + id));

        String oldName = area.getName();
        String oldCode = area.getAreaCode();

        if (request.getName() != null && !request.getName().trim().isEmpty()) {
            area.setName(request.getName().trim());
        }

        if (request.getAreaCode() != null && !request.getAreaCode().trim().isEmpty()) {
            String newCode = request.getAreaCode().trim().toUpperCase();
            validateUniqueAreaCode(newCode, id);
            area.setAreaCode(newCode);
        }

        if (request.getDescription() != null) {
            area.setDescription(request.getDescription().trim());
        }

        if (request.getImage() != null && !request.getImage().isEmpty()) {
            area.setImageUrl(uploadAreaImage(request));
        } else if (request.isRemoveImage()) {
            area.setImageUrl(null);
        }

        User currentUser = getCurrentLoggedInUser();
        Area updatedArea = areaRepository.save(area);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);

        String renameNote = (oldName != null && !oldName.equals(updatedArea.getName()))
                ? " (đổi tên từ \"" + oldName + "\")"
                : "";
        String codeNote = (oldCode != null && !oldCode.equals(updatedArea.getAreaCode()))
                ? " (Mã: " + updatedArea.getAreaCode() + ", đổi từ " + oldCode + ")"
                : " (Mã: " + updatedArea.getAreaCode() + ")";

        auditLogService.logTwoWay(
                "UPDATE_AREA",
                "areas",
                updatedArea.getId(),
                null,
                roleLabel + " (" + actorName + ") đã cập nhật khu vực \"" + updatedArea.getName() + "\"" + renameNote + codeNote,
                "Bạn đã cập nhật khu vực \"" + updatedArea.getName() + "\"" + renameNote + codeNote,
                null
        );

        return mapToDTO(updatedArea);
    }

    @Transactional
    public void deleteArea(Integer id) {
        Area area = areaRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Không tìm thấy khu vực với ID: " + id));

        List<CoffeeTable> tables = area.getTables();
        if (tables != null && !tables.isEmpty()) {
            throw new IllegalStateException("Không thể xóa! Khu vực '" + area.getName() + "' đang chứa " + tables.size() + " bàn.");
        }

        String areaName = area.getName();
        String areaCode = area.getAreaCode();
        User currentUser = getCurrentLoggedInUser();

        areaRepository.delete(area);

        String actorName = getUserDisplayName(currentUser);
        String roleLabel = getRoleDisplayLabel(currentUser);
        String detail = areaCode != null ? " (Mã: " + areaCode + ")" : "";

        auditLogService.logTwoWay(
                "DELETE_AREA",
                "areas",
                id,
                null,
                roleLabel + " (" + actorName + ") đã xóa khu vực \"" + areaName + "\"" + detail,
                "Bạn đã xóa khu vực \"" + areaName + "\"" + detail,
                null
        );
    }

    private String uploadAreaImage(AreaRequest request) {
        try {
            return cloudinaryService.uploadImage(request.getImage(), "areas");
        } catch (IOException e) {
            throw new IllegalStateException("Không thể tải ảnh khu vực lên. Vui lòng thử lại.", e);
        }
    }

    private String generateAreaCode(String customCode, String areaName) {
        if (customCode != null && !customCode.trim().isEmpty()) {
            return customCode.trim().toUpperCase();
        }
        if (areaName == null) return "AREA_" + System.currentTimeMillis() % 1000;

        String normalized = Normalizer.normalize(areaName, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .replaceAll("[^a-zA-Z0-9\\s]", "")
                .toUpperCase();

        String[] words = normalized.split("\\s+");
        StringBuilder codeBuilder = new StringBuilder();
        for (String w : words) {
            if (!w.isEmpty()) {
                codeBuilder.append(w.charAt(0));
            }
        }
        return codeBuilder.length() > 0 ? codeBuilder.toString() : "AREA";
    }

    private void validateUniqueAreaCode(String areaCode, Integer currentAreaId) {
        areaRepository.findByAreaCode(areaCode).ifPresent(existingArea -> {
            if (currentAreaId == null || !existingArea.getId().equals(currentAreaId)) {
                throw new IllegalArgumentException("Mã khu vực (areaCode) '" + areaCode + "' đã tồn tại!");
            }
        });
    }

    private AreaDTO mapToDTO(Area area) {
        AreaDTO dto = new AreaDTO();
        dto.setId(area.getId());
        dto.setName(area.getName());
        dto.setAreaCode(area.getAreaCode());
        dto.setImageUrl(area.getImageUrl());
        dto.setDescription(area.getDescription());
        return dto;
    }
}
